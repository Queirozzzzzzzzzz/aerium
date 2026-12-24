/** Which explorer rows are selected. */
import { dirname } from "../shared/path";

export interface Selection {
  paths: ReadonlySet<string>;
  /** The row the keyboard acts from. */
  cursor: string;
  /** Where a Shift range starts. */
  anchor: string;
}

export const single = (path: string): Selection => ({ paths: new Set(path ? [path] : []), cursor: path, anchor: path });

export function toggle({ paths }: Selection, path: string): Selection {
  const next = new Set(paths);
  if (!next.delete(path)) next.add(path);
  return { paths: next, cursor: path, anchor: path };
}

/** Everything between the anchor and `path`, in the order the rows are shown. */
export function extend({ anchor }: Selection, order: string[], path: string): Selection {
  const from = order.indexOf(anchor);
  const to = order.indexOf(path);
  if (from < 0 || to < 0) return single(path);
  return { paths: new Set(order.slice(Math.min(from, to), Math.max(from, to) + 1)), cursor: path, anchor };
}

/** Drops items inside a listed folder: acting on the folder already covers them. */
export function topLevel(paths: string[]): string[] {
  const listed = new Set(paths);
  return paths.filter((path) => {
    for (let folder = dirname(path); folder; folder = dirname(folder)) if (listed.has(folder)) return false;
    return true;
  });
}
