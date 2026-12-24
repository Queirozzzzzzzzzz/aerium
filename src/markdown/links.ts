/** `[[wikilinks]]`, `![[embeds]]` and relative Markdown links. */

export interface Link {
  /** Note or file the link points to; empty for links within the same note. */
  target: string;
  /** `#Heading` or `#^block`, including the `#`. */
  subpath: string;
  alias: string;
  embed: boolean;
  /** Offsets of the whole link in the source text. */
  from: number;
  to: number;
  wiki: boolean;
}

export const WIKILINK_SOURCE = String.raw`(!?)\[\[([^\[\]\n|#]*)((?:#[^\[\]\n|#]*?)*)(?:\\?\|([^\[\]\n]*))?\]\]`;
const MARKDOWN_SOURCE = String.raw`(!?)\[([^\[\]\n]*)\]\((?:<([^<>\n]+)>|((?:[^()\s]|\([^()\s]*\))+))\)`;

export const isExternalUrl = (url: string) => /^[a-z][a-z0-9+.-]*:/i.test(url);

function safeDecode(url: string): string {
  try {
    return decodeURIComponent(url);
  } catch {
    return url;
  }
}

/** All internal links, in document order. Pass text already processed by `maskCode`. */
export function findLinks(text: string): Link[] {
  const links: Link[] = [];
  for (const m of text.matchAll(new RegExp(WIKILINK_SOURCE, "g"))) {
    const [whole, bang, target, subpath, alias] = m;
    if (!target!.trim() && !subpath) continue;
    links.push({
      target: target!.replace(/\\$/, "").trim(),
      subpath: subpath!,
      alias: alias?.trim() ?? "",
      embed: bang === "!",
      from: m.index,
      to: m.index + whole.length,
      wiki: true,
    });
  }
  for (const m of text.matchAll(new RegExp(MARKDOWN_SOURCE, "g"))) {
    const [whole, bang, label, angled, plain] = m;
    const url = angled ?? plain!;
    if (isExternalUrl(url)) continue;
    const hash = url.indexOf("#");
    links.push({
      target: safeDecode(hash < 0 ? url : url.slice(0, hash)),
      subpath: hash < 0 ? "" : safeDecode(url.slice(hash)),
      alias: label!,
      embed: bang === "!",
      from: m.index,
      to: m.index + whole.length,
      wiki: false,
    });
  }
  return links.sort((a, b) => a.from - b.from);
}
