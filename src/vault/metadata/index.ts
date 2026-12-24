/**
 * The in-memory metadata index of the open vault. Bulk parsing happens in a web
 * worker, and results are cached on disk so only changed notes are reparsed.
 */
import { create } from "zustand";
import { debounce } from "../../shared/debounce";
import { on, onFlush } from "../../shared/events";
import { ipc } from "../../shared/ipc";
import { isMarkdown } from "../../shared/path";
import { toast } from "../../shared/ui/overlayStore";
import { useVault } from "../vaultStore";
import { vaultId } from "../vaultData";
import type { NoteMeta } from "./parser";
import { LinkResolver } from "./resolver";
import type { ParseRequest, ParseResponse } from "./worker";

interface Indexed {
  mtime: number;
  size: number;
  meta: NoteMeta;
}

export interface Backlink {
  source: string;
  link: NoteMeta["links"][number];
}

const CACHE_VERSION = 1;
const BATCH = 400;

const notes = new Map<string, Indexed>();
let loadedRoot: string | null = null;

/** `version` changes whenever the index does, so views know to recompute. */
export const useIndex = create(() => ({ version: 0, indexing: false }));

const bump = () => useIndex.setState((s) => ({ version: s.version + 1 }));

export const noteMeta = (path: string): NoteMeta | undefined => notes.get(path)?.meta;

export function* allNotes(): Iterable<[string, NoteMeta]> {
  for (const [path, note] of notes) yield [path, note.meta];
}

const worker = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
const waiting = new Map<number, (results: ParseResponse["results"]) => void>();
let requestId = 0;
worker.onmessage = ({ data }: MessageEvent<ParseResponse>) => {
  waiting.get(data.id)?.(data.results);
  waiting.delete(data.id);
};

function parseInWorker(contents: (string | null)[]): Promise<ParseResponse["results"]> {
  return new Promise((resolve) => {
    const id = ++requestId;
    waiting.set(id, resolve);
    worker.postMessage({ id, contents } satisfies ParseRequest);
  });
}

const cacheName = (root: string) => `cache-${vaultId(root)}`;

const persist = debounce(() => {
  if (!loadedRoot) return;
  const data = JSON.stringify({ version: CACHE_VERSION, notes: [...notes] });
  ipc.writeConfig(cacheName(loadedRoot), data).catch((e) => toast(`Could not save the index: ${e}`, "error"));
}, 3000);
onFlush(async () => persist.flush());

async function loadCache(root: string) {
  persist.cancel();
  notes.clear();
  loadedRoot = root;
  try {
    const text = await ipc.readConfig(cacheName(root));
    const cache = text ? (JSON.parse(text) as { version: number; notes: [string, Indexed][] }) : null;
    if (cache?.version === CACHE_VERSION) for (const [path, note] of cache.notes) notes.set(path, note);
  } catch {
    // A damaged cache is simply rebuilt.
  }
}

async function update(changed: string[], removed: string[]) {
  const { info, files } = useVault.getState();
  if (!info) return;
  if (loadedRoot !== info.root) await loadCache(info.root);

  let dirty = false;
  for (const path of removed) dirty = notes.delete(path) || dirty;
  // Cached notes that vanished while the app was closed.
  for (const path of notes.keys()) if (!files.has(path)) dirty = notes.delete(path) || dirty;

  const stale = changed.filter((path) => {
    const entry = files.get(path);
    const cached = notes.get(path);
    return isMarkdown(path) && entry && (cached?.mtime !== entry.mtime || cached.size !== entry.size);
  });

  useIndex.setState({ indexing: stale.length > BATCH });
  for (let start = 0; start < stale.length; start += BATCH) {
    const paths = stale.slice(start, start + BATCH);
    const results = await parseInWorker(await ipc.readMany(paths));
    if (useVault.getState().info?.root !== info.root) return;
    paths.forEach((path, i) => {
      const meta = results[i];
      const entry = files.get(path);
      if (meta && entry) notes.set(path, { mtime: entry.mtime, size: entry.size, meta });
    });
    dirty = true;
  }
  useIndex.setState({ indexing: false });
  if (dirty) persist();
  // Also bump when only the file list changed, since link resolution depends on it.
  bump();
}

let queue = Promise.resolve();
on("changed", ({ changed, removed }) => {
  queue = queue.then(() => update(changed, removed)).catch((e) => toast(`Indexing failed: ${e}`, "error"));
});

/** Resolves once all pending changes are in the index. */
export const indexSettled = () => queue;

/** Derived data is computed on demand and reused until the index changes. */
function memo<T>(compute: () => T): () => T {
  let version = -1;
  let value: T;
  return () => {
    const current = useIndex.getState().version;
    if (current !== version) {
      version = current;
      value = compute();
    }
    return value;
  };
}

export const resolver = memo(() => {
  const files = [...useVault.getState().files.values()].filter((entry) => !entry.isDir);
  return new LinkResolver(files.map((entry) => entry.path));
});

export const backlinkMap = memo(() => {
  const links = resolver();
  const map = new Map<string, Backlink[]>();
  for (const [source, { meta }] of notes) {
    for (const link of meta.links) {
      const target = links.resolve(link.target, source);
      if (!target || target === source) continue;
      const list = map.get(target);
      if (list) list.push({ source, link });
      else map.set(target, [{ source, link }]);
    }
  }
  return map;
});

/** Tag name to the notes carrying it. */
export const tagMap = memo(() => {
  const map = new Map<string, string[]>();
  for (const [path, { meta }] of notes) {
    for (const tag of meta.tags) {
      const list = map.get(tag);
      if (list) list.push(path);
      else map.set(tag, [path]);
    }
  }
  return map;
});
