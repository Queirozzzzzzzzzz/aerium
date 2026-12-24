import { describe, expect, it } from "vitest";
import { findMention, linkMention } from "../sidebar/mentions";
import { parseQuery } from "./queryParser";

describe("parseQuery", () => {
  it("separates words, phrases, regexes, filters and negations", () => {
    expect(parseQuery('blue "deep sea" /wa+ve/ -rain tag:#a/b -path:"old stuff" [status:done] a.b')).toEqual({
      include: ["blue", "deep sea", "wa+ve", "a\\.b"],
      exclude: ["rain"],
      filters: [
        { kind: "tag", value: "a/b", negated: false },
        { kind: "path", value: "old stuff", negated: true },
        { kind: "property", value: "status:done", negated: false },
      ],
    });
  });

  it("treats a path-like word as text, not a regex", () => {
    expect(parseQuery("/a/b.md").include).toEqual(["/a/b\\.md"]);
  });
});

describe("unlinked mentions", () => {
  it("ignores existing links, code and partial words", () => {
    expect(findMention("see [[Rain]] and `Rain` and Rainbow", ["Rain"])).toBeNull();
    expect(findMention("the rain falls", ["Rain"])).toEqual({ from: 4, to: 8 });
  });

  it("keeps the original wording when linking", () => {
    expect(linkMention("a\nthe rain cycle", 1, ["Rain Cycle"], "Rain Cycle")).toBe("a\nthe [[Rain Cycle|rain cycle]]");
  });
});
