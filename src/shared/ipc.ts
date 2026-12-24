/** Typed wrappers for the Rust commands. All paths are vault-relative. */
import { convertFileSrc, invoke } from "@tauri-apps/api/core";

export interface VaultInfo {
  root: string;
  name: string;
}

export interface FileEntry {
  path: string;
  isDir: boolean;
  mtime: number;
  size: number;
}

export interface SearchQuery {
  include: string[];
  exclude: string[];
  caseSensitive: boolean;
}

export interface SearchResult {
  path: string;
  matches: { line: number; text: string }[];
}

let vault: VaultInfo | null = null;

function root(): string {
  if (!vault) throw new Error("No vault is open");
  return vault.root;
}

/** URL the webview can use to display a vault file. */
export function assetUrl(path: string, version = 0): string {
  const separator = root().includes("\\") ? "\\" : "/";
  const url = convertFileSrc([root(), ...path.split("/")].join(separator));
  return version ? `${url}?v=${version}` : url;
}

export const ipc = {
  async openVault(path: string): Promise<VaultInfo> {
    vault = await invoke<VaultInfo>("open_vault", { path });
    return vault;
  },
  createVault: (parent: string, name: string) => invoke<string>("create_vault", { parent, name }),
  list: () => invoke<FileEntry[]>("list_files", { vault: root() }),
  read: (path: string) => invoke<string>("read_file", { vault: root(), path }),
  readMany: (paths: string[]) => invoke<(string | null)[]>("read_files", { vault: root(), paths }),
  readBinary: async (path: string) =>
    new Uint8Array(await invoke<ArrayBuffer>("read_binary", { vault: root(), path })),
  /** Fails with a CONFLICT error if the file no longer holds `expected`. */
  write: (path: string, content: string, expected: string | null = null) =>
    invoke<void>("write_file", { vault: root(), path, content, expected }),
  create: (path: string, content = "") => invoke<void>("create_file", { vault: root(), path, content }),
  createBinary: (path: string, bytes: Uint8Array) =>
    invoke<void>("create_binary", bytes, {
      headers: { vault: encodeURIComponent(root()), path: encodeURIComponent(path) },
    }),
  createFolder: (path: string) => invoke<void>("create_folder", { vault: root(), path }),
  rename: (from: string, to: string) => invoke<void>("rename_path", { vault: root(), from, to }),
  copy: (from: string, to: string) => invoke<void>("copy_file", { vault: root(), from, to }),
  trash: (path: string) => invoke<void>("trash_path", { vault: root(), path }),
  openExternally: (path: string) => invoke<void>("open_in_default_app", { vault: root(), path }),
  reveal: (path: string) => invoke<void>("reveal_path", { vault: root(), path }),
  search: (files: string[], query: SearchQuery) =>
    invoke<SearchResult[]>("search", { vault: root(), files, query }),
  readConfig: (name: string) => invoke<string | null>("read_config", { name }),
  writeConfig: (name: string, content: string) => invoke<void>("write_config", { name, content }),
};

export const isConflict = (error: unknown) => String(error).startsWith("CONFLICT");
