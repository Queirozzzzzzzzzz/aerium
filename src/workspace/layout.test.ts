import { describe, expect, it } from "vitest";
import {
  activeGroup, activeTab, allGroups, closeTab, createLayout, moveTab, navigate, openView, removePaths,
  renamePaths, restoreLayout, splitGroup, splitWithTab, togglePin, type Layout, type ViewState,
} from "./layout";

const note = (path: string): ViewState => ({ type: "markdown", path });
const paths = (layout: Layout) => allGroups(layout.root).map((g) => g.tabs.map((t) => t.view.path));

describe("layout", () => {
  const one = openView(createLayout(), note("a.md"));

  it("reuses the current tab, keeping history", () => {
    const two = openView(one, note("b.md"));
    expect(paths(two)).toEqual([["b.md"]]);
    const back = navigate(two, activeTab(two)!.id, "back");
    expect(activeTab(back)!.view.path).toBe("a.md");
    expect(activeTab(navigate(back, activeTab(back)!.id, "forward"))!.view.path).toBe("b.md");
  });

  it("never replaces a pinned tab", () => {
    const pinned = togglePin(one, activeTab(one)!.id);
    expect(paths(openView(pinned, note("b.md")))).toEqual([["a.md", "b.md"]]);
  });

  it("splits, moves tabs between panes and collapses empty panes", () => {
    const split = openView(one, note("b.md"), "right");
    expect(paths(split)).toEqual([["a.md"], ["b.md"]]);
    const [left, right] = allGroups(split.root);
    const merged = moveTab(split, right!.tabs[0]!.id, left!.id);
    expect(paths(merged)).toEqual([["a.md", "b.md"]]);
    expect(merged.root.kind).toBe("group");
  });

  it("keeps same-direction splits flat", () => {
    let layout = splitGroup(one, activeGroup(one).id, "right");
    layout = splitGroup(layout, activeGroup(layout).id, "right");
    expect(layout.root.kind === "split" && layout.root.children).toHaveLength(3);
  });

  it("splits by dropping a tab on an edge, but not a lone tab onto itself", () => {
    const two = openView(one, note("b.md"), "tab");
    const group = activeGroup(two);
    expect(paths(splitWithTab(two, group.tabs[1]!.id, group.id, "left"))).toEqual([["b.md"], ["a.md"]]);
    expect(splitWithTab(one, activeTab(one)!.id, activeGroup(one).id, "right")).toBe(one);
  });

  it("follows renames and closes deleted files", () => {
    const two = openView(one, note("dir/b.md"), "tab");
    expect(paths(renamePaths(two, "dir", "other"))).toEqual([["a.md", "other/b.md"]]);
    const removed = removePaths(two, (p) => p === "dir/b.md");
    expect(paths(removed)).toEqual([["a.md"]]);
    expect(activeTab(removed)!.view.path).toBe("a.md");
    expect(paths(closeTab(removed, activeTab(removed)!.id))).toEqual([[]]);
  });

  it("restores valid layouts and replaces broken ones", () => {
    expect(restoreLayout(JSON.parse(JSON.stringify(one)))).toEqual(one);
    expect(restoreLayout({ root: { kind: "split", children: [] } }).root.kind).toBe("group");
    expect(restoreLayout(null).root.kind).toBe("group");
  });
});
