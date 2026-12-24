/** markdown-it extensions for the Obsidian-flavoured syntax. */
import katex from "katex";
import type { MarkdownIt, StateCore, Token } from "markdown-it";
import { isExternalUrl, WIKILINK_SOURCE } from "./links";
import { isTag, TAG_PATTERN } from "./tags";

export type RenderEnv = {
  path: string;
  resolve: (target: string, from: string) => string | null;
};

type LinkMeta = { target: string; subpath: string; alias: string };

export const renderMath = (tex: string, display: boolean) =>
  katex.renderToString(tex, { displayMode: display, throwOnError: false, output: "htmlAndMathml" });

const escape = (md: MarkdownIt, text: string) => md.utils.escapeHtml(text);

function wikilinks(md: MarkdownIt) {
  const pattern = new RegExp(WIKILINK_SOURCE, "y");
  md.inline.ruler.before("link", "wikilink", (state, silent) => {
    pattern.lastIndex = state.pos;
    const match = pattern.exec(state.src);
    if (!match) return false;
    if (!silent) {
      const token = state.push(match[1] ? "embed" : "wikilink", "", 0);
      token.meta = { target: match[2]!.replace(/\\$/, "").trim(), subpath: match[3]!, alias: match[4]?.trim() ?? "" };
    }
    state.pos += match[0].length;
    return true;
  });

  md.renderer.rules.wikilink = (tokens, i, _options, env) => {
    const { path, resolve } = env as RenderEnv;
    const { target, subpath, alias } = tokens[i]!.meta as LinkMeta;
    const label = alias || `${target}${subpath.replace(/#/g, target ? " > " : "")}`;
    const missing = resolve(target, path) ? "" : " unresolved";
    return `<a class="internal-link${missing}" data-target="${escape(md, target)}" data-subpath="${escape(md, subpath)}">${escape(md, label)}</a>`;
  };

  md.renderer.rules.embed = (tokens, i) => {
    const { target, subpath, alias } = tokens[i]!.meta as LinkMeta;
    return `<span class="embed" data-target="${escape(md, target)}" data-subpath="${escape(md, subpath)}" data-alias="${escape(md, alias)}"></span>`;
  };
}

/** `$inline$` and `$$block$$`, using Pandoc's rules so prices are not mistaken for math. */
function math(md: MarkdownIt) {
  md.inline.ruler.after("escape", "math", (state, silent) => {
    const source = state.src.slice(state.pos);
    const match = /^\$\$([\s\S]+?)\$\$/.exec(source) ?? /^\$(?![\s$])((?:\\.|[^$\\\n])+?)(?<![\s\\])\$(?!\d)/.exec(source);
    if (!match) return false;
    if (!silent) {
      const token = state.push("math", "", 0);
      token.content = match[1]!;
      token.meta = { display: match[0].startsWith("$$") };
    }
    state.pos += match[0].length;
    return true;
  });

  md.block.ruler.before(
    "fence",
    "math_block",
    (state, start, end, silent) => {
      const lineText = (line: number) => state.src.slice(state.bMarks[line]! + state.tShift[line]!, state.eMarks[line]);
      const first = lineText(start).trimEnd();
      if (!first.startsWith("$$")) return false;
      const body: string[] = [];
      let line = start;
      let text = first.slice(2);
      while (!text.endsWith("$$")) {
        body.push(text);
        if (++line >= end) return false;
        text = lineText(line).trimEnd();
      }
      body.push(text.slice(0, -2));
      if (silent) return true;
      const token = state.push("math_block", "div", 0);
      token.content = body.join("\n").trim();
      token.map = [start, line + 1];
      state.line = line + 1;
      return true;
    },
    { alt: ["paragraph", "blockquote", "list"] },
  );

  md.renderer.rules.math = (tokens, i) => renderMath(tokens[i]!.content, Boolean(tokens[i]!.meta?.display));
  md.renderer.rules.math_block = (tokens, i) => `<div class="math-block">${renderMath(tokens[i]!.content, true)}</div>`;
}

/** Splits text tokens so that `pattern` matches become their own tokens. */
function replaceInText(state: StateCore, pattern: RegExp, make: (match: RegExpExecArray) => Token | null) {
  for (const block of state.tokens) {
    if (block.type !== "inline" || !block.children) continue;
    let linkDepth = 0;
    block.children = block.children.flatMap((child) => {
      if (child.type === "link_open") linkDepth++;
      if (child.type === "link_close") linkDepth--;
      if (child.type !== "text" || linkDepth > 0) return [child];
      const parts: Token[] = [];
      let last = 0;
      const text = (content: string) => {
        const token = new state.Token("text", "", 0);
        token.content = content;
        return token;
      };
      for (const match of child.content.matchAll(pattern)) {
        const token = make(match);
        if (!token) continue;
        if (match.index > last) parts.push(text(child.content.slice(last, match.index)));
        parts.push(token);
        last = match.index + match[0].length;
      }
      if (!parts.length) return [child];
      if (last < child.content.length) parts.push(text(child.content.slice(last)));
      return parts;
    });
  }
}

function tagsAndHighlights(md: MarkdownIt) {
  md.core.ruler.push("tags", (state) => {
    replaceInText(state, TAG_PATTERN, (match) => {
      if (!isTag(match[1]!)) return null;
      const token = new state.Token("tag", "", 0);
      token.content = match[1]!;
      return token;
    });
    replaceInText(state, /==([^=\n]+)==/g, (match) => {
      const token = new state.Token("highlight", "", 0);
      token.content = match[1]!;
      return token;
    });
  });
  md.renderer.rules.tag = (tokens, i) =>
    `<a class="tag" data-tag="${escape(md, tokens[i]!.content)}">#${escape(md, tokens[i]!.content)}</a>`;
  md.renderer.rules.highlight = (tokens, i) => `<mark>${escape(md, tokens[i]!.content)}</mark>`;
}

function taskLists(md: MarkdownIt) {
  md.core.ruler.after("inline", "tasks", (state) => {
    state.tokens.forEach((token, i) => {
      const item = state.tokens[i - 2];
      const first = token.children?.[0];
      if (token.type !== "inline" || item?.type !== "list_item_open" || first?.type !== "text") return;
      const match = /^\[(.)\](\s+|$)/.exec(first.content);
      if (!match) return;
      first.content = first.content.slice(match[0].length);
      const done = match[1] !== " ";
      item.attrJoin("class", done ? "task done" : "task");
      const box = new state.Token("html_inline", "", 0);
      box.content = `<input type="checkbox" class="task-box" data-line="${item.map?.[0] ?? -1}"${done ? " checked" : ""}> `;
      token.children!.unshift(box);
    });
  });
}

/** `> [!note]- Title` blockquotes. */
function callouts(md: MarkdownIt) {
  md.core.ruler.after("block", "callouts", (state) => {
    const { tokens } = state;
    for (let i = 0; i < tokens.length; i++) {
      const open = tokens[i]!;
      const inline = tokens[i + 2];
      if (open.type !== "blockquote_open" || inline?.type !== "inline") continue;
      const match = /^\[!([\w-]+)\]([+-]?)[ \t]*(.*)(?:\n|$)/.exec(inline.content);
      if (!match) continue;
      const [header, type, fold, title] = match;
      inline.content = inline.content.slice(header.length);
      open.attrJoin("class", `callout callout-${type!.toLowerCase()}`);
      if (fold === "-") open.attrJoin("class", "folded");

      const heading = new state.Token("html_block", "", 0);
      const label = title || type![0]!.toUpperCase() + type!.slice(1);
      heading.content = `<div class="callout-title"${fold ? ' data-foldable="true"' : ""}>${md.renderInline(label, state.env)}</div>`;
      tokens.splice(i + 1, 0, heading);
    }
  });
}

/** Marks blocks with their source line, for scrolling to headings and search hits. */
function sourceLines(md: MarkdownIt) {
  md.core.ruler.push("source_lines", (state) => {
    for (const token of state.tokens) {
      if (token.map && token.nesting !== -1 && token.type !== "inline") token.attrSet("data-line", String(token.map[0]));
    }
  });
}

function localImages(md: MarkdownIt) {
  const fallback = md.renderer.rules.image!;
  md.renderer.rules.image = (tokens, i, options, env, self) => {
    const source = String(tokens[i]!.attrGet("src") ?? "");
    if (isExternalUrl(source)) return fallback(tokens, i, options, env, self);
    let target = source;
    try {
      target = decodeURIComponent(source);
    } catch {
      // Keep the literal path.
    }
    return `<span class="embed" data-target="${escape(md, target)}" data-subpath="" data-alias="${escape(md, tokens[i]!.content)}"></span>`;
  };
}

export const obsidianSyntax = [wikilinks, math, callouts, taskLists, tagsAndHighlights, localImages, sourceLines];
