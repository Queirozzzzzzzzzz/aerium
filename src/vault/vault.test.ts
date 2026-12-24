import { describe, expect, it } from "vitest";
import { movedPath } from "../shared/path";
import { settingsFromObsidian } from "./obsidianConfig";
import { visibleRows } from "./tree";

const file = (path: string, isDir = false, mtime = 0) => ({ path, isDir, mtime, size: 0 });

describe("visibleRows", () => {
  const files = [file("b.md"), file("z", true), file("z/note 10.md"), file("z/note 2.md"), file("a.md", false, 5)];

  it("lists folders first and sorts naturally, showing only expanded folders", () => {
    expect(visibleRows(files, new Set(), "name").map((r) => r.entry.path)).toEqual(["z", "a.md", "b.md"]);
    expect(visibleRows(files, new Set(["z"]), "name").map((r) => r.entry.path)).toEqual([
      "z", "z/note 2.md", "z/note 10.md", "a.md", "b.md",
    ]);
  });
});

it("movedPath follows renames of files and parent folders only", () => {
  expect(movedPath("a/b.md", "a", "c")).toBe("c/b.md");
  expect(movedPath("a.md", "a.md", "b.md")).toBe("b.md");
  expect(movedPath("ab/x.md", "a", "c")).toBeNull();
});

it("reads Obsidian preferences without inventing missing ones", () => {
  expect(
    settingsFromObsidian({ attachmentFolderPath: "./assets" }, { folder: "Daily/", format: "" }, {}),
  ).toEqual({ attachmentFolder: "./assets", dailyFolder: "Daily" });
});
