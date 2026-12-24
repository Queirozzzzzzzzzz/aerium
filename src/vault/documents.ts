/**
 * Text files open in the app. All views of a file share one document, which
 * autosaves and never overwrites a change made outside the app.
 */
import { create } from "zustand";
import { debounce, type Debounced } from "../shared/debounce";
import { on, onFlush } from "../shared/events";
import { ipc, isConflict } from "../shared/ipc";
import { dirname, extname, join, movedPath, isInside, stem } from "../shared/path";
import { toast } from "../shared/ui/overlayStore";
import { refreshVault } from "./vaultStore";

/** `origin` identifies who made a change, so that it does not echo back. */
type Listener = (content: string, origin: unknown) => void;

export interface Document {
  path: string;
  /** Current text with `\n` line endings. */
  content: string;
  /** Exactly what the file held when last read or written. */
  disk: string;
  crlf: boolean;
  dirty: boolean;
  conflict: boolean;
  users: number;
  listeners: Set<Listener>;
  save: Debounced;
  saving: Promise<void>;
}

export interface DocumentStatus {
  content: string;
  conflict: boolean;
  dirty: boolean;
}

/** Reactive snapshot of every open document, for panels and the status bar. */
export const useDocuments = create<Record<string, DocumentStatus>>(() => ({}));

const documents = new Map<string, Document>();
const opening = new Map<string, Promise<Document>>();

const normalize = (text: string) => text.replace(/\r\n?/g, "\n");
const toDisk = (doc: Document, content = doc.content) => (doc.crlf ? content.replace(/\n/g, "\r\n") : content);

function publish(doc: Document) {
  if (documents.get(doc.path) !== doc) return;
  useDocuments.setState({ [doc.path]: { content: doc.content, conflict: doc.conflict, dirty: doc.dirty } });
}

function forget(path: string) {
  documents.delete(path);
  useDocuments.setState((state) => {
    const { [path]: _, ...rest } = state;
    return rest;
  }, true);
}

async function write(doc: Document) {
  if (!doc.dirty || doc.conflict) return;
  const content = doc.content;
  const text = toDisk(doc, content);
  try {
    await ipc.write(doc.path, text, doc.disk);
    doc.disk = text;
    doc.dirty = doc.content !== content;
  } catch (error) {
    if (isConflict(error)) doc.conflict = true;
    else toast(`Could not save ${doc.path}: ${error}`, "error");
  }
  publish(doc);
}

/** Saves now; writes to the same file never overlap. */
function save(doc: Document): Promise<void> {
  doc.save.cancel();
  doc.saving = doc.saving.then(() => write(doc));
  return doc.saving;
}

async function load(path: string): Promise<Document> {
  const disk = await ipc.read(path);
  const doc: Document = {
    path,
    disk,
    content: normalize(disk),
    crlf: disk.includes("\r\n"),
    dirty: false,
    conflict: false,
    users: 0,
    listeners: new Set(),
    save: debounce(() => void save(doc), 700),
    saving: Promise.resolve(),
  };
  documents.set(path, doc);
  publish(doc);
  return doc;
}

export async function openDocument(path: string): Promise<Document> {
  let doc = documents.get(path);
  if (!doc) {
    let pending = opening.get(path);
    if (!pending) {
      pending = load(path).finally(() => opening.delete(path));
      opening.set(path, pending);
    }
    doc = await pending;
  }
  doc.users++;
  return doc;
}

/** If the text cannot be saved over its file, keep it in a copy rather than lose it. */
async function rescue(doc: Document) {
  const extension = extname(doc.path);
  const stamp = new Date().toISOString().slice(0, 19).replace(/\D/g, "");
  const copy = join(dirname(doc.path), `${stem(doc.path)} (conflict ${stamp}).${extension}`);
  try {
    await ipc.create(copy, toDisk(doc));
    toast(`Your unsaved changes were kept in ${copy}`, "error");
    await refreshVault();
  } catch (error) {
    toast(`Could not keep unsaved changes of ${doc.path}: ${error}`, "error");
  }
}

export async function releaseDocument(doc: Document) {
  if (--doc.users > 0) return;
  await save(doc);
  // Deleted on purpose, or reopened while saving.
  if (documents.get(doc.path) !== doc || doc.users > 0) return;
  if (doc.dirty) await rescue(doc);
  forget(doc.path);
}

export function editDocument(doc: Document, content: string, origin: unknown) {
  if (content === doc.content) return;
  doc.content = content;
  doc.dirty = true;
  publish(doc);
  for (const listener of doc.listeners) listener(content, origin);
  doc.save();
}

export function subscribeDocument(doc: Document, listener: Listener): () => void {
  doc.listeners.add(listener);
  return () => doc.listeners.delete(listener);
}

function adopt(doc: Document, disk: string) {
  doc.disk = disk;
  doc.crlf = disk.includes("\r\n");
  doc.content = normalize(disk);
  doc.dirty = false;
  doc.conflict = false;
  publish(doc);
  for (const listener of doc.listeners) listener(doc.content, null);
}

/** Resolves a conflict by taking the version on disk. */
export async function reloadDocument(path: string) {
  const doc = documents.get(path);
  if (doc) adopt(doc, await ipc.read(path));
}

/** Resolves a conflict by overwriting the version on disk. */
export async function keepDocument(path: string) {
  const doc = documents.get(path);
  if (!doc) return;
  doc.disk = await ipc.read(path).catch(() => "");
  if (doc.disk === "") await ipc.create(path, "").catch(() => {});
  doc.conflict = false;
  doc.dirty = true;
  await save(doc);
}

async function checkDisk(doc: Document) {
  await doc.saving;
  const disk = await ipc.read(doc.path);
  if (disk === doc.disk) return;
  if (!doc.dirty || normalize(disk) === doc.content) adopt(doc, disk);
  else {
    doc.conflict = true;
    publish(doc);
  }
}

export const saveAll = async () => void (await Promise.all([...documents.values()].map(save)));
onFlush(saveAll);

on("changed", ({ changed }) => {
  for (const path of changed) {
    const doc = documents.get(path);
    if (doc) checkDisk(doc).catch((e) => toast(`Could not reload ${path}: ${e}`, "error"));
  }
});

on("renamed", ({ from, to }) => {
  for (const [path, doc] of [...documents]) {
    const next = movedPath(path, from, to);
    if (next === null) continue;
    forget(path);
    doc.path = next;
    documents.set(next, doc);
    publish(doc);
  }
});

on("deleting", ({ path: deleted }) => {
  for (const [path, doc] of [...documents]) {
    if (!isInside(path, deleted)) continue;
    doc.save.cancel();
    doc.dirty = false;
    forget(path);
  }
});

/** Applies an edit to a file whether or not it is open. */
export async function updateFile(path: string, change: (content: string) => string) {
  const doc = await openDocument(path);
  editDocument(doc, change(doc.content), null);
  await releaseDocument(doc);
}
