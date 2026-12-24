import { Handle, NodeResizer, Position, useReactFlow, type NodeProps } from "@xyflow/react";
import { ExternalLink, FileText } from "lucide-react";
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { handleMarkdownClick } from "../markdown/interactions";
import { openExternal } from "../markdown/openLink";
import { renderMarkdown } from "../markdown/renderer";
import { ipc } from "../shared/ipc";
import { displayName, fileKind } from "../shared/path";
import { useIndex } from "../vault/metadata";
import { useVault } from "../vault/vaultStore";
import { openFile, targetFor } from "../workspace/store";
import type { FlowNode } from "./flow";
import { colorOf, type CanvasNode } from "./jsonCanvas";

export const CanvasPath = createContext("");

/** Edits to one node's content. */
function useUpdate(id: string) {
  const { updateNodeData, getNode } = useReactFlow<FlowNode>();
  return (patch: Partial<CanvasNode>) => updateNodeData(id, { item: { ...getNode(id)!.data.item, ...patch } });
}

function Card({ data, selected, className, children }: NodeProps<FlowNode> & { className: string; children: ReactNode }) {
  const color = colorOf(data.item.color);
  return (
    <div className={`card ${className}`} style={color ? ({ "--card-color": color } as React.CSSProperties) : undefined}>
      <NodeResizer isVisible={selected} minWidth={120} minHeight={60} />
      {Object.values(Position).map((side) => (
        <Handle key={side} id={side} type="source" position={side} />
      ))}
      {children}
    </div>
  );
}

function Markdown({ source, path }: { source: string; path: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const version = useIndex((s) => s.version);
  useEffect(() => renderMarkdown(ref.current!, source, path), [source, path, version]);
  return <div ref={ref} className="card-content markdown-body nowheel" onClick={(e) => handleMarkdownClick(e.nativeEvent, path)} />;
}

/** Double-click to edit; blur or Escape to finish. */
function Editable({ value, onCommit, className, children }: {
  value: string;
  onCommit: (value: string) => void;
  className: string;
  children: ReactNode;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const commit = () => {
    if (draft !== null && draft !== value) onCommit(draft);
    setDraft(null);
  };
  if (draft === null) {
    return (
      <div className={className} onDoubleClick={(e) => (e.stopPropagation(), setDraft(value))}>
        {children}
      </div>
    );
  }
  return (
    <textarea
      className={`card-editor nodrag nowheel ${className}`}
      autoFocus
      value={draft}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onFocus={(e) => e.target.setSelectionRange(e.target.value.length, e.target.value.length)}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === "Escape") e.currentTarget.blur();
      }}
    />
  );
}

function TextNode(props: NodeProps<FlowNode>) {
  const path = useContext(CanvasPath);
  const update = useUpdate(props.id);
  const text = props.data.item.text ?? "";
  return (
    <Card {...props} className="text-card">
      <Editable value={text} onCommit={(next) => update({ text: next })} className="card-body">
        {text ? <Markdown source={text} path={path} /> : <p className="empty-hint">Double-click to write</p>}
      </Editable>
    </Card>
  );
}

function FileContent({ path, subpath }: { path: string; subpath?: string }) {
  const mtime = useVault((s) => s.files.get(path)?.mtime);
  const [text, setText] = useState("");
  const kind = fileKind(path);
  useEffect(() => {
    if (kind === "markdown" && mtime !== undefined) ipc.read(path).then(setText, () => setText(""));
  }, [path, mtime, kind]);

  if (mtime === undefined) return <p className="empty-hint">File not found: {path}</p>;
  if (kind === "markdown") return <Markdown source={subpath ? `![[${path}${subpath}]]` : text} path={path} />;
  // Images, PDFs and media are shown the same way as embeds in notes.
  return <Markdown source={`![[${path}]]`} path={path} />;
}

function FileNode(props: NodeProps<FlowNode>) {
  const { file = "", subpath } = props.data.item;
  return (
    <Card {...props} className="file-card">
      <button className="card-title" title={file} onClick={(e) => openFile(file, { target: targetFor(e), subpath })}>
        <FileText size={13} /> {displayName(file)}
      </button>
      <FileContent path={file} subpath={subpath} />
    </Card>
  );
}

function LinkNode(props: NodeProps<FlowNode>) {
  const url = props.data.item.url ?? "";
  return (
    <Card {...props} className="link-card">
      <p className="card-url">{url}</p>
      <button className="btn nodrag" onClick={() => openExternal(url)}>
        <ExternalLink size={14} /> Open in browser
      </button>
    </Card>
  );
}

function GroupNode(props: NodeProps<FlowNode>) {
  const update = useUpdate(props.id);
  const label = props.data.item.label ?? "";
  return (
    <Card {...props} className="group-card">
      <Editable value={label} onCommit={(next) => update({ label: next })} className="group-label">
        {label || "Group"}
      </Editable>
    </Card>
  );
}

export const NODE_TYPES = { text: TextNode, file: FileNode, link: LinkNode, group: GroupNode };
