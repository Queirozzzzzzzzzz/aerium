/** Markdown to sanitised DOM, including embeds. Used by reading view and live preview. */
import DOMPurify from "dompurify";
import hljs from "highlight.js/lib/common";
import MarkdownIt from "markdown-it";
import { assetUrl, ipc } from "../shared/ipc";
import { basename, displayName, fileKind } from "../shared/path";
import { resolver } from "../vault/metadata";
import { useVault } from "../vault/vaultStore";
import { maskCode } from "./code";
import { readFrontmatter } from "./frontmatter";
import { extractSection } from "./headings";
import { obsidianSyntax, type RenderEnv } from "./plugins";
import "katex/dist/katex.min.css";
import "./markdown.css";

const MAX_EMBED_DEPTH = 3;

const markdown = new MarkdownIt({
  html: true,
  linkify: true,
  breaks: true,
  highlight: (code, language) =>
    language && hljs.getLanguage(language) ? hljs.highlight(code, { language }).value : "",
});
for (const plugin of obsidianSyntax) markdown.use(plugin);
markdown.linkify.set({ fuzzyLink: false });

/** Removes `%%comments%%` and frontmatter while keeping line numbers. */
export function prepareSource(source: string): string {
  const { bodyStart } = readFrontmatter(source);
  const blank = (text: string) => text.replace(/[^\n]/g, "");
  const body = blank(source.slice(0, bodyStart)) + source.slice(bodyStart);
  return body.replace(/(```[\s\S]*?```|`[^`\n]*`)|%%[\s\S]*?%%/g, (match, code) => code ?? blank(match));
}

function toHtml(source: string, path: string): string {
  const env: RenderEnv = { path, resolve: (target, from) => resolver().resolve(target, from) };
  // DOMPurify's defaults already drop scripts, handlers and `javascript:` URLs.
  return DOMPurify.sanitize(markdown.render(prepareSource(source), env), {
    FORBID_TAGS: ["form", "style", "meta", "link", "base", "iframe"],
  });
}

export function renderMarkdown(element: HTMLElement, source: string, path: string, depth = 0): void {
  element.innerHTML = toHtml(source, path);
  for (const embed of element.querySelectorAll<HTMLElement>(".embed")) fillEmbed(embed, path, depth);
}

/** `300` or `300x200` in the alias sets the size of media. */
function applySize(element: HTMLElement, alias: string) {
  const size = /^(\d+)(?:x(\d+))?$/.exec(alias);
  if (!size) return;
  element.style.width = `${size[1]}px`;
  if (size[2]) element.style.height = `${size[2]}px`;
}

function mediaElement(path: string, alias: string): HTMLElement | null {
  const tags = { image: "img", pdf: "iframe", audio: "audio", video: "video" } as const;
  const kind = fileKind(path);
  if (!(kind in tags)) return null;
  const element = document.createElement(tags[kind as keyof typeof tags]);
  element.setAttribute("src", assetUrl(path, useVault.getState().files.get(path)?.mtime));
  if (element instanceof HTMLImageElement) element.alt = alias || basename(path);
  if (element instanceof HTMLMediaElement) element.controls = true;
  if (kind === "pdf") element.className = "embed-pdf";
  applySize(element, alias);
  return element;
}

function fillEmbed(embed: HTMLElement, from: string, depth: number) {
  const { target = "", subpath = "", alias = "" } = embed.dataset;
  const path = resolver().resolve(target, from);
  const link = document.createElement("a");
  link.className = `internal-link${path ? "" : " unresolved"}`;
  link.dataset.target = target;
  link.dataset.subpath = subpath;
  if (!path) {
    link.textContent = `${target}${subpath} (not found)`;
    embed.append(link);
    return;
  }

  const media = mediaElement(path, alias);
  if (media) {
    embed.append(media);
    return;
  }

  link.textContent = `${displayName(path)}${subpath.replace(/#/g, " > ")}`;
  embed.classList.add("embed-note");
  embed.append(link);
  if (fileKind(path) !== "markdown" || depth >= MAX_EMBED_DEPTH) return;

  const content = document.createElement("div");
  content.className = "embed-content";
  embed.append(content);
  ipc.read(path).then(
    (text) => {
      const normalized = text.replace(/\r\n/g, "\n");
      const section = subpath ? extractSection(normalized, maskCode(normalized), subpath) : normalized;
      renderMarkdown(content, section ?? `*Section ${subpath} not found*`, path, depth + 1);
    },
    () => (content.textContent = "Could not read this note."),
  );
}
