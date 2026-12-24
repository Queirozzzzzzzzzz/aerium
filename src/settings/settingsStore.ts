/** Application-wide preferences, shared by every vault. */
import { create } from "zustand";
import type { VaultInfo } from "../shared/ipc";
import { jsonSaver, loadJson } from "../shared/persisted";

export type ThemeChoice = "light" | "dark" | "system";
export type EditorMode = "live" | "source" | "reading";

export interface Settings {
  theme: ThemeChoice;
  /** The Windows 7 Aero skin, layered over either theme. */
  aero: boolean;
  accentHue: number;
  fontSize: number;
  readableWidth: boolean;
  defaultMode: EditorMode;
  spellcheck: boolean;
  lineNumbers: boolean;
  confirmDelete: boolean;
  /** Command id to key chord; an empty string disables the default. */
  hotkeys: Record<string, string>;
  recentVaults: VaultInfo[];
  reopenLastVault: boolean;
  leftOpen: boolean;
  rightOpen: boolean;
  leftWidth: number;
  rightWidth: number;
  leftPane: string;
  rightPane: string;
  graph: { tags: boolean; attachments: boolean; unresolved: boolean; orphans: boolean };
}

export const DEFAULT_SETTINGS: Settings = {
  theme: "system",
  aero: true,
  accentHue: 200,
  fontSize: 16,
  readableWidth: true,
  defaultMode: "live",
  spellcheck: true,
  lineNumbers: false,
  confirmDelete: true,
  hotkeys: {},
  recentVaults: [],
  reopenLastVault: true,
  leftOpen: true,
  rightOpen: true,
  leftWidth: 270,
  rightWidth: 280,
  leftPane: "files",
  rightPane: "backlinks",
  graph: { tags: false, attachments: false, unresolved: true, orphans: true },
};

export const useSettings = create<Settings>(() => DEFAULT_SETTINGS);

const save = jsonSaver(
  () => "settings",
  () => useSettings.getState(),
);

export function updateSettings(patch: Partial<Settings>) {
  useSettings.setState(patch);
  save();
}

export const flushSettings = () => save.flush();

export async function loadSettings() {
  useSettings.setState(await loadJson("settings", DEFAULT_SETTINGS));
}
