/** Draws the graph on a canvas with `force-graph`, using the theme's colours. */
import ForceGraph, { type NodeObject } from "force-graph";
import type { GraphData, GraphNode } from "./buildGraph";

type Node = NodeObject & GraphNode;

interface Palette {
  note: string;
  attachment: string;
  tag: string;
  unresolved: string;
  link: string;
  active: string;
  text: string;
}

function readPalette(): Palette {
  const style = getComputedStyle(document.documentElement);
  const value = (name: string) => style.getPropertyValue(name).trim();
  return {
    note: value("--accent-bright"),
    attachment: value("--syn-keyword"),
    tag: value("--leaf"),
    unresolved: value("--text-faint"),
    link: value("--graph-link"),
    active: value("--accent"),
    text: value("--text"),
  };
}

/** Above this many nodes, decoration is dropped to keep panning and zooming smooth. */
const LARGE = 1500;

const radius = (node: GraphNode) => 3 + Math.min(9, Math.sqrt(node.degree) * 1.4);

export function createGraphRenderer(element: HTMLElement, onClick: (node: GraphNode, event: MouseEvent) => void) {
  const graph = new ForceGraph<Node>(element);
  let palette = readPalette();
  let center = "";
  let hovered: Node | null = null;
  let near = new Set<string>();
  let links: GraphData["links"] = [];
  let fitPending = true;
  let ticks = 0;
  let large = false;

  const idOf = (end: unknown) => (typeof end === "object" ? (end as Node).id : end) as string;
  const touchesHovered = (link: { source?: unknown; target?: unknown }) =>
    hovered !== null && (idOf(link.source) === hovered.id || idOf(link.target) === hovered.id);

  // Re-setting a paint property repaints the canvas while redraws are paused.
  const repaint = () => graph.linkWidth(graph.linkWidth());

  graph
    .backgroundColor("rgba(0,0,0,0)")
    // Links are not clickable, so leave them out of hit testing.
    .linkPointerAreaPaint(() => {})
    .linkColor((link) => (touchesHovered(link) ? palette.active : palette.link))
    .linkWidth((link) => (touchesHovered(link) ? 1.6 : 1))
    .nodeLabel(() => "")
    .nodeCanvasObject((node, context, scale) => {
      const r = radius(node);
      const faded = hovered !== null && node !== hovered && !near.has(node.id);
      context.globalAlpha = faded ? 0.25 : 1;
      context.beginPath();
      context.arc(node.x!, node.y!, r, 0, 2 * Math.PI);
      context.fillStyle = node.id === center ? palette.active : palette[node.kind];
      context.fill();
      // A small highlight gives each node a glassy bead look.
      if (scale > 0.8 && !large) {
        context.beginPath();
        context.ellipse(node.x!, node.y! - r * 0.4, r * 0.62, r * 0.36, 0, 0, 2 * Math.PI);
        context.fillStyle = "rgba(255,255,255,0.5)";
        context.fill();
      }
      // Labels appear when zoomed in, or for the hovered neighbourhood.
      const showLabel = node === hovered || near.has(node.id) || node.id === center || scale > (large ? 2.5 : 1.1);
      if (showLabel && !faded) {
        context.font = `${12 / scale}px "Segoe UI", sans-serif`;
        context.textAlign = "center";
        context.textBaseline = "top";
        context.fillStyle = palette.text;
        context.fillText(node.name, node.x!, node.y! + r + 3 / scale);
      }
      context.globalAlpha = 1;
    })
    .nodePointerAreaPaint((node, color, context) => {
      context.fillStyle = color;
      context.beginPath();
      context.arc(node.x!, node.y!, radius(node) + 2, 0, 2 * Math.PI);
      context.fill();
    })
    .onNodeHover((node) => {
      hovered = node;
      near = new Set(
        node ? links.flatMap((l) => (idOf(l.source) === node.id ? [idOf(l.target)] : idOf(l.target) === node.id ? [idOf(l.source)] : [])) : [],
      );
      element.style.cursor = node ? "pointer" : "";
      repaint();
    })
    .onNodeClick((node, event) => onClick(node, event))
    // Frame the graph once the layout has mostly settled.
    .onEngineTick(() => {
      if (fitPending && ++ticks === (large ? 25 : 60)) {
        fitPending = false;
        graph.zoomToFit(400, 40);
      }
    });

  const resize = new ResizeObserver(() => {
    const { clientWidth, clientHeight } = element;
    // A hidden tab has no size; stop animating until it is shown again.
    if (!clientWidth || !clientHeight) graph.pauseAnimation();
    else graph.width(clientWidth).height(clientHeight).resumeAnimation();
  });
  resize.observe(element);

  const theme = new MutationObserver(() => {
    palette = readPalette();
    repaint();
  });
  theme.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme", "data-skin", "style"] });

  return {
    setData(data: GraphData, centerId: string) {
      center = centerId;
      // Reuse node objects so that existing positions are kept.
      const previous = new Map((graph.graphData().nodes as Node[]).map((n) => [n.id, n]));
      const nodes = data.nodes.map((n) => Object.assign(previous.get(n.id) ?? {}, n));
      links = data.links.map((l) => ({ ...l }));
      large = nodes.length > LARGE;
      graph
        // Small graphs redraw continuously so hover effects are instant.
        .autoPauseRedraw(large)
        .cooldownTime(large ? 5000 : 8000)
        .d3AlphaDecay(large ? 0.05 : 0.0228);
      (graph.d3Force("charge") as unknown as { distanceMax: (d: number) => void }).distanceMax(large ? 250 : Infinity);
      if (previous.size === 0 && nodes.length) {
        fitPending = true;
        ticks = 0;
      }
      graph.graphData({ nodes, links: links as never });
    },
    fit: () => graph.zoomToFit(400, 40),
    destroy() {
      resize.disconnect();
      theme.disconnect();
      graph._destructor();
    },
  };
}
