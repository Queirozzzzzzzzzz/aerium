import { EditorState } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { useEffect, useRef } from "react";
import { maskCode } from "../markdown/code";
import { findSubpathLine } from "../markdown/headings";
import { useSettings, type EditorMode } from "../settings/settingsStore";
import { subscribeDocument, type Document } from "../vault/documents";
import { frontmatterEnd } from "./livePreview/state";
import { createState, editorDocuments, forgetEditor, reconfigure, syncContent } from "./setup";

/** Undo history and cursor per tab, kept while the editor is not mounted. */
const cache = new Map<string, { path: string; state: EditorState }>();
const CACHE_LIMIT = 30;

function remember(tabId: string, path: string, state: EditorState) {
  cache.delete(tabId);
  cache.set(tabId, { path, state });
  if (cache.size > CACHE_LIMIT) cache.delete(cache.keys().next().value!);
}

export interface Destination {
  line?: number;
  subpath?: string;
}

export function MarkdownEditor({ doc, tabId, mode, destination, onArrived }: {
  doc: Document;
  tabId: string;
  mode: EditorMode;
  destination: Destination;
  onArrived: () => void;
}) {
  const host = useRef<HTMLDivElement>(null);
  const editor = useRef<EditorView>(null);
  const settings = useSettings();

  useEffect(() => {
    const cached = cache.get(tabId);
    const reuse = cached?.path === doc.path;
    const state = reuse ? cached.state : createState(doc.content, doc.path, mode, useSettings.getState());
    const view = new EditorView({ state, parent: host.current! });
    editor.current = view;
    editorDocuments.set(view, doc);
    if (reuse) syncContent(view, doc.content);
    else {
      // Start below the frontmatter so it stays folded into the properties panel.
      const end = frontmatterEnd(view.state);
      if (end) view.dispatch({ selection: { anchor: Math.min(end + 1, view.state.doc.length) } });
    }
    // Empty notes are ready for typing, unless a text field (such as the explorer's rename box) has focus.
    if (!doc.content && !(document.activeElement instanceof HTMLInputElement)) view.focus();
    const unsubscribe = subscribeDocument(doc, (content, origin) => origin !== view && syncContent(view, content));
    return () => {
      unsubscribe();
      remember(tabId, doc.path, view.state);
      forgetEditor(view);
      view.destroy();
    };
    // The mode is applied by the effect below.
  }, [doc, tabId]);

  useEffect(() => {
    if (editor.current) reconfigure(editor.current, mode, settings);
  }, [doc, mode, settings.lineNumbers, settings.spellcheck]);

  useEffect(() => {
    const view = editor.current;
    const { line, subpath } = destination;
    if (!view || (line === undefined && !subpath)) return;
    const text = view.state.doc.toString();
    const target = line ?? findSubpathLine(text, maskCode(text), subpath!);
    if (target !== null) {
      const pos = view.state.doc.line(Math.min(target + 1, view.state.doc.lines)).from;
      view.focus();
      view.dispatch({ selection: { anchor: pos }, effects: EditorView.scrollIntoView(pos, { y: "start", yMargin: 24 }) });
    }
    onArrived();
  }, [doc, destination.line, destination.subpath]);

  return (
    <div
      ref={host}
      className="editor-host"
      onMouseDown={(event) => {
        // Clicking the empty space below the text continues writing at the end.
        if (event.target !== event.currentTarget || !editor.current) return;
        event.preventDefault();
        editor.current.focus();
        editor.current.dispatch({ selection: { anchor: editor.current.state.doc.length } });
      }}
    />
  );
}
