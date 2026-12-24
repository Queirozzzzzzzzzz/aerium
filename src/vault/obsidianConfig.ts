/** Reads (never writes) an existing `.obsidian` folder to choose sensible defaults. */
import { ipc } from "../shared/ipc";
import type { VaultSettings } from "./vaultData";

type Json = Record<string, unknown>;

async function readJson(file: string): Promise<Json> {
  try {
    return JSON.parse(await ipc.read(`.obsidian/${file}`)) as Json;
  } catch {
    return {};
  }
}

const text = (value: unknown) => (typeof value === "string" ? value : undefined);
const trimSlashes = (value: string | undefined) => value?.replace(/^\/+|\/+$/g, "");

export function settingsFromObsidian(app: Json, daily: Json, templates: Json): Partial<VaultSettings> {
  const settings: Partial<VaultSettings> = {
    attachmentFolder: text(app.attachmentFolderPath),
    newNoteFolder: app.newFileLocation === "folder" ? trimSlashes(text(app.newFileFolderPath)) : undefined,
    newNoteBesideCurrent: app.newFileLocation === "current" ? true : undefined,
    updateLinksOnRename: app.alwaysUpdateLinks === false ? false : undefined,
    dailyFolder: trimSlashes(text(daily.folder)),
    dailyFormat: text(daily.format) || undefined,
    dailyTemplate: trimSlashes(text(daily.template)),
    templatesFolder: trimSlashes(text(templates.folder)),
  };
  return Object.fromEntries(Object.entries(settings).filter(([, v]) => v !== undefined));
}

export async function importObsidianSettings(): Promise<Partial<VaultSettings>> {
  const [app, daily, templates] = await Promise.all(
    ["app.json", "daily-notes.json", "templates.json"].map(readJson),
  );
  return settingsFromObsidian(app!, daily!, templates!);
}
