/** Replaces whole blocks (tables, callouts, math, embeds, frontmatter) with their rendering. */
import { syntaxTree } from "@codemirror/language";
import { StateEffect, StateField, type EditorState, type Range } from "@codemirror/state";
import { Decoration, EditorView, ViewPlugin, type DecorationSet } from "@codemirror/view";
import { useIndex } from "../../vault/metadata";
import { isLoneEmbed } from "./inline";
import { focusField, frontmatterEnd, inCode, notePath, touches } from "./state";
import { RenderedWidget } from "./widgets";

const indexChanged = StateEffect.define<null>();

function build(state: EditorState): DecorationSet {
  const out: Range<Decoration>[] = [];
  const path = state.facet(notePath);
  const version = useIndex.getState().version;
  const skip = frontmatterEnd(state);
  if (skip && !touches(state, 0, skip)) out.push(Decoration.replace({ block: true }).range(0, skip));

  let covered = skip;
  /** Shows a block rendered; with `keep`, the preview stays below the source while editing. */
  const block = (from: number, to: number, keep = false) => {
    if (from <= covered && covered > 0) return;
    const widget = new RenderedWidget(state.sliceDoc(from, to), path, true, version);
    if (!touches(state, from, to)) out.push(Decoration.replace({ widget, block: true }).range(from, to));
    else if (keep) out.push(Decoration.widget({ widget, block: true, side: 1 }).range(to));
    else return;
    covered = to;
  };

  const found: { from: number; to: number; keep: boolean }[] = [];
  syntaxTree(state).iterate({
    enter: (node) => {
      const isCallout = node.name === "Blockquote" && /^>\s*\[![\w-]+\]/.test(state.doc.lineAt(node.from).text);
      if (node.name !== "Table" && node.name !== "HTMLBlock" && !isCallout) return undefined;
      // Only blocks that start at the beginning of a line can be replaced whole.
      const line = state.doc.lineAt(node.from);
      if (line.from === node.from) found.push({ from: node.from, to: state.doc.lineAt(node.to).to, keep: false });
      return false;
    },
  });

  // `$$` blocks and lines holding a single embed.
  for (let n = 1; n <= state.doc.lines; n++) {
    const line = state.doc.line(n);
    if (line.from < skip) continue;
    const trimmed = line.text.trim();
    if (trimmed.startsWith("$$") && !inCode(state, line.from)) {
      let end = n;
      if (!(trimmed.length > 3 && trimmed.endsWith("$$"))) {
        do end++;
        while (end <= state.doc.lines && !state.doc.line(end).text.trim().endsWith("$$"));
      }
      if (end <= state.doc.lines) {
        found.push({ from: line.from, to: state.doc.line(end).to, keep: true });
        n = end;
      }
    } else if (isLoneEmbed(line.text) && !inCode(state, line.from)) {
      found.push({ from: line.from, to: line.to, keep: true });
    }
  }

  found.sort((a, b) => a.from - b.from);
  for (const { from, to, keep } of found) block(from, to, keep);
  return Decoration.set(out, true);
}

const blockField = StateField.define<DecorationSet>({
  create: build,
  update(value, tr) {
    const changed =
      tr.docChanged ||
      tr.selection ||
      tr.startState.field(focusField) !== tr.state.field(focusField) ||
      tr.effects.some((e) => e.is(indexChanged)) ||
      syntaxTree(tr.startState) !== syntaxTree(tr.state);
    return changed ? build(tr.state) : value;
  },
  provide: (field) => EditorView.decorations.from(field),
});

/** Refreshes rendered blocks and link styles when the vault index changes. */
const followIndex = ViewPlugin.define((view) => {
  const stop = useIndex.subscribe((state, previous) => {
    if (state.version !== previous.version) view.dispatch({ effects: indexChanged.of(null) });
  });
  return { destroy: stop };
});

export const blockPreview = [blockField, followIndex];
