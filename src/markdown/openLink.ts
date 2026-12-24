/** Following links, creating the target note when it does not exist yet. */
import { openUrl } from "@tauri-apps/plugin-opener";
import { dirname, join, stripMd, basename } from "../shared/path";
import { attempt } from "../shared/ui/overlayStore";
import { createNote, validateName } from "../vault/fileActions";
import { resolver } from "../vault/metadata";
import { useVault } from "../vault/vaultStore";
import type { OpenTarget } from "../workspace/layout";
import { openFile } from "../workspace/store";

/** Folder for a new note created from `from`, according to the vault settings. */
export function newNoteFolder(from: string): string {
  const { newNoteBesideCurrent, newNoteFolder } = useVault.getState().data;
  return newNoteBesideCurrent ? dirname(from) : newNoteFolder;
}

export function openLink(target: string, subpath: string, from: string, open: OpenTarget = "current") {
  const path = resolver().resolve(target, from);
  if (path) return openFile(path, { target: open, subpath: subpath || undefined });
  const parts = stripMd(target).split("/");
  if (parts.some((part) => validateName(part))) return;
  const folder = parts.length > 1 ? join(...parts.slice(0, -1)) : newNoteFolder(from);
  void attempt(async () => openFile(await createNote(folder, `${basename(stripMd(target))}.md`), { target: open }));
}

export const openExternal = (url: string) => void attempt(() => openUrl(url));
