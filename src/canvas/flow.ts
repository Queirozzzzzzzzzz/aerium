/** Conversion between JSON Canvas and React Flow's nodes and edges. */
import { MarkerType, type Edge, type Node } from "@xyflow/react";
import { colorOf, type CanvasData, type CanvasEdge, type CanvasNode, type Side } from "./jsonCanvas";

export type FlowNode = Node<{ item: CanvasNode }>;
export type FlowEdge = Edge<{ item: CanvasEdge }>;

export function toFlowNode(item: CanvasNode): FlowNode {
  return {
    id: item.id,
    type: item.type,
    position: { x: item.x, y: item.y },
    width: item.width,
    height: item.height,
    data: { item },
    // Groups sit behind the cards they contain.
    zIndex: item.type === "group" ? -1 : 0,
  };
}

export function toFlowEdge(item: CanvasEdge): FlowEdge {
  const color = colorOf(item.color);
  const arrow = { type: MarkerType.ArrowClosed, color, width: 18, height: 18 };
  return {
    id: item.id,
    source: item.fromNode,
    target: item.toNode,
    sourceHandle: item.fromSide ?? "right",
    targetHandle: item.toSide ?? "left",
    label: item.label,
    markerEnd: item.toEnd === "none" ? undefined : arrow,
    markerStart: item.fromEnd === "arrow" ? arrow : undefined,
    style: color ? { stroke: color } : undefined,
    data: { item },
  };
}

export const toFlow = (data: CanvasData) => ({ nodes: data.nodes.map(toFlowNode), edges: data.edges.map(toFlowEdge) });

export function fromFlow(base: CanvasData, nodes: FlowNode[], edges: FlowEdge[]): CanvasData {
  return {
    ...base,
    nodes: nodes.map(({ data, position, width, height }) => ({
      ...data.item,
      x: Math.round(position.x),
      y: Math.round(position.y),
      width: Math.round(width ?? data.item.width),
      height: Math.round(height ?? data.item.height),
    })),
    edges: edges.map(({ data, source, target, sourceHandle, targetHandle }) => ({
      ...data!.item,
      fromNode: source,
      toNode: target,
      fromSide: (sourceHandle ?? "right") as Side,
      toSide: (targetHandle ?? "left") as Side,
    })),
  };
}
