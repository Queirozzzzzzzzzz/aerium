/** Extracts what the index needs from one note. Pure, so it also runs in the worker. */
import { maskCode } from "../../markdown/code";
import { readFrontmatter, stringList, type Properties } from "../../markdown/frontmatter";
import { findHeadings, type Heading } from "../../markdown/headings";
import { findLinks, type Link } from "../../markdown/links";
import { findTags } from "../../markdown/tags";

export interface NoteLink extends Link {
  line: number;
  /** The line the link sits on, for backlink previews. */
  context: string;
}

export interface NoteMeta {
  links: NoteLink[];
  /** Unique tag names without `#`, from the body and frontmatter. */
  tags: string[];
  headings: Heading[];
  properties: Properties;
  aliases: string[];
}

export function parseNote(content: string): NoteMeta {
  const masked = maskCode(content);
  const { properties } = readFrontmatter(content);
  const lines = content.split("\n");

  let line = 0;
  let next = lines[0]!.length + 1;
  const links = findLinks(masked).map((link) => {
    while (link.from >= next) next += lines[++line]!.length + 1;
    return { ...link, line, context: lines[line]!.trim().slice(0, 240) };
  });

  const frontmatterTags = stringList(properties.tags ?? properties.tag).map((t) => t.replace(/^#/, ""));
  const tags = [...new Set([...frontmatterTags, ...findTags(masked).map((t) => t.tag)])];

  return {
    links,
    tags,
    headings: findHeadings(content, masked),
    properties,
    aliases: stringList(properties.aliases ?? properties.alias),
  };
}
