import { PanelLeft, PanelRight } from "lucide-react";
import type { ComponentType } from "react";
import { updateSettings, useSettings } from "../settings/settingsStore";

export interface RibbonAction {
  title: string;
  icon: ComponentType<{ size?: number }>;
  run: () => void;
}

export function Ribbon({ actions, footer }: { actions: RibbonAction[]; footer: RibbonAction[] }) {
  const leftOpen = useSettings((s) => s.leftOpen);
  const rightOpen = useSettings((s) => s.rightOpen);
  const button = ({ title, icon: Icon, run }: RibbonAction) => (
    <button key={title} className="icon-btn" title={title} aria-label={title} onClick={run}>
      <Icon size={17} />
    </button>
  );
  return (
    <nav className="ribbon">
      {button({ title: "Toggle left sidebar", icon: PanelLeft, run: () => updateSettings({ leftOpen: !leftOpen }) })}
      {actions.map(button)}
      <span className="ribbon-spacer" />
      {button({ title: "Toggle right sidebar", icon: PanelRight, run: () => updateSettings({ rightOpen: !rightOpen }) })}
      {footer.map(button)}
    </nav>
  );
}
