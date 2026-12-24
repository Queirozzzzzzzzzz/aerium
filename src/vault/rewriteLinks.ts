/** Pure link rewriting, used after files are renamed or moved. */
import { maskCode } from "../markdown/code";
import { findLinks, type Link } from "../markdown/links";
import { isMarkdown, stripMd } from "../shared/path";
import type { LinkResolver } from "./metadata/resolver";

export interface Move {
  /** Resolvers for the file list before and after the rename. */
  before: LinkResolver;
  after: LinkResolver;
  /** New path of a moved file, or `null` if it stayed. */
  moved: (path: string) => string | null;
}

/** New target text for a link, or `null` if the old text still leads to the same file. */
function retarget(link: Link, oldSource: string, newSource: string, { before, after, moved }: Move): string | null {
  const oldTarget = before.resolve(link.target, oldSource);
  if (!link.target || !oldTarget) return null;
  const newTarget = moved(oldTarget) ?? oldTarget;
  if (after.resolve(link.target, newSource) === newTarget) return null;

  // Keep the author's style: full paths stay full, and `.md` stays if it was written.
  const keepExtension = !isMarkdown(newTarget) || /\.md$/i.test(link.target);
  const full = keepExtension ? newTarget : stripMd(newTarget);
  const short = isMarkdown(newTarget) && keepExtension ? `${after.linkText(newTarget)}.md` : after.linkText(newTarget);
  const text = link.target.includes("/") ? full : short;
  return link.wiki ? text : encodeURI(text).replace(/\(/g, "%28").replace(/\)/g, "%29");
}

function replaceTarget(source: string, link: Link, target: string): string {
  if (link.wiki) return source.replace(/(\[\[)[^\]|#\\]*/, (_, open: string) => open + target);
  return source.replace(/(\]\(<?)[^#)>]*/, (_, open: string) => open + target);
}

export function rewriteLinks(content: string, oldSource: string, newSource: string, move: Move): string {
  let result = content;
  // From the end, so earlier offsets stay valid.
  for (const link of findLinks(maskCode(content)).reverse()) {
    const target = retarget(link, oldSource, newSource, move);
    if (target === null) continue;
    const text = replaceTarget(content.slice(link.from, link.to), link, target);
    result = result.slice(0, link.from) + text + result.slice(link.to);
  }
  return result;
}
