import {
  Background, ConnectionMode, ReactFlow, ReactFlowProvider, useReactFlow, type Connection, type XYPosition,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import fuzzysort from "fuzzysort";
import { useRef, useState, type DragEvent, type MouseEvent } from "react";
import { attachmentFolder } from "../editor/attachments";
import { DRAG_PATH, getDragPaths, hasOsFiles } from "../shared/drag";
import { displayName, dirname, extname } from "../shared/path";
import { attempt, promptText } from "../shared/ui/overlayStore";
import { Picker } from "../shared/ui/Picker";
import { droppedEntries, importEntries } from "../vault/importFiles";
import { useVault } from "../vault/vaultStore";
import type { ViewProps } from "../workspace/views/types";
import { CanvasToolbar } from "./CanvasToolbar";
import { toFlowEdge, toFlowNode, type FlowEdge, type FlowNode } from "./flow";
import { newCanvasId, type CanvasNode, type Side } from "./jsonCanvas";
import { CanvasPath, NODE_TYPES } from "./nodes";
import { useCanvasDocument } from "./useCanvasDocument";
import "./canvas.css";

const SIZES: Record<CanvasNode["type"], { width: number; height: number }> = {
  text: { width: 260, height: 140 },
  file: { width: 400, height: 320 },
  link: { width: 320, height: 130 },
  group: { width: 620, height: 420 },
};

const contains = (group: FlowNode, node: FlowNode) =>
  node.position.x >= group.position.x &&
  node.position.y >= group.position.y &&
  node.position.x + (node.width ?? 0) <= group.position.x + (group.width ?? 0) &&
  node.position.y + (node.height ?? 0) <= group.position.y + (group.height ?? 0);

function Canvas({ path }: { path: string }) {
  const canvas = useCanvasDocument(path);
  const { nodes, edges, setNodes, setEdges } = canvas;
  const flow = useReactFlow<FlowNode, FlowEdge>();
  const host = useRef<HTMLDivElement>(null);
  const [picking, setPicking] = useState<XYPosition | null>(null);
  /** Cards that move along with the group being dragged. */
  const carried = useRef<{ start: XYPosition; members: Map<string, XYPosition> } | null>(null);

  const center = (): XYPosition => {
    const box = host.current!.getBoundingClientRect();
    return flow.screenToFlowPosition({ x: box.x + box.width / 2, y: box.y + box.height / 2 });
  };

  const add = (type: CanvasNode["type"], at: XYPosition, content: Partial<CanvasNode>) => {
    const size = SIZES[type];
    const item: CanvasNode = {
      id: newCanvasId(),
      type,
      x: Math.round(at.x - size.width / 2),
      y: Math.round(at.y - size.height / 2),
      ...size,
      ...content,
    };
    setNodes((all) => [...all.map((n) => ({ ...n, selected: false })), { ...toFlowNode(item), selected: true }]);
  };

  const connect = (c: Connection) =>
    setEdges((all) => [
      ...all,
      toFlowEdge({
        id: newCanvasId(),
        fromNode: c.source,
        toNode: c.target,
        fromSide: c.sourceHandle as Side,
        toSide: c.targetHandle as Side,
      }),
    ]);

  const addLink = async () => {
    const url = (await promptText("Web address", "https://"))?.trim();
    if (url && /^https?:\/\/./i.test(url)) add("link", center(), { url });
  };

  const labelEdge = async (_: MouseEvent, edge: FlowEdge) => {
    const label = await promptText("Connection label", edge.data!.item.label ?? "");
    if (label === null) return;
    const item = { ...edge.data!.item, label: label || undefined };
    setEdges((all) => all.map((e) => (e.id === edge.id ? toFlowEdge(item) : e)));
  };

  const recolor = (color: string | undefined) => {
    setNodes((all) => all.map((n) => (n.selected ? { ...n, data: { item: { ...n.data.item, color } } } : n)));
    setEdges((all) => all.map((e) => (e.selected ? { ...toFlowEdge({ ...e.data!.item, color }), selected: true } : e)));
  };

  // Cascaded, so that the cards do not hide one another.
  const addCards = (files: string[], at: XYPosition) =>
    files.forEach((file, i) => add("file", { x: at.x + i * 40, y: at.y + i * 40 }, { file }));

  /** Copies files from outside the app to the attachment folder, one card each. */
  const importCards = (data: DataTransfer, at: XYPosition) => {
    const entries = droppedEntries(data).filter((e) => e.isFile);
    void attempt(async () => {
      const folder = attachmentFolder(useVault.getState().data.attachmentFolder, path);
      addCards(await importEntries(entries, folder), at);
    });
  };

  const drop = (event: DragEvent) => {
    if (hasOsFiles(event.dataTransfer)) {
      event.preventDefault();
      importCards(event.dataTransfer, flow.screenToFlowPosition({ x: event.clientX, y: event.clientY }));
      return;
    }
    const files = getDragPaths(event.dataTransfer).filter((p) => !useVault.getState().files.get(p)?.isDir);
    if (!files.length) return;
    event.preventDefault();
    addCards(files, flow.screenToFlowPosition({ x: event.clientX, y: event.clientY }));
  };

  const vaultFiles = () =>
    [...useVault.getState().files.values()].filter((e) => !e.isDir && extname(e.path) !== "canvas").map((e) => e.path);

  if (canvas.state === "invalid") {
    return <div className="view-placeholder">This file is not a valid canvas. It has been left untouched.</div>;
  }
  const hasSelection = nodes.some((n) => n.selected) || edges.some((e) => e.selected);

  return (
    <div
      ref={host}
      className="canvas-view"
      onDragOver={(e) =>
        (e.dataTransfer.types.includes(DRAG_PATH) || hasOsFiles(e.dataTransfer)) && e.preventDefault()
      }
      onDrop={drop}
      onDoubleClick={(e) => {
        if ((e.target as HTMLElement).classList.contains("react-flow__pane")) {
          add("text", flow.screenToFlowPosition({ x: e.clientX, y: e.clientY }), { text: "" });
        }
      }}
      onKeyDown={(e) => {
        if (!(e.ctrlKey || e.metaKey) || (e.target as HTMLElement).closest("textarea, input")) return;
        const key = e.key.toLowerCase();
        if (key !== "z" && key !== "y") return;
        e.preventDefault();
        if (key === "y" || e.shiftKey) canvas.redo();
        else canvas.undo();
      }}
    >
      {canvas.state === "ready" && (
        <ReactFlow
          nodes={nodes}
          edges={edges}
          nodeTypes={NODE_TYPES}
          onNodesChange={canvas.onNodesChange}
          onEdgesChange={canvas.onEdgesChange}
          onConnect={connect}
          onEdgeDoubleClick={labelEdge}
          onNodeDragStart={(_, node) => {
            carried.current =
              node.type === "group"
                ? { start: node.position, members: new Map(nodes.filter((n) => n.id !== node.id && !n.selected && contains(node, n)).map((n) => [n.id, n.position])) }
                : null;
          }}
          onNodeDrag={(_, node) => {
            const group = carried.current;
            if (!group) return;
            const dx = node.position.x - group.start.x;
            const dy = node.position.y - group.start.y;
            setNodes((all) =>
              all.map((n) => {
                const from = group.members.get(n.id);
                return from ? { ...n, position: { x: from.x + dx, y: from.y + dy } } : n;
              }),
            );
          }}
          connectionMode={ConnectionMode.Loose}
          deleteKeyCode={["Delete", "Backspace"]}
          zoomOnDoubleClick={false}
          elevateNodesOnSelect={false}
          minZoom={0.1}
          fitView
          fitViewOptions={{ maxZoom: 1, padding: 0.15 }}
          onlyRenderVisibleElements={nodes.length > 100}
        >
          <Background gap={24} />
        </ReactFlow>
      )}
      <CanvasToolbar
        onText={() => add("text", center(), { text: "" })}
        onFile={() => setPicking(center())}
        onLink={addLink}
        onGroup={() => add("group", center(), { label: "" })}
        onFit={() => void flow.fitView({ duration: 250, maxZoom: 1 })}
        onUndo={canvas.undo}
        onRedo={canvas.redo}
        onColor={recolor}
        onDelete={() => void flow.deleteElements({ nodes: nodes.filter((n) => n.selected), edges: edges.filter((e) => e.selected) })}
        hasSelection={hasSelection}
      />
      {picking && (
        <Picker
          placeholder="Add a file to the canvas…"
          items={(query) => (query ? fuzzysort.go(query, vaultFiles(), { limit: 60 }).map((r) => r.target) : vaultFiles().slice(0, 60))}
          keyOf={(file) => file}
          render={(file) => (
            <>
              <span>{displayName(file)}</span>
              <small>{dirname(file)}</small>
            </>
          )}
          onPick={(file) => file && add("file", picking, { file })}
          onClose={() => setPicking(null)}
        />
      )}
    </div>
  );
}

export function CanvasView({ tab }: ViewProps) {
  return (
    <CanvasPath.Provider value={tab.view.path!}>
      <ReactFlowProvider>
        <Canvas path={tab.view.path!} />
      </ReactFlowProvider>
    </CanvasPath.Provider>
  );
}
