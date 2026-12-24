/** Editing commands, used by the editor keymap and the command palette. */
import { EditorSelection } from "@codemirror/state";
import type { EditorView } from "@codemirror/view";

/** Wraps each selection in the markers, or removes them if already there. */
export function toggleWrap(view: EditorView, open: string, close = open): boolean {
  view.dispatch(
    view.state.changeByRange(({ from, to }) => {
      const before = view.state.sliceDoc(from - open.length, from);
      const after = view.state.sliceDoc(to, to + close.length);
      if (before === open && after === close) {
        return {
          changes: [
            { from: from - open.length, to: from },
            { from: to, to: to + close.length },
          ],
          range: EditorSelection.range(from - open.length, to - open.length),
        };
      }
      return {
        changes: [
          { from, insert: open },
          { from: to, insert: close },
        ],
        range: EditorSelection.range(from + open.length, to + open.length),
      };
    }),
  );
  return true;
}

export function toggleTaskList(view: EditorView): boolean {
  const line = view.state.doc.lineAt(view.state.selection.main.head);
  const task = /^(\s*[-*+] )\[(.)\] /.exec(line.text);
  if (task) {
    const at = line.from + task[1]!.length + 1;
    view.dispatch({ changes: { from: at, to: at + 1, insert: task[2] === " " ? "x" : " " } });
  } else {
    const list = /^\s*[-*+] /.exec(line.text);
    const indent = /^\s*/.exec(line.text)![0].length;
    view.dispatch({
      changes: list ? { from: line.from + list[0].length, insert: "[ ] " } : { from: line.from + indent, insert: "- [ ] " },
    });
  }
  return true;
}

export function insertText(view: EditorView, text: string, at?: number) {
  const { from, to } = at === undefined ? view.state.selection.main : { from: at, to: at };
  view.dispatch({ changes: { from, to, insert: text }, selection: { anchor: from + text.length }, scrollIntoView: true });
  view.focus();
}
