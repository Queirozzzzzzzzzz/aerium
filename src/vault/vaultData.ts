/** Everything Aerium remembers about one vault. Stored in the app data directory. */
export interface VaultSettings {
  /** Obsidian syntax: "/" root, "./" next to the note, "./x" below it, or a folder path. */
  attachmentFolder: string;
  /** Where new notes go; empty for the vault root. */
  newNoteFolder: string;
  newNoteBesideCurrent: boolean;
  updateLinksOnRename: boolean;
  dailyFolder: string;
  dailyFormat: string;
  dailyTemplate: string;
  templatesFolder: string;
}

export type SortOrder = "name" | "name-desc" | "modified" | "modified-old";

export interface Bookmark {
  type: "file" | "folder" | "search";
  value: string;
}

export interface VaultData extends VaultSettings {
  bookmarks: Bookmark[];
  expanded: string[];
  recentFiles: string[];
  sortOrder: SortOrder;
  layout: unknown;
}

export const DEFAULT_VAULT_DATA: VaultData = {
  attachmentFolder: "/",
  newNoteFolder: "",
  newNoteBesideCurrent: false,
  updateLinksOnRename: true,
  dailyFolder: "",
  dailyFormat: "YYYY-MM-DD",
  dailyTemplate: "",
  templatesFolder: "Templates",
  bookmarks: [],
  expanded: [],
  recentFiles: [],
  sortOrder: "name",
  layout: null,
};

function hash(text: string, seed: number): string {
  let value = seed;
  for (let i = 0; i < text.length; i++) value = Math.imul(value ^ text.charCodeAt(i), 0x01000193);
  return (value >>> 0).toString(16).padStart(8, "0");
}

/** Stable, file-name-safe identifier for a vault root. */
export const vaultId = (root: string) => hash(root, 0x811c9dc5) + hash(root, 0x050c5d1f);
