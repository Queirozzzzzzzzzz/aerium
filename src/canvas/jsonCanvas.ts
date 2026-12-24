/** The open JSON Canvas format (jsoncanvas.org), as used by Obsidian. Unknown fields are preserved. */

export type Side = "top" | "right" | "bottom" | "left";

export interface CanvasNode {
  id: string;
  type: "text" | "file" | "link" | "group";
  x: number;
  y: number;
  width: number;
  height: number;
  color?: string;
  text?: string;
  file?: string;
  subpath?: string;
  url?: string;
  label?: string;
}

export interface CanvasEdge {
  id: string;
  fromNode: string;
  toNode: string;
  fromSide?: Side;
  toSide?: Side;
  fromEnd?: "none" | "arrow";
  toEnd?: "none" | "arrow";
  color?: string;
  label?: string;
}

export interface CanvasData {
  nodes: CanvasNode[];
  edges: CanvasEdge[];
}

export const newCanvasId = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => b.toString(16).padStart(2, "0")).join("");

/** Throws when the text is not a canvas, so that it is never overwritten. */
export function parseCanvas(text: string): CanvasData {
  if (!text.trim()) return { nodes: [], edges: [] };
  const data = JSON.parse(text) as Partial<CanvasData> | null;
  const list = (value: unknown) => value === undefined || Array.isArray(value);
  if (typeof data !== "object" || data === null || !list(data.nodes) || !list(data.edges)) {
    throw new Error("Not a JSON Canvas file");
  }
  return { ...data, nodes: data.nodes ?? [], edges: data.edges ?? [] };
}

/** One node or edge per line, like Obsidian, which keeps diffs small. */
export function serializeCanvas({ nodes, edges, ...rest }: CanvasData): string {
  const list = (items: unknown[]) =>
    items.length ? `[\n${items.map((item) => `\t\t${JSON.stringify(item)}`).join(",\n")}\n\t]` : "[]";
  const extra = Object.entries(rest).map(([key, value]) => `,\n\t${JSON.stringify(key)}:${JSON.stringify(value)}`);
  return `{\n\t"nodes":${list(nodes)},\n\t"edges":${list(edges)}${extra.join("")}\n}`;
}

const PRESETS: Record<string, string> = {
  "1": "#e0576a",
  "2": "#e8913a",
  "3": "#d9b92e",
  "4": "#3fae6a",
  "5": "#2bb3c4",
  "6": "#8a6fd6",
};

export const canvasColors = Object.keys(PRESETS);
export const colorOf = (color: string | undefined) => (color ? (PRESETS[color] ?? color) : undefined);
