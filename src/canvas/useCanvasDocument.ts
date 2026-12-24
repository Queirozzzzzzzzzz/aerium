/** Keeps the React Flow state and the `.canvas` file in step, with undo. */
import { useEdgesState, useNodesState } from "@xyflow/react";
import { useEffect, useRef, useState } from "react";
import { toast } from "../shared/ui/overlayStore";
import { editDocument, openDocument, releaseDocument, subscribeDocument, type Document } from "../vault/documents";
import { fromFlow, toFlow, type FlowEdge, type FlowNode } from "./flow";
import { parseCanvas, serializeCanvas, type CanvasData } from "./jsonCanvas";

const HISTORY_LIMIT = 100;

export function useCanvasDocument(path: string) {
  const [nodes, setNodes, onNodesChange] = useNodesState<FlowNode>([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState<FlowEdge>([]);
  const [state, setState] = useState<"loading" | "ready" | "invalid">("loading");
  const doc = useRef<Document>(null);
  const base = useRef<CanvasData>({ nodes: [], edges: [] });
  /** Serialised form of what is on screen; a difference means the user changed something. */
  const current = useRef("");
  const history = useRef<{ undo: string[]; redo: string[] }>({ undo: [], redo: [] });
  const self = useRef({});

  const show = (content: string) => {
    try {
      base.current = parseCanvas(content);
    } catch {
      setState("invalid");
      return;
    }
    const flow = toFlow(base.current);
    current.current = serializeCanvas(fromFlow(base.current, flow.nodes, flow.edges));
    setNodes(flow.nodes);
    setEdges(flow.edges);
    setState("ready");
  };

  useEffect(() => {
    let mounted = true;
    let unsubscribe = () => {};
    const opening = openDocument(path);
    opening.then(
      (opened) => {
        if (!mounted) return;
        doc.current = opened;
        unsubscribe = subscribeDocument(opened, (content, origin) => origin !== self.current && show(content));
        show(opened.content);
      },
      (error) => toast(`Could not open ${path}: ${error}`, "error"),
    );
    return () => {
      mounted = false;
      unsubscribe();
      doc.current = null;
      void opening.then(releaseDocument, () => {});
    };
  }, [path]);

  useEffect(() => {
    // Wait for a drag to finish so that it is one undo step.
    if (state !== "ready" || !doc.current || nodes.some((n) => n.dragging || n.resizing)) return;
    const next = serializeCanvas(fromFlow(base.current, nodes, edges));
    if (next === current.current) return;
    history.current.undo = [...history.current.undo.slice(-HISTORY_LIMIT), current.current];
    history.current.redo = [];
    current.current = next;
    editDocument(doc.current, next, self.current);
  }, [nodes, edges, state]);

  const step = (from: "undo" | "redo", to: "undo" | "redo") => {
    const content = history.current[from].pop();
    if (content === undefined || !doc.current) return;
    history.current[to].push(current.current);
    editDocument(doc.current, content, self.current);
    show(content);
  };

  return {
    state,
    nodes,
    edges,
    setNodes,
    setEdges,
    onNodesChange,
    onEdgesChange,
    undo: () => step("undo", "redo"),
    redo: () => step("redo", "undo"),
  };
}
