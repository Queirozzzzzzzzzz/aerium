import { insertText } from "../editor/formatting";
import { activeEditor, editorDocuments } from "../editor/setup";
import { readFrontmatter, setProperty } from "../markdown/frontmatter";
import { ipc } from "../shared/ipc";
import { isInside, isMarkdown, stem } from "../shared/path";
import { toast } from "../shared/ui/overlayStore";
import { editDocument } from "../vault/documents";
import { useVault } from "../vault/vaultStore";
import { fillTemplate } from "./dates";

export function templateFiles(): string[] {
  const { files, data } = useVault.getState();
  const folder = data.templatesFolder;
  if (!folder) return [];
  return [...files.keys()].filter((p) => isMarkdown(p) && isInside(p, folder)).sort();
}

/** Template properties are added to the note's own, which win on conflicts. */
export function mergeProperties(note: string, template: string): string {
  const own = readFrontmatter(note).properties;
  return Object.entries(readFrontmatter(template).properties).reduce(
    (result, [key, value]) => (key in own ? result : setProperty(result, key, value)),
    note,
  );
}

/** Inserts a template at the cursor of the active editor. */
export async function insertTemplate(path: string) {
  const view = activeEditor;
  const doc = view && editorDocuments.get(view);
  if (!view || !doc) {
    toast("Open a note in edit mode to insert a template.", "error");
    return;
  }
  const template = fillTemplate((await ipc.read(path)).replace(/\r\n/g, "\n"), stem(doc.path));
  const cursor = view.state.selection.main.head;
  const before = view.state.doc.length;
  const merged = mergeProperties(view.state.doc.toString(), template);
  if (merged !== view.state.doc.toString()) editDocument(doc, merged, null);
  const at = Math.min(view.state.doc.length, cursor + (view.state.doc.length - before));
  insertText(view, template.slice(readFrontmatter(template).bodyStart), at);
}
