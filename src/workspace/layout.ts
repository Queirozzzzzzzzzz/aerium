/** Pure model of the workspace: a tree of splits whose leaves are groups of tabs. */
import type { EditorMode } from "../settings/settingsStore";
import { movedPath } from "../shared/path";

export type ViewType = "empty" | "markdown" | "canvas" | "graph" | "image" | "pdf" | "media" | "text" | "file";

export interface ViewState {
  type: ViewType;
  path?: string;
  mode?: EditorMode;
  /** Where to scroll on open: a `#Heading` / `#^block` subpath, or a line. */
  subpath?: string;
  line?: number;
}

export interface Tab {
  id: string;
  view: ViewState;
  pinned: boolean;
  back: ViewState[];
  forward: ViewState[];
}

export interface Group {
  kind: "group";
  id: string;
  tabs: Tab[];
  activeTab: string;
}

export type Direction = "horizontal" | "vertical";

export interface Split {
  kind: "split";
  id: string;
  direction: Direction;
  children: LayoutNode[];
}

export type LayoutNode = Group | Split;

export interface Layout {
  root: LayoutNode;
  activeGroup: string;
}

export type OpenTarget = "current" | "tab" | "right" | "down";
export type Side = "left" | "right" | "top" | "bottom";

const HISTORY_LIMIT = 50;
const newId = () => Math.random().toString(36).slice(2, 10);

const createTab = (view: ViewState): Tab => ({ id: newId(), view, pinned: false, back: [], forward: [] });
const createGroup = (tabs: Tab[] = []): Group => ({ kind: "group", id: newId(), tabs, activeTab: tabs[0]?.id ?? "" });

export function createLayout(): Layout {
  const root = createGroup();
  return { root, activeGroup: root.id };
}

export function allGroups(node: LayoutNode): Group[] {
  return node.kind === "group" ? [node] : node.children.flatMap(allGroups);
}

export function activeGroup(layout: Layout): Group {
  const groups = allGroups(layout.root);
  return groups.find((g) => g.id === layout.activeGroup) ?? groups[0]!;
}

export function activeTab(layout: Layout): Tab | undefined {
  const group = activeGroup(layout);
  return group.tabs.find((t) => t.id === group.activeTab);
}

const groupOfTab = (layout: Layout, tabId: string) =>
  allGroups(layout.root).find((g) => g.tabs.some((t) => t.id === tabId));

/** Rebuilds the tree, replacing groups and dropping those for which `change` returns `null`. */
function mapGroups(node: LayoutNode, change: (group: Group) => LayoutNode | null): LayoutNode | null {
  if (node.kind === "group") return change(node);
  const children: LayoutNode[] = [];
  for (const child of node.children) {
    const next = mapGroups(child, change);
    if (!next) continue;
    // Merge nested splits that run in the same direction.
    if (next.kind === "split" && next.direction === node.direction) children.push(...next.children);
    else children.push(next);
  }
  if (children.length === 0) return null;
  return children.length === 1 ? children[0]! : { ...node, children };
}

/** Applies `change` and removes groups left without tabs (except the last one). */
function transform(layout: Layout, change: (group: Group) => LayoutNode | null): Layout {
  const root =
    mapGroups(layout.root, (group) => {
      const next = change(group);
      return next?.kind === "group" && next.tabs.length === 0 ? null : next;
    }) ?? createGroup();
  const groups = allGroups(root);
  const active = groups.some((g) => g.id === layout.activeGroup) ? layout.activeGroup : groups[0]!.id;
  return { root, activeGroup: active };
}

const updateGroup = (layout: Layout, id: string, change: (group: Group) => LayoutNode | null) =>
  transform(layout, (g) => (g.id === id ? change(g) : g));

const mapTabs = (layout: Layout, change: (tab: Tab) => Tab) =>
  transform(layout, (g) => ({ ...g, tabs: g.tabs.map(change) }));

/** Sets the tabs of a group, keeping a neighbouring tab active if the current one left. */
function withTabs(group: Group, tabs: Tab[]): Group {
  if (tabs.some((t) => t.id === group.activeTab)) return { ...group, tabs };
  const index = group.tabs.findIndex((t) => t.id === group.activeTab);
  return { ...group, tabs, activeTab: tabs[Math.min(Math.max(index, 0), tabs.length - 1)]?.id ?? "" };
}

const sameView = (a: ViewState, b: ViewState) => a.type === b.type && a.path === b.path;

function showInTab(tab: Tab, view: ViewState): Tab {
  if (sameView(tab.view, view)) return { ...tab, view: { ...tab.view, ...view } };
  const back = tab.view.type === "empty" ? tab.back : [...tab.back, tab.view].slice(-HISTORY_LIMIT);
  return { ...tab, view, back, forward: [] };
}

function splitAt(layout: Layout, groupId: string, side: Side, tab: Tab): Layout {
  const added = createGroup([tab]);
  const direction: Direction = side === "left" || side === "right" ? "horizontal" : "vertical";
  const before = side === "left" || side === "top";
  const next = updateGroup(layout, groupId, (group) => ({
    kind: "split",
    id: newId(),
    direction,
    children: before ? [added, group] : [group, added],
  }));
  return { ...next, activeGroup: added.id };
}

export function openView(layout: Layout, view: ViewState, target: OpenTarget = "current"): Layout {
  const group = activeGroup(layout);
  if (target === "right" || target === "down") {
    return splitAt(layout, group.id, target === "right" ? "right" : "bottom", createTab(view));
  }
  const current = group.tabs.find((t) => t.id === group.activeTab);
  const reuse = current && (current.view.type === "empty" || (target === "current" && (!current.pinned || sameView(current.view, view))));
  if (reuse) {
    return updateGroup(layout, group.id, (g) => ({
      ...g,
      tabs: g.tabs.map((t) => (t.id === current.id ? showInTab(t, view) : t)),
    }));
  }
  const tab = createTab(view);
  return updateGroup(layout, group.id, (g) => {
    const index = g.tabs.findIndex((t) => t.id === g.activeTab) + 1;
    return { ...g, tabs: [...g.tabs.slice(0, index), tab, ...g.tabs.slice(index)], activeTab: tab.id };
  });
}

export function activateTab(layout: Layout, groupId: string, tabId: string): Layout {
  return { ...updateGroup(layout, groupId, (g) => ({ ...g, activeTab: tabId })), activeGroup: groupId };
}

export function closeTabs(layout: Layout, shouldClose: (tab: Tab) => boolean): Layout {
  return transform(layout, (g) => withTabs(g, g.tabs.filter((t) => !shouldClose(t))));
}

export const closeTab = (layout: Layout, tabId: string) => closeTabs(layout, (t) => t.id === tabId);

export function splitGroup(layout: Layout, groupId: string, side: "right" | "bottom"): Layout {
  const group = allGroups(layout.root).find((g) => g.id === groupId);
  const view = group?.tabs.find((t) => t.id === group.activeTab)?.view ?? { type: "empty" };
  return splitAt(layout, groupId, side, createTab({ ...view }));
}

/** Moves a tab to position `index` of a group, or to the end. */
export function moveTab(layout: Layout, tabId: string, groupId: string, index?: number): Layout {
  const source = groupOfTab(layout, tabId);
  const tab = source?.tabs.find((t) => t.id === tabId);
  if (!source || !tab) return layout;
  const moved = transform(layout, (g) => {
    const without = g.tabs.filter((t) => t.id !== tabId);
    if (g.id !== groupId) return withTabs(g, without);
    let at = index ?? without.length;
    // Account for the tab having been removed from before the insertion point.
    const from = g.tabs.findIndex((t) => t.id === tabId);
    if (from >= 0 && from < at && index !== undefined) at--;
    return { ...g, tabs: [...without.slice(0, at), tab, ...without.slice(at)], activeTab: tabId };
  });
  return { ...moved, activeGroup: groupId };
}

/** Drops a tab on the edge of a group, creating a new pane there. */
export function splitWithTab(layout: Layout, tabId: string, groupId: string, side: Side): Layout {
  const source = groupOfTab(layout, tabId);
  const tab = source?.tabs.find((t) => t.id === tabId);
  if (!source || !tab || (source.id === groupId && source.tabs.length === 1)) return layout;
  const removed = transform(layout, (g) => withTabs(g, g.tabs.filter((t) => t.id !== tabId)));
  return splitAt(removed, groupId, side, tab);
}

export function updateView(layout: Layout, tabId: string, patch: Partial<ViewState>): Layout {
  return mapTabs(layout, (t) => (t.id === tabId ? { ...t, view: { ...t.view, ...patch } } : t));
}

export function togglePin(layout: Layout, tabId: string): Layout {
  return mapTabs(layout, (t) => (t.id === tabId ? { ...t, pinned: !t.pinned } : t));
}

export function navigate(layout: Layout, tabId: string, direction: "back" | "forward"): Layout {
  return mapTabs(layout, (tab) => {
    const view = tab[direction].at(-1);
    if (tab.id !== tabId || !view) return tab;
    const other = direction === "back" ? "forward" : "back";
    return { ...tab, view, [direction]: tab[direction].slice(0, -1), [other]: [...tab[other], tab.view] };
  });
}

export function renamePaths(layout: Layout, from: string, to: string): Layout {
  const move = (view: ViewState): ViewState => {
    const path = view.path === undefined ? null : movedPath(view.path, from, to);
    return path === null ? view : { ...view, path };
  };
  return mapTabs(layout, (t) => ({ ...t, view: move(t.view), back: t.back.map(move), forward: t.forward.map(move) }));
}

/** Closes tabs showing files that were deleted and forgets them from history. */
export function removePaths(layout: Layout, deleted: (path: string) => boolean): Layout {
  const gone = (view: ViewState) => view.path !== undefined && deleted(view.path);
  const closed = closeTabs(layout, (t) => gone(t.view));
  return mapTabs(closed, (t) => ({
    ...t,
    back: t.back.filter((v) => !gone(v)),
    forward: t.forward.filter((v) => !gone(v)),
  }));
}


/** A stored layout, or a fresh one if it is missing or malformed. */
export function restoreLayout(stored: unknown): Layout {
  const valid = (node: unknown): node is LayoutNode => {
    const n = node as { kind?: string; tabs?: Partial<Tab>[]; children?: unknown[] } | null;
    if (n?.kind === "group") return Array.isArray(n.tabs) && n.tabs.every((t) => t?.view?.type && t.id);
    return n?.kind === "split" && Array.isArray(n.children) && n.children.length > 0 && n.children.every(valid);
  };
  const layout = stored as Layout | null;
  return layout && valid(layout.root) ? layout : createLayout();
}
