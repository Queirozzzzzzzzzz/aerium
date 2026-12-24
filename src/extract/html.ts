/** Text of an HTML document. Parsing this way runs no scripts and loads nothing. */

const BLOCKS = new Set(
  ("address article aside blockquote caption dd details div dl dt figcaption figure footer h1 h2 h3 h4 h5 h6 " +
    "header hr li main nav ol p pre section summary table tbody tfoot thead tr ul").split(" "),
);
const IGNORED = new Set(["head", "script", "style", "noscript", "template"]);

export function decodeText(bytes: Uint8Array): string {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("windows-1252").decode(bytes);
  }
}

function render(node: Node, preformatted: boolean): string {
  if (node.nodeType === Node.TEXT_NODE) {
    const text = node.textContent ?? "";
    return preformatted ? text : text.replace(/\s+/g, " ");
  }
  if (node.nodeType !== Node.ELEMENT_NODE) return "";
  const name = (node as Element).localName;
  if (IGNORED.has(name)) return "";
  if (name === "br") return "\n";
  let text = "";
  for (const child of node.childNodes) text += render(child, preformatted || name === "pre");
  if (name === "td" || name === "th") return `${text.trim()}\t`;
  return BLOCKS.has(name) ? `\n${text}\n` : text;
}

export function htmlText(source: string): string {
  const { body } = new DOMParser().parseFromString(source, "text/html");
  // Indentation in the source must not end up at the start of lines.
  return render(body, false).replace(/^ +/gm, (indent) => (body.querySelector("pre") ? indent : ""));
}
