/** Click behaviour shared by every place that shows rendered Markdown. */
import { searchFor } from "../search/searchStore";
import { targetFor } from "../workspace/store";
import { openExternal, openLink } from "./openLink";

/** Handles links, tags and foldable callouts. Returns true if the click was used. */
export function handleMarkdownClick(event: MouseEvent, path: string): boolean {
  const element = event.target as HTMLElement;
  const internal = element.closest<HTMLElement>(".internal-link");
  const tag = element.closest<HTMLElement>(".tag");
  const anchor = element.closest("a");
  const fold = element.closest<HTMLElement>(".callout-title[data-foldable]");

  if (internal) {
    openLink(internal.dataset.target ?? "", internal.dataset.subpath ?? "", path, targetFor(event));
  } else if (tag) {
    searchFor(`tag:#${tag.dataset.tag}`);
  } else if (anchor) {
    const href = anchor.getAttribute("href") ?? "";
    if (/^(https?|mailto):/i.test(href)) openExternal(href);
    else if (href && !href.startsWith("#")) openLink(decodeURI(href.split("#")[0]!), "", path, targetFor(event));
  } else if (fold) {
    fold.parentElement?.classList.toggle("folded");
  } else {
    return false;
  }
  event.preventDefault();
  return true;
}

/** Flips the task checkbox on a source line. */
export function toggleTask(content: string, line: number): string {
  const lines = content.split("\n");
  const text = lines[line];
  if (text === undefined) return content;
  lines[line] = text.replace(/\[(.)\]/, (_, state) => (state === " " ? "[x]" : "[ ]"));
  return lines.join("\n");
}
