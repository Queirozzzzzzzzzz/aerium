/** Finding and linking plain-text mentions of a note. */
import { WIKILINK_SOURCE } from "../markdown/links";
import { escapeRegex } from "../search/queryParser";

/** Position of the first whole-word occurrence of a name that is not already part of a link or code. */
export function findMention(line: string, names: string[]): { from: number; to: number } | null {
  const blank = (text: string) => " ".repeat(text.length);
  const masked = line
    .replace(new RegExp(WIKILINK_SOURCE, "g"), blank)
    .replace(/\[[^\]]*\]\([^)]*\)|`[^`]*`|https?:\/\/\S+/g, blank);
  // Longest first, so "Rain Cycle" wins over an alias "Rain".
  const alternatives = [...names].sort((a, b) => b.length - a.length).map(escapeRegex).join("|");
  const match = new RegExp(`(?<![\\p{L}\\p{N}_])(?:${alternatives})(?![\\p{L}\\p{N}_])`, "iu").exec(masked);
  return match ? { from: match.index, to: match.index + match[0].length } : null;
}

export function linkMention(content: string, line: number, names: string[], linkText: string): string {
  const lines = content.split("\n");
  const found = lines[line] === undefined ? null : findMention(lines[line], names);
  if (!found) return content;
  const text = lines[line]!.slice(found.from, found.to);
  const link = text === linkText ? `[[${linkText}]]` : `[[${linkText}|${text}]]`;
  lines[line] = lines[line]!.slice(0, found.from) + link + lines[line]!.slice(found.to);
  return lines.join("\n");
}
