/** Suggestions for `[[links]]`, `[[Note#headings]]` and `#tags`. */
import type { Completion, CompletionContext, CompletionResult } from "@codemirror/autocomplete";
import type { EditorView } from "@codemirror/view";
import { displayName, extname, isMarkdown } from "../shared/path";
import { allNotes, noteMeta, resolver, tagMap } from "../vault/metadata";
import { useVault } from "../vault/vaultStore";
import { notePath } from "./livePreview/state";

/** Inserts the text and closes the link, reusing `]]` if it is already there. */
const closeLink = (insert: string) => (view: EditorView, _: Completion, from: number, to: number) => {
  const after = view.state.sliceDoc(to, to + 2);
  const end = after === "]]" ? to + 2 : to;
  view.dispatch({ changes: { from, to: end, insert: `${insert}]]` }, selection: { anchor: from + insert.length + 2 } });
};

function noteOptions(): Completion[] {
  const links = resolver();
  const files = [...useVault.getState().files.values()].filter((e) => !e.isDir);
  const options: Completion[] = files.map((entry) => ({
    label: displayName(entry.path),
    detail: entry.path,
    type: isMarkdown(entry.path) ? "text" : extname(entry.path),
    boost: isMarkdown(entry.path) ? 1 : 0,
    apply: closeLink(links.linkText(entry.path)),
  }));
  for (const [path, meta] of allNotes()) {
    for (const alias of meta.aliases) {
      options.push({ label: alias, detail: `alias of ${path}`, apply: closeLink(`${links.linkText(path)}|${alias}`) });
    }
  }
  return options;
}

export function completeNotes(context: CompletionContext): CompletionResult | null {
  const heading = context.matchBefore(/\[\[[^\[\]\n|#]*#[^\[\]\n|]*/);
  if (heading) {
    const [target = "", query = ""] = heading.text.slice(2).split("#");
    const path = resolver().resolve(target, context.state.facet(notePath));
    const headings = path ? (noteMeta(path)?.headings ?? []) : [];
    return {
      from: heading.to - query.length,
      options: headings.map((h) => ({ label: h.text, detail: `H${h.level}`, apply: closeLink(h.text) })),
    };
  }
  const link = context.matchBefore(/\[\[[^\[\]\n|#]*/);
  if (link) return { from: link.from + 2, options: noteOptions() };

  const tag = context.matchBefore(/(?:^|\s)#[\p{L}\p{N}_\-/]+/u);
  if (tag) {
    return {
      from: tag.from + tag.text.indexOf("#") + 1,
      options: [...tagMap()].map(([label, paths]) => ({ label, detail: String(paths.length), type: "keyword" })),
    };
  }
  return null;
}
