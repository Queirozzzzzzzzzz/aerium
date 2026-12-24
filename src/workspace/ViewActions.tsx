/** Buttons in the tab bar that depend on the kind of view shown. */
import { BookOpen, Code, Eye, Pencil } from "lucide-react";
import { useSettings, type EditorMode } from "../settings/settingsStore";
import { showMenu } from "../shared/ui/overlayStore";
import { updateView, type Group } from "./layout";
import { change } from "./store";

export const setMode = (tabId: string, mode: EditorMode) => change((l) => updateView(l, tabId, { mode }));

export function ViewActions({ group }: { group: Group }) {
  const defaultMode = useSettings((s) => s.defaultMode);
  const tab = group.tabs.find((t) => t.id === group.activeTab);
  if (tab?.view.type !== "markdown") return null;
  const mode = tab.view.mode ?? defaultMode;
  const editing = defaultMode === "source" ? "source" : "live";
  return (
    <button
      className="icon-btn"
      title={mode === "reading" ? "Edit (right-click for modes)" : "Reading view (right-click for modes)"}
      onClick={() => setMode(tab.id, mode === "reading" ? editing : "reading")}
      onContextMenu={(e) =>
        showMenu(e, [
          { label: "Live preview", icon: Eye, action: () => setMode(tab.id, "live") },
          { label: "Source mode", icon: Code, action: () => setMode(tab.id, "source") },
          { label: "Reading view", icon: BookOpen, action: () => setMode(tab.id, "reading") },
        ])
      }
    >
      {mode === "reading" ? <Pencil size={15} /> : <BookOpen size={15} />}
    </button>
  );
}
