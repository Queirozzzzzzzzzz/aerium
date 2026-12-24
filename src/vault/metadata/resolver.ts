/** Resolves link targets to vault files the way Obsidian does. */
import { basename, dirname, isMarkdown, join, stripMd } from "../../shared/path";

export class LinkResolver {
  private byPath = new Map<string, string>();
  private byName = new Map<string, string[]>();

  constructor(paths: Iterable<string>) {
    for (const path of paths) {
      this.byPath.set(path.toLowerCase(), path);
      const name = basename(path).toLowerCase();
      const same = this.byName.get(name);
      if (same) same.push(path);
      else this.byName.set(name, [path]);
    }
  }

  resolve(target: string, from: string): string | null {
    if (!target) return from || null;
    const clean = target.replace(/\\/g, "/").replace(/^\.?\//, "").toLowerCase();
    return this.lookup(clean, from) ?? this.lookup(`${clean}.md`, from);
  }

  private lookup(target: string, from: string): string | null {
    const exact = this.byPath.get(target) ?? this.byPath.get(relativeTo(dirname(from), target).toLowerCase());
    if (exact) return exact;
    const candidates = (this.byName.get(basename(target)) ?? []).filter(
      (path) => !target.includes("/") || path.toLowerCase().endsWith(`/${target}`),
    );
    if (!candidates.length) return null;
    const folder = dirname(from);
    return candidates.reduce((best, path) => (rank(path, folder) < rank(best, folder) ? path : best));
  }

  /** Shortest link text that points to `path` and nothing else. */
  linkText(path: string): string {
    const unique = (this.byName.get(basename(path).toLowerCase())?.length ?? 0) <= 1;
    const text = unique ? basename(path) : path;
    return isMarkdown(path) ? stripMd(text) : text;
  }
}

/** Sort key: same folder first, then the shallowest and shortest path. */
function rank(path: string, folder: string): string {
  const near = dirname(path) === folder ? "0" : "1";
  const depth = String(path.split("/").length).padStart(3, "0");
  return `${near}${depth}${String(path.length).padStart(5, "0")}${path.toLowerCase()}`;
}

function relativeTo(folder: string, target: string): string {
  const parts = join(folder, target).split("/");
  const result: string[] = [];
  for (const part of parts) {
    if (part === "..") result.pop();
    else if (part !== ".") result.push(part);
  }
  return result.join("/");
}
