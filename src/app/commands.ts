/** Every action of the app, listed once for the command palette, hotkeys and ribbon. */
import { canExtract } from "../extract";
import { toggleBookmark } from "../features/bookmarks";
import { openDailyNote } from "../features/dailyNotes";
import { insertText, toggleTaskList, toggleWrap } from "../editor/formatting";
import { addProperty } from "../editor/PropertiesPanel";
import { activeEditor } from "../editor/setup";
import { searchFor, useSearch } from "../search/searchStore";
import { updateSettings, useSettings } from "../settings/settingsStore";
import { dirname, extname, isMarkdown } from "../shared/path";
import { ipc } from "../shared/ipc";
import { attempt, confirmAction, promptText } from "../shared/ui/overlayStore";
import { updateFile, useDocuments } from "../vault/documents";
import { createCanvas, createFolder, createNote, deletePath, duplicateFile, extractToText, renamePath, validateName } from "../vault/fileActions";
import { useVault } from "../vault/vaultStore";
import * as layout from "../workspace/layout";
import { activeFile, change, openFile, openViewType, useWorkspace } from "../workspace/store";
import { newNoteFolder } from "../markdown/openLink";
import { showModal } from "./uiStore";

export interface Command {
  id: string;
  name: string;
  hotkey?: string;
  /** Hidden from the palette and ignored when this returns false. */
  when?: () => boolean;
  run: () => unknown;
}

const hasFile = () => activeFile() !== null;
const hasNote = () => isMarkdown(activeFile() ?? "");
const hasEditor = () => Boolean(activeEditor?.dom.isConnected && activeEditor.dom.offsetParent);
const editing = (id: string, name: string, run: () => unknown, hotkey?: string): Command => ({
  id,
  name,
  hotkey,
  when: hasEditor,
  run,
});

const currentTab = () => layout.activeTab(useWorkspace.getState());
const onTab = (action: (tabId: string) => void) => () => {
  const tab = currentTab();
  if (tab) action(tab.id);
};

function cycleTab(step: number) {
  const group = layout.activeGroup(useWorkspace.getState());
  if (!group.tabs.length) return;
  const index = group.tabs.findIndex((t) => t.id === group.activeTab);
  const next = group.tabs[(index + step + group.tabs.length) % group.tabs.length]!;
  change((l) => layout.activateTab(l, group.id, next.id));
}

function toggleMode(mode: "reading" | "source") {
  const tab = currentTab();
  if (!tab) return;
  const current = tab.view.mode ?? useSettings.getState().defaultMode;
  change((l) => layout.updateView(l, tab.id, { mode: current === mode ? "live" : mode }));
}

export async function newNote() {
  openFile(await createNote(newNoteFolder(activeFile() ?? "")));
}

async function renameActive() {
  const path = activeFile()!;
  const name = path.slice(path.lastIndexOf("/") + 1);
  const next = await promptText("Rename file", name, validateName);
  if (next && next !== name) await renamePath(path, `${dirname(path)}/${next}`.replace(/^\//, ""));
}

async function deleteActive() {
  const path = activeFile()!;
  const ok = !useSettings.getState().confirmDelete ||
    (await confirmAction("Delete this file?", `“${path}” will be moved to the recycle bin.`, "Delete", true));
  if (ok) await deletePath(path);
}

async function addNoteProperty() {
  const path = activeFile()!;
  const current = useDocuments.getState()[path]?.content;
  const next = current === undefined ? null : await addProperty(current);
  if (next !== null) await updateFile(path, () => next);
}

export const COMMANDS: Command[] = [
  { id: "palette", name: "Open command palette", hotkey: "Mod+P", run: () => showModal("palette") },
  { id: "switcher", name: "Go to file", hotkey: "Mod+O", run: () => showModal("switcher") },
  { id: "search", name: "Search in all files", hotkey: "Mod+Shift+F", run: () => searchFor(useSearch.getState().query) },
  { id: "note-new", name: "Create new note", hotkey: "Mod+N", run: newNote },
  {
    id: "canvas-new",
    name: "Create new canvas",
    run: async () => openFile(await createCanvas(newNoteFolder(activeFile() ?? ""))),
  },
  { id: "folder-new", name: "Create new folder", run: () => createFolder("") },
  { id: "graph", name: "Open graph view", hotkey: "Mod+G", run: () => openViewType("graph", "tab") },
  {
    id: "graph-local",
    name: "Open local graph of current note",
    when: hasNote,
    run: () => openViewType("graph", "right", activeFile()!),
  },
  { id: "daily", name: "Open today's daily note", hotkey: "Mod+Shift+D", run: openDailyNote },
  { id: "template", name: "Insert template", hotkey: "Mod+Shift+T", when: hasEditor, run: () => showModal("templates") },
  { id: "file-rename", name: "Rename current file", when: hasFile, run: renameActive },
  { id: "file-delete", name: "Delete current file", when: hasFile, run: deleteActive },
  { id: "file-copy", name: "Make a copy of current file", when: hasFile, run: async () => openFile(await duplicateFile(activeFile()!)) },
  {
    id: "file-extract",
    name: "Extract text of current file to .txt",
    when: () => canExtract(extname(activeFile() ?? "")),
    run: () => attempt(() => extractToText(activeFile()!)),
  },
  { id: "file-reveal", name: "Show current file in file manager", when: hasFile, run: () => ipc.reveal(activeFile()!) },
  { id: "bookmark", name: "Bookmark current file (toggle)", when: hasFile, run: () => toggleBookmark({ type: "file", value: activeFile()! }) },
  { id: "tab-new", name: "New tab", hotkey: "Mod+T", run: () => openViewType("empty", "tab") },
  { id: "tab-close", name: "Close current tab", hotkey: "Mod+W", run: onTab((id) => change((l) => layout.closeTab(l, id))) },
  { id: "tab-pin", name: "Pin or unpin current tab", run: onTab((id) => change((l) => layout.togglePin(l, id))) },
  { id: "tab-next", name: "Next tab", hotkey: "Mod+Tab", run: () => cycleTab(1) },
  { id: "tab-previous", name: "Previous tab", hotkey: "Mod+Shift+Tab", run: () => cycleTab(-1) },
  { id: "back", name: "Navigate back", hotkey: "Alt+ArrowLeft", run: onTab((id) => change((l) => layout.navigate(l, id, "back"))) },
  { id: "forward", name: "Navigate forward", hotkey: "Alt+ArrowRight", run: onTab((id) => change((l) => layout.navigate(l, id, "forward"))) },
  { id: "split-right", name: "Split right", hotkey: "Mod+\\", run: () => change((l) => layout.splitGroup(l, l.activeGroup, "right")) },
  { id: "split-down", name: "Split down", hotkey: "Mod+Shift+\\", run: () => change((l) => layout.splitGroup(l, l.activeGroup, "bottom")) },
  { id: "reading", name: "Toggle reading view", hotkey: "Mod+E", when: hasNote, run: () => toggleMode("reading") },
  { id: "source", name: "Toggle source mode", when: hasNote, run: () => toggleMode("source") },
  { id: "property-add", name: "Add property to current note", when: hasNote, run: addNoteProperty },
  editing("bold", "Toggle bold", () => toggleWrap(activeEditor!, "**"), "Mod+B"),
  editing("italic", "Toggle italic", () => toggleWrap(activeEditor!, "*"), "Mod+I"),
  editing("strikethrough", "Toggle strikethrough", () => toggleWrap(activeEditor!, "~~")),
  editing("highlight", "Toggle highlight", () => toggleWrap(activeEditor!, "==")),
  editing("code", "Toggle inline code", () => toggleWrap(activeEditor!, "`")),
  editing("link", "Insert internal link", () => toggleWrap(activeEditor!, "[[", "]]"), "Mod+K"),
  editing("task", "Toggle task checkbox", () => toggleTaskList(activeEditor!), "Mod+L"),
  editing("table", "Insert table", () => insertText(activeEditor!, "\n| Column | Column |\n| --- | --- |\n|  |  |\n")),
  editing("codeblock", "Insert code block", () => insertText(activeEditor!, "\n```\n\n```\n")),
  { id: "sidebar-left", name: "Toggle left sidebar", run: () => updateSettings({ leftOpen: !useSettings.getState().leftOpen }) },
  { id: "sidebar-right", name: "Toggle right sidebar", run: () => updateSettings({ rightOpen: !useSettings.getState().rightOpen }) },
  {
    id: "theme",
    name: "Switch between light and dark theme",
    run: () => updateSettings({ theme: document.documentElement.dataset.theme === "dark" ? "light" : "dark" }),
  },
  { id: "aero", name: "Toggle Windows 7 Aero appearance", run: () => updateSettings({ aero: !useSettings.getState().aero }) },
  { id: "settings", name: "Open settings", hotkey: "Mod+,", run: () => showModal("settings") },
  { id: "vault-switch", name: "Switch vault", run: () => showModal("vaults") },
  { id: "vault-reveal", name: "Show vault in file manager", when: () => useVault.getState().info !== null, run: () => ipc.reveal("") },
];
