import { ArrowLeft, ArrowRight, Columns2, Ellipsis, Pin, PinOff, Plus, Rows2, X, XSquare } from "lucide-react";
import { useState, type DragEvent, type MouseEvent } from "react";
import { DRAG_PATH, DRAG_TAB, getDragPaths } from "../shared/drag";
import { useVault } from "../vault/vaultStore";
import { showMenu, type MenuEntry } from "../shared/ui/overlayStore";
import {
  activateTab, closeTab, closeTabs, moveTab, navigate, openView, splitGroup, togglePin,
  type Group, type Tab,
} from "./layout";
import { change, openFile } from "./store";
import { viewTitle } from "./viewRegistry";

function tabMenu(event: MouseEvent, group: Group, tab: Tab) {
  const ids = new Set(group.tabs.map((t) => t.id));
  const items: MenuEntry[] = [
    { label: tab.pinned ? "Unpin" : "Pin", icon: tab.pinned ? PinOff : Pin, action: () => change((l) => togglePin(l, tab.id)) },
    "separator",
    { label: "Split right", icon: Columns2, action: () => change((l) => splitGroup(l, group.id, "right")) },
    { label: "Split down", icon: Rows2, action: () => change((l) => splitGroup(l, group.id, "bottom")) },
    "separator",
    { label: "Close", icon: X, action: () => change((l) => closeTab(l, tab.id)) },
    {
      label: "Close others",
      icon: XSquare,
      action: () => change((l) => closeTabs(l, (t) => ids.has(t.id) && t.id !== tab.id && !t.pinned)),
    },
  ];
  showMenu(event, items);
}

export function TabBar({ group, actions }: { group: Group; actions?: React.ReactNode }) {
  const [dropAt, setDropAt] = useState<number | null>(null);
  const tab = group.tabs.find((t) => t.id === group.activeTab);

  const accepts = (event: DragEvent) =>
    event.dataTransfer.types.includes(DRAG_TAB) || event.dataTransfer.types.includes(DRAG_PATH);

  const over = (event: DragEvent, index: number) => {
    if (!accepts(event)) return;
    event.preventDefault();
    event.stopPropagation();
    setDropAt(index);
  };

  const drop = (event: DragEvent, index: number) => {
    event.preventDefault();
    event.stopPropagation();
    setDropAt(null);
    const tabId = event.dataTransfer.getData(DRAG_TAB);
    const paths = getDragPaths(event.dataTransfer).filter((p) => !useVault.getState().files.get(p)?.isDir);
    if (tabId) change((l) => moveTab(l, tabId, group.id, index));
    else if (paths.length) {
      change((l) => ({ ...l, activeGroup: group.id }));
      for (const path of paths) openFile(path, { target: "tab" });
    }
  };

  return (
    <div className="tabbar">
      <button
        className="icon-btn"
        title="Back"
        disabled={!tab?.back.length}
        onClick={() => tab && change((l) => navigate(l, tab.id, "back"))}
      >
        <ArrowLeft size={15} />
      </button>
      <button
        className="icon-btn"
        title="Forward"
        disabled={!tab?.forward.length}
        onClick={() => tab && change((l) => navigate(l, tab.id, "forward"))}
      >
        <ArrowRight size={15} />
      </button>
      <div
        className="tabs"
        role="tablist"
        onDragOver={(e) => over(e, group.tabs.length)}
        onDragLeave={() => setDropAt(null)}
        onDrop={(e) => drop(e, group.tabs.length)}
      >
        {group.tabs.map((t, index) => (
          <div
            key={t.id}
            role="tab"
            aria-selected={t.id === group.activeTab}
            title={t.view.path ?? viewTitle(t.view)}
            className={`tab ${t.id === group.activeTab ? "active" : ""} ${dropAt === index ? "drop" : ""}`}
            draggable
            onDragStart={(e) => e.dataTransfer.setData(DRAG_TAB, t.id)}
            onDragOver={(e) => over(e, index)}
            onDrop={(e) => drop(e, index)}
            onClick={() => change((l) => activateTab(l, group.id, t.id))}
            onAuxClick={(e) => e.button === 1 && change((l) => closeTab(l, t.id))}
            onContextMenu={(e) => tabMenu(e, group, t)}
          >
            {t.pinned && <Pin size={11} />}
            <span>{viewTitle(t.view)}</span>
            <button
              className="tab-close"
              aria-label="Close tab"
              onClick={(e) => {
                e.stopPropagation();
                change((l) => closeTab(l, t.id));
              }}
            >
              <X size={12} />
            </button>
          </div>
        ))}
        <button
          className="icon-btn"
          title="New tab"
          onClick={() => change((l) => openView({ ...l, activeGroup: group.id }, { type: "empty" }, "tab"))}
        >
          <Plus size={15} />
        </button>
      </div>
      {actions}
      <button
        className="icon-btn"
        title="Pane options"
        onClick={(e) =>
          tab
            ? tabMenu(e, group, tab)
            : showMenu(e, [
                { label: "Split right", icon: Columns2, action: () => change((l) => splitGroup(l, group.id, "right")) },
                { label: "Split down", icon: Rows2, action: () => change((l) => splitGroup(l, group.id, "bottom")) },
              ])
        }
      >
        <Ellipsis size={15} />
      </button>
    </div>
  );
}
