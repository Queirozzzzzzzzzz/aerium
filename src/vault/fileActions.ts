/** Creating, renaming and deleting files, keeping the rest of the app informed. */
import { emit, flushAll } from "../shared/events";
import { ipc } from "../shared/ipc";
import { basename, dirname, extname, INVALID_NAME, join, movedPath, stem } from "../shared/path";
import { planLinkUpdate } from "./updateLinks";
import { refreshVault, updateVaultData, useVault } from "./vaultStore";

const exists = (path: string) => {
  const lower = path.toLowerCase();
  return [...useVault.getState().files.keys()].some((p) => p.toLowerCase() === lower);
};

/** `Untitled.md`, `Untitled 1.md`, … whichever is free in `folder`. */
export function uniquePath(folder: string, name: string, isDir = false): string {
  const extension = !isDir && extname(name) ? name.slice(name.lastIndexOf(".")) : "";
  const base = extension ? stem(name) : name;
  let candidate = join(folder, name);
  for (let i = 1; exists(candidate); i++) candidate = join(folder, `${base} ${i}${extension}`);
  return candidate;
}

export function validateName(name: string): string | null {
  return INVALID_NAME.test(name) ? 'Names cannot be empty, start with a dot or contain \\ / : * ? " < > |' : null;
}

export async function createNote(folder: string, name = "Untitled.md", content = ""): Promise<string> {
  const path = uniquePath(folder, name);
  await ipc.create(path, content);
  await refreshVault();
  return path;
}

export const createCanvas = (folder: string) => createNote(folder, "Untitled.canvas", '{\n\t"nodes":[],\n\t"edges":[]\n}');

export async function createFolder(folder: string, name = "New folder"): Promise<string> {
  const path = uniquePath(folder, name);
  await ipc.createFolder(path);
  await refreshVault();
  return path;
}

export async function renamePath(from: string, to: string) {
  if (from === to) return;
  await flushAll();
  const updateLinks = useVault.getState().data.updateLinksOnRename ? await planLinkUpdate(from, to) : null;
  await ipc.rename(from, to);
  const { bookmarks, expanded, recentFiles } = useVault.getState().data;
  const moved = (paths: string[]) => paths.map((p) => movedPath(p, from, to) ?? p);
  updateVaultData({
    bookmarks: bookmarks.map((b) => (b.type === "search" ? b : { ...b, value: movedPath(b.value, from, to) ?? b.value })),
    expanded: moved(expanded),
    recentFiles: moved(recentFiles),
  });
  emit("renamed", { from, to });
  await refreshVault();
  await updateLinks?.();
}

export const moveInto = (path: string, folder: string) => renamePath(path, join(folder, basename(path)));

export async function deletePath(path: string) {
  emit("deleting", { path });
  await ipc.trash(path);
  await refreshVault();
}

export async function duplicateFile(path: string): Promise<string> {
  await flushAll();
  const target = uniquePath(dirname(path), basename(path));
  await ipc.copy(path, target);
  await refreshVault();
  return target;
}
