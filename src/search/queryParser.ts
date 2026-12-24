/**
 * Search syntax: words, "exact phrases", /regex/, `tag:`, `path:`, `file:`,
 * `[property]`, `[property:value]`, and `-` to negate any of them.
 */
export interface Filter {
  kind: "tag" | "path" | "file" | "property";
  value: string;
  negated: boolean;
}

export interface ParsedQuery {
  /** Regex sources matched against contents and file names. */
  include: string[];
  exclude: string[];
  filters: Filter[];
}

export const escapeRegex = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const TOKEN = /(-?)(?:(tag|path|file):(?:"([^"]*)"|(\S+))|\[([^\]]+)\]|"([^"]*)"|\/((?:\\.|[^/\\])+)\/(?=\s|$)|(\S+))/g;

export function parseQuery(query: string): ParsedQuery {
  const result: ParsedQuery = { include: [], exclude: [], filters: [] };
  for (const [, minus, key, quoted, bare, property, phrase, regex, word] of query.matchAll(TOKEN)) {
    const negated = minus === "-";
    const filterValue = property ?? quoted ?? bare;
    if (filterValue !== undefined) {
      const kind = property !== undefined ? "property" : (key as Filter["kind"]);
      const value = kind === "tag" ? filterValue.replace(/^#/, "") : filterValue;
      if (value) result.filters.push({ kind, value: value.toLowerCase(), negated });
      continue;
    }
    const pattern = regex ?? escapeRegex(phrase ?? word ?? "");
    if (pattern) (negated ? result.exclude : result.include).push(pattern);
  }
  return result;
}
