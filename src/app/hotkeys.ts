import { useSettings } from "../settings/settingsStore";
import { attempt, useOverlays } from "../shared/ui/overlayStore";
import { COMMANDS, type Command } from "./commands";
import { useUi } from "./uiStore";

const MODIFIERS = new Set(["Control", "Shift", "Alt", "Meta", "AltGraph"]);

/** `Mod+Shift+F` style name of a key press, or `null` for plain typing. */
export function chordOf(event: KeyboardEvent): string | null {
  // AltGr types characters on many layouts and reports Ctrl+Alt.
  if (MODIFIERS.has(event.key) || event.getModifierState?.("AltGraph")) return null;
  const mod = event.ctrlKey || event.metaKey;
  if (!mod && !event.altKey && !/^F\d{1,2}$/.test(event.key)) return null;
  const key = event.key === " " ? "Space" : event.key.length === 1 ? event.key.toUpperCase() : event.key;
  return [mod && "Mod", event.altKey && "Alt", event.shiftKey && "Shift", key].filter(Boolean).join("+");
}

export const hotkeyOf = (command: Command): string =>
  useSettings.getState().hotkeys[command.id] ?? command.hotkey ?? "";

export function displayHotkey(chord: string): string {
  const mac = navigator.userAgent.includes("Mac");
  return chord.replace("Mod", mac ? "⌘" : "Ctrl").replace("Arrow", "");
}

export const runCommand = (command: Command) => void attempt(async () => command.run());

/** Browser shortcuts that make no sense inside the app. */
const BLOCKED = new Set(["Mod+R", "Mod+Shift+R", "F5", "Mod+P", "Mod+J", "Mod+G", "Mod+U", "F7"]);

function onKeyDown(event: KeyboardEvent) {
  const chord = chordOf(event);
  if (!chord || (event.target as HTMLElement).closest(".hotkey-recorder")) return;
  const busy = useUi.getState().modal !== null || useOverlays.getState().dialog !== null;
  const command = busy ? undefined : COMMANDS.find((c) => hotkeyOf(c) === chord && (c.when?.() ?? true));
  if (command) {
    event.preventDefault();
    event.stopPropagation();
    runCommand(command);
  } else if (BLOCKED.has(chord)) event.preventDefault();
}

export function installHotkeys() {
  window.addEventListener("keydown", onKeyDown, true);
  // The webview's own context menu (reload, print…) is only useful in text fields.
  window.addEventListener("contextmenu", (event) => {
    const target = event.target as HTMLElement;
    if (!target.closest("input, textarea, .cm-content, .markdown-body")) event.preventDefault();
  });
}
