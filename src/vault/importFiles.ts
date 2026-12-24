/** Copying files and folders dropped from the operating system into the vault. */
import { ipc } from "../shared/ipc";
import { join } from "../shared/path";
import { uniquePath } from "./fileActions";
import { refreshVault } from "./vaultStore";

/** Must be called inside the drop event: the data is gone once the handler returns. */
export function droppedEntries(data: DataTransfer): FileSystemEntry[] {
  return [...data.items].flatMap((item) => (item.kind === "file" ? (item.webkitGetAsEntry() ?? []) : []));
}

const fileOf = (entry: FileSystemFileEntry) => new Promise<File>((resolve, reject) => entry.file(resolve, reject));

async function childrenOf(folder: FileSystemDirectoryEntry): Promise<FileSystemEntry[]> {
  const reader = folder.createReader();
  const all: FileSystemEntry[] = [];
  // The reader hands out large folders in batches, ending with an empty one.
  for (;;) {
    const batch = await new Promise<FileSystemEntry[]>((resolve, reject) => reader.readEntries(resolve, reject));
    if (!batch.length) return all;
    all.push(...batch);
  }
}

async function copyEntry(entry: FileSystemEntry, target: string): Promise<void> {
  if (entry.isFile) {
    const file = await fileOf(entry as FileSystemFileEntry);
    await ipc.createBinary(target, new Uint8Array(await file.arrayBuffer()));
    return;
  }
  await ipc.createFolder(target);
  for (const child of await childrenOf(entry as FileSystemDirectoryEntry)) {
    // Hidden items (`.obsidian`, `.git`) are not vault content.
    if (!child.name.startsWith(".")) await copyEntry(child, join(target, child.name));
  }
}

/** Copies into `folder` without overwriting anything, and returns the new paths. */
export async function importEntries(entries: FileSystemEntry[], folder: string): Promise<string[]> {
  const paths: string[] = [];
  for (const entry of entries) {
    if (entry.name.startsWith(".")) continue;
    const path = uniquePath(folder, entry.name, entry.isDirectory);
    try {
      await copyEntry(entry, path);
    } finally {
      // Also after a failure, so that whatever was copied shows up.
      await refreshVault();
    }
    paths.push(path);
  }
  return paths;
}
