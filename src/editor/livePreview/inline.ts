/** Hides markup within lines, except around the cursor. Only the viewport is processed. */
import { syntaxTree } from "@codemirror/language";
import type { EditorState, Range } from "@codemirror/state";
import { Decoration, ViewPlugin, type DecorationSet, type EditorView, type ViewUpdate } from "@codemirror/view";
import type { SyntaxNodeRef } from "@lezer/common";
import { findLinks } from "../../markdown/links";
import { isTag, TAG_PATTERN } from "../../markdown/tags";
import { resolver, useIndex } from "../../vault/metadata";
import { frontmatterEnd, inCode, lineTouched, notePath, touches } from "./state";
import { bulletWidget, CheckboxWidget, MathWidget, RenderedWidget, ruleWidget } from "./widgets";

const hide = Decoration.replace({});
const mark = (className: string, attributes?: Record<string, string>) => Decoration.mark({ class: className, attributes });
const lineClass = (className: string) => Decoration.line({ class: className });

type Span = [from: number, to: number];
type Out = Range<Decoration>[];

/** A line that holds nothing but one embed or image is rendered as a block instead. */
export const isLoneEmbed = (text: string) => /^\s*!(\[\[[^\]\n]+\]\]|\[[^\]\n]*\]\([^)\n]+\))\s*$/.test(text);

/** Syntax the Markdown grammar does not know: wikilinks, embeds, math, tags, highlights, comments. */
function decorateLine(state: EditorState, from: number, text: string, out: Out, taken: Span[]) {
  const path = state.facet(notePath);
  const masked = text.replace(/(`+)[^`]*?\1/g, (m) => " ".repeat(m.length));

  for (const link of findLinks(masked)) {
    if (!link.wiki && !link.embed) continue;
    const start = from + link.from;
    const end = from + link.to;
    taken.push([start, end]);
    const source = text.slice(link.from, link.to);
    const active = touches(state, start, end);
    if (link.embed) {
      if (!active && !isLoneEmbed(text)) {
        out.push(Decoration.replace({ widget: new RenderedWidget(source, path, false, useIndex.getState().version) }).range(start, end));
      }
      continue;
    }
    const missing = resolver().resolve(link.target, path) ? "" : " cm-unresolved";
    const attributes = { "data-target": link.target, "data-subpath": link.subpath };
    if (active) {
      out.push(mark(`cm-wikilink-source${missing}`, attributes).range(start, end));
      continue;
    }
    const pipe = source.indexOf("|");
    const textStart = start + (pipe >= 0 ? pipe + 1 : 2);
    out.push(hide.range(start, textStart), hide.range(end - 2, end));
    if (end - 2 > textStart) out.push(mark(`cm-wikilink${missing}`, attributes).range(textStart, end - 2));
  }

  const free = (a: number, b: number) => !taken.some(([x, y]) => a < y && b > x);
  const each = (pattern: RegExp, apply: (start: number, end: number, match: RegExpExecArray) => void) => {
    for (const match of masked.matchAll(pattern)) {
      const start = from + match.index;
      const end = start + match[0].length;
      if (free(start, end)) apply(start, end, match);
    }
  };

  each(/(?<![\\$])\$(?![\s$])((?:\\.|[^$\\])+?)(?<![\s\\])\$(?![\d$])/g, (start, end, match) => {
    taken.push([start, end]);
    if (touches(state, start, end)) out.push(mark("cm-math-source").range(start, end));
    else out.push(Decoration.replace({ widget: new MathWidget(text.slice(match.index + 1, match.index + match[0].length - 1)) }).range(start, end));
  });
  each(/%%.*?%%/g, (start, end) => {
    taken.push([start, end]);
    out.push(mark("cm-md-comment").range(start, end));
  });
  each(/==([^=\n]+)==/g, (start, end) => {
    out.push(mark("cm-highlight").range(start, end));
    if (!touches(state, start, end)) out.push(hide.range(start, start + 2), hide.range(end - 2, end));
  });
  each(TAG_PATTERN, (start, end, match) => {
    if (isTag(match[1]!)) out.push(mark("cm-tag", { "data-tag": match[1]! }).range(start, end));
  });
}

function eachLine(state: EditorState, from: number, to: number, apply: (lineFrom: number, text: string) => void) {
  for (let pos = from; pos <= to; ) {
    const line = state.doc.lineAt(pos);
    apply(line.from, line.text);
    pos = line.to + 1;
  }
}

function decorateNode(state: EditorState, node: SyntaxNodeRef, out: Out) {
  const { name, from, to } = node;
  const heading = /^(?:ATX|Setext)Heading(\d)$/.exec(name);
  if (heading) {
    out.push(lineClass(`cm-heading cm-h${heading[1]}`).range(state.doc.lineAt(from).from));
    return;
  }
  const hideUnlessTouched = (a: number, b: number, parent = node.node.parent!) => {
    if (b > a && !touches(state, parent.from, parent.to)) out.push(hide.range(a, b));
  };
  switch (name) {
    case "HeaderMark":
      if (node.node.parent!.name.startsWith("ATX") && !lineTouched(state, from)) {
        const after = state.sliceDoc(to, to + 1) === " " ? 1 : 0;
        out.push(hide.range(from, to + after));
      }
      break;
    case "Emphasis":
      out.push(mark("cm-em").range(from, to));
      break;
    case "StrongEmphasis":
      out.push(mark("cm-strong").range(from, to));
      break;
    case "Strikethrough":
      out.push(mark("cm-strike").range(from, to));
      break;
    case "InlineCode":
      out.push(mark("cm-inline-code").range(from, to));
      break;
    case "EmphasisMark":
    case "StrikethroughMark":
      hideUnlessTouched(from, to);
      break;
    case "CodeMark":
      if (node.node.parent!.name === "InlineCode") hideUnlessTouched(from, to);
      break;
    case "Link": {
      const marks = node.node.getChildren("LinkMark");
      const url = node.node.getChild("URL");
      if (marks.length < 3 || !url) break;
      const target = state.sliceDoc(url.from, url.to);
      if (!touches(state, from, to)) out.push(hide.range(marks[0]!.from, marks[0]!.to), hide.range(marks[1]!.from, to));
      if (marks[1]!.from > marks[0]!.to) out.push(mark("cm-link", { "data-url": target }).range(marks[0]!.to, marks[1]!.from));
      break;
    }
    case "URL":
      if (node.node.parent!.name !== "Link" && node.node.parent!.name !== "Image") {
        out.push(mark("cm-link", { "data-url": state.sliceDoc(from, to) }).range(from, to));
      }
      break;
    case "Blockquote":
      eachLine(state, from, to, (lineFrom) => out.push(lineClass("cm-quote").range(lineFrom)));
      break;
    case "QuoteMark":
      if (!lineTouched(state, from)) out.push(hide.range(from, to + (state.sliceDoc(to, to + 1) === " " ? 1 : 0)));
      break;
    case "ListMark": {
      const marker = node.node.parent!.getChild("Task")?.getChild("TaskMarker");
      if (marker) {
        const done = state.sliceDoc(marker.from + 1, marker.to - 1) !== " ";
        if (done) out.push(lineClass("cm-task-done").range(state.doc.lineAt(from).from));
        if (!touches(state, from, marker.to)) {
          out.push(Decoration.replace({ widget: new CheckboxWidget(done) }).range(from, marker.to));
        }
      } else if (/^[-*+]$/.test(state.sliceDoc(from, to)) && !touches(state, from, to)) {
        out.push(Decoration.replace({ widget: bulletWidget }).range(from, to));
      }
      break;
    }
    case "HorizontalRule":
      if (!lineTouched(state, from)) out.push(Decoration.replace({ widget: ruleWidget }).range(from, to));
      break;
    case "FencedCode":
    case "CodeBlock": {
      const first = state.doc.lineAt(from).from;
      const last = state.doc.lineAt(to).from;
      eachLine(state, from, to, (lineFrom) => {
        const edge = `${lineFrom === first ? " cm-codeblock-first" : ""}${lineFrom === last ? " cm-codeblock-last" : ""}`;
        out.push(lineClass(`cm-codeblock${edge}`).range(lineFrom));
      });
      break;
    }
  }
}

function build(view: EditorView): DecorationSet {
  const { state } = view;
  const out: Out = [];
  const skip = frontmatterEnd(state);
  const taken: Span[] = [];

  for (const { from, to } of view.visibleRanges) {
    eachLine(state, Math.max(from, skip ? skip + 1 : 0), to, (lineFrom, text) => {
      if (text && !inCode(state, lineFrom)) decorateLine(state, lineFrom, text, out, taken);
    });
    syntaxTree(state).iterate({
      from,
      to,
      enter: (node) => {
        if (skip && node.from < skip && node.name !== "Document") return node.to > skip;
        // Leave wikilinks and math alone, even if Markdown sees brackets or emphasis in them.
        if (taken.some(([a, b]) => node.from >= a && node.to <= b)) return false;
        decorateNode(state, node, out);
        return undefined;
      },
    });
  }
  return Decoration.set(out, true);
}

export const inlinePreview = ViewPlugin.fromClass(
  class {
    decorations: DecorationSet;
    constructor(view: EditorView) {
      this.decorations = build(view);
    }
    update(update: ViewUpdate) {
      const changed =
        update.docChanged || update.viewportChanged || update.selectionSet || update.focusChanged ||
        update.transactions.some((t) => t.effects.length > 0) || syntaxTree(update.startState) !== syntaxTree(update.state);
      if (changed) this.decorations = build(update.view);
    }
  },
  { decorations: (plugin) => plugin.decorations },
);
