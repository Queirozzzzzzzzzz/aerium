import { useRef, useState, type DragEvent } from "react";
import { DRAG_TAB } from "../shared/drag";
import { activateTab, moveTab, splitWithTab, type Group, type Side } from "./layout";
import { change, useWorkspace } from "./store";
import { TabBar } from "./TabBar";
import { VIEWS } from "./viewRegistry";
import { EmptyView } from "./views/EmptyView";
import { ViewActions } from "./ViewActions";

/** Which edge of the pane the pointer is near, or `null` for its middle. */
function sideAt(event: DragEvent): Side | null {
  const box = event.currentTarget.getBoundingClientRect();
  const x = (event.clientX - box.left) / box.width;
  const y = (event.clientY - box.top) / box.height;
  const nearest = Math.min(x, 1 - x, y, 1 - y);
  if (nearest > 0.25) return null;
  if (nearest === x) return "left";
  if (nearest === 1 - x) return "right";
  return nearest === y ? "top" : "bottom";
}

export function TabGroup({ group }: { group: Group }) {
  const focused = useWorkspace((s) => s.activeGroup === group.id);
  const [dropSide, setDropSide] = useState<Side | "center" | null>(null);
  // Views stay mounted once shown, so switching tabs keeps their state.
  const visited = useRef(new Set<string>());
  visited.current.add(group.activeTab);

  const focus = () => {
    if (!focused && group.activeTab) change((l) => activateTab(l, group.id, group.activeTab));
    else if (!focused) change((l) => ({ ...l, activeGroup: group.id }));
  };
  const isTab = (event: DragEvent) => event.dataTransfer.types.includes(DRAG_TAB);

  return (
    <section className={`tab-group ${focused ? "focused" : ""}`} onPointerDownCapture={focus} onFocusCapture={focus}>
      <TabBar group={group} actions={<ViewActions group={group} />} />
      <div
        className="tab-body"
        onDragOverCapture={(e) => {
          if (!isTab(e)) return;
          e.preventDefault();
          e.stopPropagation();
          setDropSide(sideAt(e) ?? "center");
        }}
        onDragLeave={(e) => !e.currentTarget.contains(e.relatedTarget as Node) && setDropSide(null)}
        onDropCapture={(e) => {
          if (!isTab(e)) return;
          e.preventDefault();
          e.stopPropagation();
          setDropSide(null);
          const tabId = e.dataTransfer.getData(DRAG_TAB);
          const side = sideAt(e);
          change((l) => (side ? splitWithTab(l, tabId, group.id, side) : moveTab(l, tabId, group.id)));
        }}
      >
        {group.tabs.length === 0 && <EmptyView />}
        {group.tabs
          .filter((tab) => visited.current.has(tab.id))
          .map((tab) => {
            const View = VIEWS[tab.view.type];
            const active = tab.id === group.activeTab;
            return (
              <div key={`${tab.id}:${tab.view.type}:${tab.view.path}`} className="view" hidden={!active}>
                <View tab={tab} focused={focused && active} />
              </div>
            );
          })}
        {dropSide && <div className={`drop-zone ${dropSide}`} />}
      </div>
    </section>
  );
}
