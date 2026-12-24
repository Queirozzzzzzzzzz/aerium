import { Maximize, SlidersHorizontal } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { openLink } from "../markdown/openLink";
import { searchFor } from "../search/searchStore";
import { updateSettings, useSettings } from "../settings/settingsStore";
import { allNotes, resolver, useIndex } from "../vault/metadata";
import { useVault } from "../vault/vaultStore";
import { allGroups, type OpenTarget } from "../workspace/layout";
import { change, openFile, targetFor, useWorkspace } from "../workspace/store";
import type { ViewProps } from "../workspace/views/types";
import { buildGraph, filterGraph, neighbourhood, type GraphNode, type GraphOptions } from "./buildGraph";
import { createGraphRenderer } from "./renderer";
import "./graph.css";

const LABELS: Record<keyof GraphOptions, string> = {
  tags: "Tags",
  attachments: "Attachments",
  unresolved: "Notes not yet created",
  orphans: "Unlinked notes",
};

/** From a local graph, open notes in another pane so the graph stays visible. */
function openFromGraph(path: string, local: boolean, target: OpenTarget) {
  if (local && target === "current") {
    const layout = useWorkspace.getState();
    const other = allGroups(layout.root).find((g) => g.id !== layout.activeGroup);
    if (other) change((l) => ({ ...l, activeGroup: other.id }));
    else return openFile(path, { target: "right" });
  }
  openFile(path, { target });
}

export function GraphView({ tab }: ViewProps) {
  const center = tab.view.path ?? "";
  const options = useSettings((s) => s.graph);
  const version = useIndex((s) => s.version);
  const [filter, setFilter] = useState("");
  const [depth, setDepth] = useState(1);
  const [panel, setPanel] = useState(false);
  const host = useRef<HTMLDivElement>(null);
  const renderer = useRef<ReturnType<typeof createGraphRenderer>>(null);

  const graph = useMemo(() => {
    const files = [...useVault.getState().files.values()].filter((e) => !e.isDir).map((e) => e.path);
    const full = buildGraph(files, allNotes(), resolver(), center ? { ...options, orphans: true } : options);
    return filterGraph(center ? neighbourhood(full, center, depth) : full, filter);
  }, [version, options, filter, depth, center]);

  useEffect(() => {
    renderer.current = createGraphRenderer(host.current!, (node: GraphNode, event) => {
      if (node.kind === "tag") searchFor(`tag:${node.name}`);
      else if (node.kind === "unresolved") openLink(node.name, "", center, targetFor(event));
      else openFromGraph(node.id, Boolean(center), targetFor(event));
    });
    return () => renderer.current?.destroy();
  }, [center]);

  useEffect(() => renderer.current?.setData(graph, center), [graph, center]);

  return (
    <div className="graph-view">
      <div ref={host} className="graph-canvas" />
      <div className="graph-controls">
        <button className={`icon-btn ${panel ? "active" : ""}`} title="Graph options" onClick={() => setPanel(!panel)}>
          <SlidersHorizontal size={15} />
        </button>
        <button className="icon-btn" title="Fit to window" onClick={() => renderer.current?.fit()}>
          <Maximize size={15} />
        </button>
      </div>
      {panel && (
        <div className="graph-panel">
          <input className="input" placeholder="Filter by name…" value={filter} onChange={(e) => setFilter(e.target.value)} />
          {(Object.keys(LABELS) as (keyof GraphOptions)[]).map((key) => (
            <label key={key}>
              <input
                type="checkbox"
                checked={options[key]}
                onChange={(e) => updateSettings({ graph: { ...options, [key]: e.target.checked } })}
              />
              {LABELS[key]}
            </label>
          ))}
          {center && (
            <label>
              Depth {depth}
              <input type="range" min={1} max={4} value={depth} onChange={(e) => setDepth(Number(e.target.value))} />
            </label>
          )}
        </div>
      )}
      <div className="graph-count">
        {graph.nodes.length} nodes · {graph.links.length} links
      </div>
    </div>
  );
}
