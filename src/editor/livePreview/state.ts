/** State shared by the live preview decorations. */
import { syntaxTree } from "@codemirror/language";
import { Facet, StateEffect, StateField, type EditorState } from "@codemirror/state";
import { EditorView } from "@codemirror/view";

/** Vault path of the note in this editor. */
export const notePath = Facet.define<string, string>({ combine: (values) => values[0] ?? "" });

const setFocus = StateEffect.define<boolean>();

export const focusField = StateField.define<boolean>({
  create: () => false,
  update: (value, tr) => tr.effects.reduce((v, e) => (e.is(setFocus) ? e.value : v), value),
  provide: () => EditorView.focusChangeEffect.of((_, focusing) => setFocus.of(focusing)),
});

/** Whether the cursor or selection touches a range, so its source should show. */
export function touches(state: EditorState, from: number, to: number): boolean {
  if (!state.field(focusField, false)) return false;
  return state.selection.ranges.some((r) => r.from <= to && r.to >= from);
}

export const lineTouched = (state: EditorState, pos: number) => {
  const line = state.doc.lineAt(pos);
  return touches(state, line.from, line.to);
};

const CODE = new Set(["FencedCode", "CodeBlock", "InlineCode", "CommentBlock", "HTMLBlock"]);

export function inCode(state: EditorState, pos: number): boolean {
  for (let node: { name: string; parent: unknown } | null = syntaxTree(state).resolveInner(pos, 1); node; node = node.parent as typeof node) {
    if (CODE.has(node.name)) return true;
  }
  return false;
}

/** Offset just past the closing `---`, or 0 when there is no frontmatter. */
export function frontmatterEnd(state: EditorState): number {
  if (state.doc.line(1).text !== "---") return 0;
  for (let n = 2; n <= state.doc.lines; n++) {
    const line = state.doc.line(n);
    if (/^(---|\.\.\.)\s*$/.test(line.text)) return line.to;
  }
  return 0;
}
