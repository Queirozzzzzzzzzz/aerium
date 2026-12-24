import { TriangleAlert } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { maskCode } from "../markdown/code";
import { findSubpathLine } from "../markdown/headings";
import { toggleTask } from "../markdown/interactions";
import { ReadingView } from "../markdown/ReadingView";
import { useSettings } from "../settings/settingsStore";
import { dirname, join, stem } from "../shared/path";
import { attempt, toast } from "../shared/ui/overlayStore";
import {
  editDocument, keepDocument, openDocument, releaseDocument, reloadDocument, useDocuments, type Document,
} from "../vault/documents";
import { renamePath, validateName } from "../vault/fileActions";
import { updateView } from "../workspace/layout";
import { change } from "../workspace/store";
import type { ViewProps } from "../workspace/views/types";
import { MarkdownEditor } from "./MarkdownEditor";
import { PropertiesPanel } from "./PropertiesPanel";
import "./editor.css";

function useDocument(path: string): Document | null {
  const [doc, setDoc] = useState<Document | null>(null);
  useEffect(() => {
    let mounted = true;
    const opening = openDocument(path);
    opening.then(
      (opened) => mounted && setDoc(opened),
      (error) => toast(`Could not open ${path}: ${error}`, "error"),
    );
    return () => {
      mounted = false;
      void opening.then(releaseDocument, () => {});
    };
  }, [path]);
  return doc;
}

/** The note's name, editable in place. */
function InlineTitle({ path }: { path: string }) {
  const [draft, setDraft] = useState<string | null>(null);
  const commit = () => {
    const name = draft?.trim();
    setDraft(null);
    if (!name || name === stem(path)) return;
    const problem = validateName(name);
    if (problem) toast(problem, "error");
    else void attempt(() => renamePath(path, join(dirname(path), `${name}.md`)));
  };
  return (
    <input
      className="inline-title"
      spellCheck={false}
      value={draft ?? stem(path)}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.currentTarget.blur();
        if (e.key === "Escape") setDraft(null);
      }}
    />
  );
}

export function MarkdownView({ tab }: ViewProps) {
  const path = tab.view.path!;
  const doc = useDocument(path);
  const status = useDocuments((s) => s[path]);
  const defaultMode = useSettings((s) => s.defaultMode);
  const readable = useSettings((s) => s.readableWidth);
  const scroller = useRef<HTMLDivElement>(null);
  const mode = tab.view.mode ?? defaultMode;
  const { line, subpath } = tab.view;

  const arrived = useCallback(
    () => change((l) => updateView(l, tab.id, { line: undefined, subpath: undefined })),
    [tab.id],
  );
  const content = status?.content;

  // In reading view, scroll to the requested heading or line.
  useEffect(() => {
    if (mode !== "reading" || content === undefined || (line === undefined && !subpath)) return;
    const target = line ?? findSubpathLine(content, maskCode(content), subpath!);
    if (target !== null) {
      const blocks = [...scroller.current!.querySelectorAll<HTMLElement>("[data-line]")];
      blocks.filter((b) => Number(b.dataset.line) <= target).at(-1)?.scrollIntoView({ block: "start" });
    }
    arrived();
  }, [mode, content !== undefined, line, subpath]);

  if (!doc || content === undefined) return null;
  const edit = (next: string) => editDocument(doc, next, "view");

  return (
    <div className="markdown-view">
      {status?.conflict && (
        <div className="conflict-bar" role="alert">
          <TriangleAlert size={15} />
          <span>This file changed on disk while you had unsaved edits.</span>
          <button className="btn" onClick={() => attempt(() => reloadDocument(path))}>
            Use disk version
          </button>
          <button className="btn btn-primary" onClick={() => attempt(() => keepDocument(path))}>
            Keep my version
          </button>
        </div>
      )}
      <div ref={scroller} className="note-scroll">
        <div className={`note ${readable ? "readable" : ""}`}>
          <InlineTitle key={path} path={path} />
          {mode !== "source" && <PropertiesPanel content={content} onChange={edit} />}
          {mode === "reading" ? (
            <ReadingView content={content} path={path} onToggleTask={(n) => edit(toggleTask(content, n))} />
          ) : (
            <MarkdownEditor doc={doc} tabId={tab.id} mode={mode} destination={{ line, subpath }} onArrived={arrived} />
          )}
        </div>
      </div>
    </div>
  );
}
