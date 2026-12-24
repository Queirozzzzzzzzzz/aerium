/** Narrows the candidates with the metadata index, then searches contents in Rust. */
import { ipc, type SearchResult } from "../shared/ipc";
import { basename, extname } from "../shared/path";
import { noteMeta } from "../vault/metadata";
import type { NoteMeta } from "../vault/metadata/parser";
import { useVault } from "../vault/vaultStore";
import { parseQuery, type Filter } from "./queryParser";

export function matchesFilter(filter: Filter, path: string, meta: NoteMeta | undefined): boolean {
  switch (filter.kind) {
    case "path":
      return path.toLowerCase().includes(filter.value);
    case "file":
      return basename(path).toLowerCase().includes(filter.value);
    case "tag":
      // A parent tag also finds its nested tags.
      return meta?.tags.some((t) => `${t.toLowerCase()}/`.startsWith(`${filter.value}/`)) ?? false;
    case "property": {
      const [name, ...rest] = filter.value.split(":");
      const value = rest.join(":").trim();
      const found = Object.entries(meta?.properties ?? {}).find(([k]) => k.toLowerCase() === name!.trim());
      return found !== undefined && (!value || String(found[1]).toLowerCase().includes(value));
    }
  }
}

export async function runSearch(query: string, caseSensitive: boolean): Promise<SearchResult[]> {
  const { include, exclude, filters } = parseQuery(query);
  if (!include.length && !exclude.length && !filters.length) return [];
  const files = [...useVault.getState().files.values()]
    .filter((e) => !e.isDir && ["md", "canvas", "txt"].includes(extname(e.path)))
    .map((e) => e.path)
    .filter((path) => filters.every((f) => matchesFilter(f, path, noteMeta(path)) !== f.negated))
    .sort();
  if (!include.length && !exclude.length) return files.map((path) => ({ path, matches: [] }));
  return ipc.search(files, { include, exclude, caseSensitive });
}
