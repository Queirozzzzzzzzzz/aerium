/** Saving pasted or dropped files into the vault and linking to them. */
import type { EditorView } from "@codemirror/view";
import dayjs from "dayjs";
import { ipc } from "../shared/ipc";
import { dirname, extname, fileKind, join, stem } from "../shared/path";
import { attempt } from "../shared/ui/overlayStore";
import { uniquePath } from "../vault/fileActions";
import { indexSettled, resolver } from "../vault/metadata";
import { refreshVault, useVault } from "../vault/vaultStore";
import { insertText } from "./formatting";

export function attachmentFolder(setting: string, note: string): string {
  if (setting === "./" || setting === ".") return dirname(note);
  if (setting.startsWith("./")) return join(dirname(note), setting.slice(2));
  return join(setting);
}

function fileName(file: File): string {
  const extension = extname(file.name) || file.type.split("/")[1]?.split("+")[0] || "bin";
  const clipboard = /^image\.\w+$/.test(file.name) || !file.name;
  const base = clipboard ? `Pasted image ${dayjs().format("YYYYMMDDHHmmss")}` : stem(file.name);
  return `${base.replace(/[\\/:*?"<>|#^[\]]+/g, " ").replace(/^\.+|[. ]+$/g, "").trim() || "attachment"}.${extension}`;
}

/** Link text for a vault file, as an embed when it can be shown inline. */
export function embedText(path: string): string {
  const prefix = ["image", "pdf", "audio", "video"].includes(fileKind(path)) ? "!" : "";
  return `${prefix}[[${resolver().linkText(path)}]]`;
}

export function insertFiles(view: EditorView, note: string, files: File[], at?: number) {
  void attempt(async () => {
    const folder = attachmentFolder(useVault.getState().data.attachmentFolder, note);
    const paths: string[] = [];
    for (const file of files) {
      const path = uniquePath(folder, fileName(file));
      await ipc.createBinary(path, new Uint8Array(await file.arrayBuffer()));
      await refreshVault();
      paths.push(path);
    }
    await indexSettled();
    insertText(view, paths.map(embedText).join("\n"), at);
  });
}
