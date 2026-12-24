/** CodeMirror configuration. Extensions hold no component state, so editor states can be cached. */
import { autocompletion, closeBrackets, closeBracketsKeymap, completionKeymap } from "@codemirror/autocomplete";
import { defaultKeymap, history, historyKeymap, indentWithTab } from "@codemirror/commands";
import { markdown, markdownLanguage } from "@codemirror/lang-markdown";
import { bracketMatching, indentOnInput, syntaxHighlighting } from "@codemirror/language";
import { languages } from "@codemirror/language-data";
import { highlightSelectionMatches, search, searchKeymap } from "@codemirror/search";
import { Annotation, Compartment, EditorState, Transaction, type Extension } from "@codemirror/state";
import { drawSelection, dropCursor, EditorView, keymap, lineNumbers } from "@codemirror/view";
import { classHighlighter } from "@lezer/highlight";
import { openExternal, openLink } from "../markdown/openLink";
import { isExternalUrl } from "../markdown/links";
import { searchFor } from "../search/searchStore";
import type { EditorMode, Settings } from "../settings/settingsStore";
import { getDragPaths } from "../shared/drag";
import { useVault } from "../vault/vaultStore";
import { editDocument, type Document } from "../vault/documents";
import { targetFor } from "../workspace/store";
import { embedText, insertFiles } from "./attachments";
import { completeNotes } from "./autocomplete";
import { insertText } from "./formatting";
import { blockPreview } from "./livePreview/blocks";
import { inlinePreview } from "./livePreview/inline";
import { focusField, lineTouched, notePath } from "./livePreview/state";

/** Marks changes that came from the document, so they are not written back. */
const external = Annotation.define<boolean>();
const modeConfig = new Compartment();

export const editorDocuments = new WeakMap<EditorView, Document>();

/** The editor that last had focus; editing commands act on it. */
export let activeEditor: EditorView | null = null;
export const forgetEditor = (view: EditorView) => {
  if (activeEditor === view) activeEditor = null;
};

function modeExtensions(mode: EditorMode, settings: Settings): Extension {
  return [
    mode === "live" ? [focusField, inlinePreview, blockPreview, EditorView.editorAttributes.of({ class: "cm-live" })] : [],
    settings.lineNumbers ? lineNumbers() : [],
    EditorView.contentAttributes.of({ spellcheck: String(settings.spellcheck) }),
  ];
}

export const reconfigure = (view: EditorView, mode: EditorMode, settings: Settings) =>
  view.dispatch({ effects: modeConfig.reconfigure(modeExtensions(mode, settings)) });

/** Applies new text as one minimal change, which keeps the cursor in place. */
export function syncContent(view: EditorView, content: string) {
  const current = view.state.doc.toString();
  if (current === content) return;
  let start = 0;
  while (start < current.length && current[start] === content[start]) start++;
  let endOld = current.length;
  let endNew = content.length;
  while (endOld > start && endNew > start && current[endOld - 1] === content[endNew - 1]) {
    endOld--;
    endNew--;
  }
  view.dispatch({
    changes: { from: start, to: endOld, insert: content.slice(start, endNew) },
    annotations: [external.of(true), Transaction.addToHistory.of(false)],
  });
}

function onMouseDown(event: MouseEvent, view: EditorView): boolean {
  const element = (event.target as HTMLElement).closest<HTMLElement>(".cm-wikilink, .cm-wikilink-source, .cm-link, .cm-tag");
  if (!element || event.button === 2) return false;
  const modified = event.ctrlKey || event.metaKey || event.button === 1;
  // A plain click follows a rendered link; while editing the link, Ctrl is needed.
  const rendered = element.matches(".cm-wikilink") || !lineTouched(view.state, view.posAtDOM(element));
  if (!modified && (element.matches(".cm-wikilink-source") || !rendered)) return false;

  const path = view.state.facet(notePath);
  const { target, subpath, url, tag } = element.dataset;
  if (tag) searchFor(`tag:#${tag}`);
  else if (target !== undefined) openLink(target, subpath ?? "", path, targetFor(event));
  else if (url && isExternalUrl(url)) openExternal(url);
  else if (url) openLink(decodeURI(url.split("#")[0]!), "", path, targetFor(event));
  else return false;
  event.preventDefault();
  return true;
}

function onDrop(event: DragEvent, view: EditorView): boolean {
  const at = view.posAtCoords({ x: event.clientX, y: event.clientY }) ?? view.state.doc.length;
  const files = [...(event.dataTransfer?.files ?? [])];
  const paths = event.dataTransfer ? getDragPaths(event.dataTransfer) : [];
  const notes = paths.filter((p) => !useVault.getState().files.get(p)?.isDir);
  if (paths.length) insertText(view, notes.map(embedText).join("\n"), at);
  else if (files.length) insertFiles(view, view.state.facet(notePath), files, at);
  else return false;
  event.preventDefault();
  return true;
}

function onPaste(event: ClipboardEvent, view: EditorView): boolean {
  const files = [...(event.clipboardData?.files ?? [])];
  if (!files.length) return false;
  insertFiles(view, view.state.facet(notePath), files);
  event.preventDefault();
  return true;
}

/** Passes what is typed on to the editor's document. */
const saveEdits = EditorView.updateListener.of((update) => {
  const doc = editorDocuments.get(update.view);
  if (doc && update.docChanged && !update.transactions.some((t) => t.annotation(external))) {
    editDocument(doc, update.state.doc.toString(), update.view);
  }
});

/** A plain text editor: none of the Markdown behaviour. */
export function createTextState(content: string, settings: Settings): EditorState {
  return EditorState.create({
    doc: content,
    extensions: [
      history(),
      drawSelection(),
      highlightSelectionMatches(),
      search({ top: true }),
      EditorView.lineWrapping,
      modeExtensions("source", settings),
      keymap.of([...searchKeymap, ...historyKeymap, ...defaultKeymap]),
      saveEdits,
    ],
  });
}

export function createState(content: string, path: string, mode: EditorMode, settings: Settings): EditorState {
  return EditorState.create({
    doc: content,
    extensions: [
      notePath.of(path),
      history(),
      drawSelection(),
      dropCursor(),
      EditorState.allowMultipleSelections.of(true),
      indentOnInput(),
      bracketMatching(),
      closeBrackets(),
      autocompletion({ override: [completeNotes], icons: false }),
      highlightSelectionMatches(),
      search({ top: true }),
      markdown({ base: markdownLanguage, codeLanguages: languages }),
      syntaxHighlighting(classHighlighter),
      EditorView.lineWrapping,
      modeConfig.of(modeExtensions(mode, settings)),
      keymap.of([
        ...closeBracketsKeymap,
        ...completionKeymap,
        ...searchKeymap,
        ...historyKeymap,
        ...defaultKeymap,
        indentWithTab,
      ]),
      EditorView.domEventHandlers({
        mousedown: onMouseDown,
        drop: onDrop,
        paste: onPaste,
        focus: (_, view) => void (activeEditor = view),
      }),
      saveEdits,
    ],
  });
}
