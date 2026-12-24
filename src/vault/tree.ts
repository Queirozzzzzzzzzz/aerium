/** Turns the flat file list into the visible rows of the explorer. */
import type { FileEntry } from "../shared/ipc";
import { basename, dirname } from "../shared/path";
import type { SortOrder } from "./vaultData";

export interface TreeRow {
  entry: FileEntry;
  depth: number;
  expanded: boolean;
}

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });
const byName = (a: FileEntry, b: FileEntry) => collator.compare(basename(a.path), basename(b.path));

const COMPARE: Record<SortOrder, (a: FileEntry, b: FileEntry) => number> = {
  name: byName,
  "name-desc": (a, b) => byName(b, a),
  modified: (a, b) => b.mtime - a.mtime,
  "modified-old": (a, b) => a.mtime - b.mtime,
};

export function visibleRows(
  files: Iterable<FileEntry>,
  expanded: ReadonlySet<string>,
  order: SortOrder,
): TreeRow[] {
  const children = new Map<string, FileEntry[]>();
  for (const entry of files) {
    const parent = dirname(entry.path);
    const list = children.get(parent);
    if (list) list.push(entry);
    else children.set(parent, [entry]);
  }

  const rows: TreeRow[] = [];
  const compare = COMPARE[order];
  const visit = (folder: string, depth: number) => {
    const entries = children.get(folder);
    if (!entries) return;
    // Folders first, then files.
    entries.sort((a, b) => Number(b.isDir) - Number(a.isDir) || compare(a, b));
    for (const entry of entries) {
      const open = entry.isDir && expanded.has(entry.path);
      rows.push({ entry, depth, expanded: open });
      if (open) visit(entry.path, depth + 1);
    }
  };
  visit("", 0);
  return rows;
}
