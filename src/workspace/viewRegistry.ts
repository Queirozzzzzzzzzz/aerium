import type { ComponentType } from "react";
import { GraphView } from "../graph/GraphView";
import { CanvasView } from "../canvas/CanvasView";
import { MarkdownView } from "../editor/MarkdownView";
import { TextView } from "../editor/TextView";
import { displayName } from "../shared/path";
import type { ViewState, ViewType } from "./layout";
import { EmptyView } from "./views/EmptyView";
import { ImageView, MediaView, OtherFileView, PdfView } from "./views/FileViews";
import type { ViewProps } from "./views/types";

export const VIEWS: Record<ViewType, ComponentType<ViewProps>> = {
  empty: EmptyView,
  markdown: MarkdownView,
  canvas: CanvasView,
  graph: GraphView,
  image: ImageView,
  pdf: PdfView,
  media: MediaView,
  text: TextView,
  file: OtherFileView,
};

export function viewTitle(view: ViewState): string {
  if (view.type === "graph") return view.path ? `Graph of ${displayName(view.path)}` : "Graph view";
  return view.path ? displayName(view.path) : "New tab";
}
