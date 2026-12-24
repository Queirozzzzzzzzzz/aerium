import { describe, expect, it } from "vitest";
import { parseNote } from "../vault/metadata/parser";
import { LinkResolver } from "../vault/metadata/resolver";
import { maskCode } from "./code";
import { readFrontmatter, setProperty } from "./frontmatter";
import { extractSection } from "./headings";

const NOTE = [
  "---", "tags: [water, '#air']", "aliases: Home", "---", "# Title",
  "See [[Other#Part|the other]] and ![[pic.png]] #habit #2024",
  "`[[not a link]] #nottag`", "```", "[[nope]] #no", "```",
  "[md](Folder/My%20Note.md) [web](https://example.com/#x)",
].join("\n");

describe("parseNote", () => {
  const meta = parseNote(NOTE);

  it("finds links with their line, skipping code and external URLs", () => {
    expect(meta.links.map((l) => [l.target, l.subpath, l.alias, l.embed, l.line])).toEqual([
      ["Other", "#Part", "the other", false, 5],
      ["pic.png", "", "", true, 5],
      ["Folder/My Note.md", "", "md", false, 10],
    ]);
  });

  it("collects tags from frontmatter and body", () => {
    expect(meta.tags).toEqual(["water", "air", "habit"]);
    expect(meta.aliases).toEqual(["Home"]);
    expect(meta.headings).toEqual([{ level: 1, text: "Title", line: 4 }]);
  });
});

it("maskCode keeps offsets and lines", () => {
  const masked = maskCode(NOTE);
  expect(masked).toHaveLength(NOTE.length);
  expect(masked.split("\n")).toHaveLength(NOTE.split("\n").length);
  expect(maskCode("a\n---\nb\n---\n")).toBe("a\n---\nb\n---\n");
});

describe("frontmatter", () => {
  it("edits one property and keeps comments and body", () => {
    const text = "---\n# keep me\ntitle: a\n---\nbody\n";
    expect(setProperty(text, "title", "b")).toBe("---\n# keep me\ntitle: b\n---\nbody\n");
    expect(setProperty("body", "done", true)).toBe("---\ndone: true\n---\nbody");
    expect(setProperty("---\ndone: true\n---\nbody", "done", undefined)).toBe("body");
  });

  it("never rewrites invalid YAML", () => {
    const broken = "---\n: : [\n---\nbody";
    expect(readFrontmatter(broken).error).toBe(true);
    expect(setProperty(broken, "a", 1)).toBe(broken);
  });
});

it("extracts a heading section", () => {
  const text = "# A\nx\n## B\ny\n# C\nz";
  expect(extractSection(text, maskCode(text), "#B")).toBe("## B\ny");
  expect(extractSection(text, maskCode(text), "#a")).toBe("# A\nx\n## B\ny");
});

describe("LinkResolver", () => {
  const links = new LinkResolver(["Note.md", "a/Note.md", "a/b/Deep.md", "img/pic.png", "v1.2.md"]);

  it("prefers exact paths, then the source folder, then the shortest path", () => {
    expect(links.resolve("note", "x.md")).toBe("Note.md");
    expect(links.resolve("a/Note", "x.md")).toBe("a/Note.md");
    expect(links.resolve("deep", "x.md")).toBe("a/b/Deep.md");
    expect(links.resolve("b/deep", "x.md")).toBe("a/b/Deep.md");
    expect(links.resolve("../Note.md", "a/x.md")).toBe("Note.md");
    expect(links.resolve("pic.png", "x.md")).toBe("img/pic.png");
    expect(links.resolve("v1.2", "x.md")).toBe("v1.2.md");
    expect(links.resolve("missing", "x.md")).toBeNull();
  });

  it("writes the shortest unambiguous link text", () => {
    expect(links.linkText("a/b/Deep.md")).toBe("Deep");
    expect(links.linkText("a/Note.md")).toBe("a/Note");
  });
});
