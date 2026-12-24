import { parse, parseDocument } from "yaml";

export type Properties = Record<string, unknown>;

export interface Frontmatter {
  properties: Properties;
  /** Offset where the note body starts. */
  bodyStart: number;
  /** YAML source between the fences, or `null` when there is no frontmatter. */
  yaml: string | null;
  error: boolean;
}

const BLOCK = /^(\uFEFF?)---[ \t]*\r?\n(?:([\s\S]*?)\r?\n)?(?:---|\.\.\.)[ \t]*(?:\r?\n|$)/;

export function readFrontmatter(text: string): Frontmatter {
  const match = BLOCK.exec(text);
  if (!match) return { properties: {}, bodyStart: 0, yaml: null, error: false };
  const yaml = match[2] ?? "";
  const base = { bodyStart: match[0].length, yaml };
  try {
    const value: unknown = parse(yaml);
    const isMap = value !== null && typeof value === "object" && !Array.isArray(value);
    return { ...base, properties: isMap ? (value as Properties) : {}, error: value != null && !isMap };
  } catch {
    return { ...base, properties: {}, error: true };
  }
}

/**
 * Returns `text` with one property set, or removed when `value` is `undefined`.
 * Comments, order and formatting of the other properties are preserved.
 */
export function setProperty(text: string, key: string, value: unknown): string {
  const { yaml, bodyStart, error } = readFrontmatter(text);
  if (error) return text; // Never rewrite YAML we could not understand.
  const document = parseDocument(yaml ?? "");
  if (value === undefined) document.delete(key);
  else document.set(key, value);

  const bom = text.startsWith("\uFEFF") ? "\uFEFF" : "";
  const body = yaml === null ? text.slice(bom.length) : text.slice(bodyStart);
  const map = document.toJS() as Properties | null;
  if (!map || Object.keys(map).length === 0) return bom + body;
  return `${bom}---\n${document.toString({ lineWidth: 0 })}---\n${body}`;
}

/** Frontmatter list fields may be a list, a single value or a comma-separated string. */
export function stringList(value: unknown): string[] {
  const items = Array.isArray(value) ? value : typeof value === "string" ? value.split(",") : [];
  return items.map((item) => String(item ?? "").trim()).filter(Boolean);
}
