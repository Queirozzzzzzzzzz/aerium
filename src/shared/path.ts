/** Helpers for the `/`-separated, vault-relative paths used everywhere in the app. */

export function basename(path: string): string {
  return path.slice(path.lastIndexOf("/") + 1);
}

export function dirname(path: string): string {
  const slash = path.lastIndexOf("/");
  return slash < 0 ? "" : path.slice(0, slash);
}

export function join(...parts: string[]): string {
  return parts.map((p) => p.replace(/^\/+|\/+$/g, "")).filter(Boolean).join("/");
}

/** Lower-case extension without the dot. */
export function extname(path: string): string {
  const name = basename(path);
  const dot = name.lastIndexOf(".");
  return dot <= 0 ? "" : name.slice(dot + 1).toLowerCase();
}

/** File name without its extension. */
export function stem(path: string): string {
  const name = basename(path);
  const dot = name.lastIndexOf(".");
  return dot <= 0 ? name : name.slice(0, dot);
}

export function stripMd(path: string): string {
  return path.replace(/\.md$/i, "");
}

export const isMarkdown = (path: string) => extname(path) === "md";

/** Name shown in tabs and lists: Markdown and canvas files hide their extension. */
export function displayName(path: string): string {
  return ["md", "canvas"].includes(extname(path)) ? stem(path) : basename(path);
}

export type FileKind = "markdown" | "canvas" | "image" | "audio" | "video" | "pdf" | "text" | "other";

const KINDS: Record<string, FileKind> = {
  md: "markdown",
  canvas: "canvas",
  pdf: "pdf",
  txt: "text",
  ...Object.fromEntries(["png", "jpg", "jpeg", "gif", "webp", "svg", "bmp", "avif"].map((e) => [e, "image"])),
  ...Object.fromEntries(["mp3", "wav", "ogg", "m4a", "flac"].map((e) => [e, "audio"])),
  ...Object.fromEntries(["mp4", "webm", "ogv", "mov"].map((e) => [e, "video"])),
};

export const fileKind = (path: string): FileKind => KINDS[extname(path)] ?? "other";

/** Characters that cannot appear in a file name on Windows. */
export const INVALID_NAME = /[\\/:*?"<>|]|[. ]$|^\.|^\s*$/;

/** `path` after `from` was renamed to `to`, or `null` if it is not affected. */
export function movedPath(path: string, from: string, to: string): string | null {
  if (path === from) return to;
  return path.startsWith(`${from}/`) ? to + path.slice(from.length) : null;
}

export const isInside = (path: string, folder: string) => path === folder || path.startsWith(`${folder}/`);
