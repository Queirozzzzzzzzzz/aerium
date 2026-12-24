import { create } from "zustand";
import { on } from "../shared/events";
import { fileKind, isInside } from "../shared/path";
import { updateVaultData, useVault } from "../vault/vaultStore";
import * as model from "./layout";

export const useWorkspace = create<model.Layout>(() => model.createLayout());

/** Applies a layout change and remembers it for the current vault. */
export function change(update: (layout: model.Layout) => model.Layout) {
  useWorkspace.setState(update(useWorkspace.getState()), true);
  if (useVault.getState().info) updateVaultData({ layout: useWorkspace.getState() });
}

const VIEW_TYPES: Record<string, model.ViewType> = {
  markdown: "markdown",
  canvas: "canvas",
  image: "image",
  pdf: "pdf",
  text: "text",
  audio: "media",
  video: "media",
  other: "file",
};

export interface OpenOptions extends Pick<model.ViewState, "mode" | "subpath" | "line"> {
  target?: model.OpenTarget;
}

export function openFile(path: string, { target, ...rest }: OpenOptions = {}) {
  const view: model.ViewState = { type: VIEW_TYPES[fileKind(path)]!, path, subpath: undefined, line: undefined, ...rest };
  change((layout) => model.openView(layout, view, target));
  const others = useVault.getState().data.recentFiles.filter((p) => p !== path);
  updateVaultData({ recentFiles: [path, ...others].slice(0, 30) });
}

/** Opens a view that is not a file; a graph with a `path` is that note's local graph. */
export const openViewType = (type: "empty" | "graph", target?: model.OpenTarget, path?: string) =>
  change((layout) => model.openView(layout, { type, path }, target));

export const useActiveFile = () => useWorkspace((s) => model.activeTab(s)?.view.path ?? null);
export const activeFile = () => model.activeTab(useWorkspace.getState())?.view.path ?? null;

/** Middle click or Ctrl+click opens in a new tab, like a browser. */
export const targetFor = (event: { ctrlKey: boolean; metaKey: boolean; button: number }): model.OpenTarget =>
  event.ctrlKey || event.metaKey || event.button === 1 ? "tab" : "current";

useVault.subscribe((state, previous) => {
  if (state.info && state.info.root !== previous.info?.root) {
    useWorkspace.setState(model.restoreLayout(state.data.layout), true);
  }
});

on("renamed", ({ from, to }) => change((layout) => model.renamePaths(layout, from, to)));
on("deleting", ({ path }) => change((layout) => model.removePaths(layout, (p) => isInside(p, path))));
on("changed", ({ removed }) => {
  if (!removed.length) return;
  const gone = new Set(removed);
  change((layout) => model.removePaths(layout, (p) => gone.has(p)));
});
