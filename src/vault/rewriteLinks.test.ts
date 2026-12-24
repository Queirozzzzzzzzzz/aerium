import { expect, it } from "vitest";
import { movedPath } from "../shared/path";
import { LinkResolver } from "./metadata/resolver";
import { rewriteLinks } from "./rewriteLinks";

const move = (from: string, to: string, files: string[]) => ({
  before: new LinkResolver(files),
  after: new LinkResolver(files.map((f) => movedPath(f, from, to) ?? f)),
  moved: (p: string) => movedPath(p, from, to),
});

it("updates every link style and leaves code and other links alone", () => {
  const files = ["dir/Old name.md", "Other.md", "s.md"];
  const text = [
    "[[Old name]] ![[Old name#Part|alias]] [[dir/Old name]]",
    "[md](dir/Old%20name.md#x) `[[Old name]]` [[Other]] [[Missing]]",
  ].join("\n");
  expect(rewriteLinks(text, "s.md", "s.md", move("dir/Old name.md", "dir/New.md", files))).toBe(
    [
      "[[New]] ![[New#Part|alias]] [[dir/New]]",
      "[md](dir/New.md#x) `[[Old name]]` [[Other]] [[Missing]]",
    ].join("\n"),
  );
});

it("keeps short links that still resolve after a folder move", () => {
  const files = ["a/Note.md", "s.md"];
  expect(rewriteLinks("[[Note]] [[a/Note]]", "s.md", "s.md", move("a", "b", files))).toBe("[[Note]] [[b/Note]]");
});
