/** The main horizontal layout: two collapsible, resizable sidebars around the workspace. */
import { useEffect, type ReactNode } from "react";
import { Group, Panel, Separator, usePanelRef, type PanelImperativeHandle } from "react-resizable-panels";
import { updateSettings, useSettings } from "../settings/settingsStore";

function useCollapse(ref: React.RefObject<PanelImperativeHandle | null>, open: boolean) {
  useEffect(() => {
    const panel = ref.current;
    if (!panel || panel.isCollapsed() !== open) return;
    if (open) panel.expand();
    else panel.collapse();
  }, [ref, open]);
}

export function SidePanels({ left, right, children }: { left: ReactNode; right: ReactNode; children: ReactNode }) {
  const leftRef = usePanelRef();
  const rightRef = usePanelRef();
  const leftOpen = useSettings((s) => s.leftOpen);
  const rightOpen = useSettings((s) => s.rightOpen);
  useCollapse(leftRef, leftOpen);
  useCollapse(rightRef, rightOpen);

  // Dragging a sidebar shut (or open again) is reflected in the settings.
  const sync = (side: "left" | "right", pixels: number) => {
    const openKey = `${side}Open` as const;
    const open = pixels > 1;
    if (open !== useSettings.getState()[openKey]) updateSettings({ [openKey]: open });
    if (open) updateSettings({ [`${side}Width`]: Math.round(pixels) });
  };

  const initial = useSettings.getState();
  return (
    <Group className="panels" orientation="horizontal">
      <Panel
        panelRef={leftRef}
        collapsible
        defaultSize={initial.leftOpen ? initial.leftWidth : 0}
        minSize={200}
        maxSize={520}
        groupResizeBehavior="preserve-pixel-size"
        onResize={(size) => sync("left", size.inPixels)}
      >
        {left}
      </Panel>
      <Separator className="separator" />
      <Panel minSize={320}>{children}</Panel>
      <Separator className="separator" />
      <Panel
        panelRef={rightRef}
        collapsible
        defaultSize={initial.rightOpen ? initial.rightWidth : 0}
        minSize={200}
        maxSize={520}
        groupResizeBehavior="preserve-pixel-size"
        onResize={(size) => sync("right", size.inPixels)}
      >
        {right}
      </Panel>
    </Group>
  );
}
