export interface Heading {
  level: number;
  text: string;
  line: number;
}

/** `maskedText` hides code; `text` supplies the heading content. */
export function findHeadings(text: string, maskedText: string): Heading[] {
  const lines = text.split("\n");
  return maskedText.split("\n").flatMap((masked, line) => {
    const marker = /^(#{1,6})[ \t]+\S/.exec(masked);
    if (!marker) return [];
    const content = lines[line]!.slice(marker[1]!.length).replace(/[ \t]+#+[ \t]*\r?$/, "").trim();
    return [{ level: marker[1]!.length, text: content, line }];
  });
}

/** Loose comparison key so `[[Note#my heading]]` finds `## My  Heading`. */
export const headingKey = (text: string) => text.toLowerCase().replace(/[#^|[\]:*]+/g, " ").replace(/\s+/g, " ").trim();

/** Line number that a `#Heading` or `#^block` subpath points to. */
export function findSubpathLine(text: string, maskedText: string, subpath: string): number | null {
  const name = subpath.split("#").filter(Boolean).pop();
  if (!name) return null;
  if (name.startsWith("^")) {
    const id = name.replace(/[^\w^-]/g, "").replace("^", "\\^");
    const line = maskedText.split("\n").findIndex((l) => new RegExp(`(^|\\s)${id}\\s*$`).test(l));
    return line < 0 ? null : line;
  }
  const key = headingKey(name);
  return findHeadings(text, maskedText).find((h) => headingKey(h.text) === key)?.line ?? null;
}

/** The part of a note that an embed with a subpath shows. */
export function extractSection(text: string, maskedText: string, subpath: string): string | null {
  const start = findSubpathLine(text, maskedText, subpath);
  if (start === null) return null;
  const lines = text.split("\n");
  if (subpath.includes("#^")) return lines[start]!.replace(/\s\^[\w-]+\s*$/, "");
  const headings = findHeadings(text, maskedText);
  const level = headings.find((h) => h.line === start)!.level;
  const end = headings.find((h) => h.line > start && h.level <= level)?.line;
  return lines.slice(start, end).join("\n");
}
