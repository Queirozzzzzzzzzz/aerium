import { describe, expect, it } from "vitest";
import { extend, single, toggle, topLevel } from "./selection";

const order = ["a", "b", "c", "d"];

describe("selection", () => {
  it("adds and removes one row at a time", () => {
    const two = toggle(single("a"), "c");
    expect([...two.paths]).toEqual(["a", "c"]);
    expect([...toggle(two, "a").paths]).toEqual(["c"]);
  });

  it("selects ranges in either direction from the same anchor", () => {
    const down = extend(single("b"), order, "d");
    expect([...down.paths]).toEqual(["b", "c", "d"]);
    expect([...extend(down, order, "a").paths]).toEqual(["a", "b"]);
  });

  it("starts over when the anchor is no longer shown", () => {
    expect([...extend(single("gone"), order, "c").paths]).toEqual(["c"]);
  });

  it("leaves out items covered by a selected folder", () => {
    expect(topLevel(["x", "x/y/z.md", "x2/a.md", "n.md"])).toEqual(["x", "x2/a.md", "n.md"]);
  });
});
