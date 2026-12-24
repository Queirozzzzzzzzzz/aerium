import type { ComponentType } from "react";

export interface PaneDefinition {
  id: string;
  title: string;
  icon: ComponentType<{ size?: number }>;
  component: ComponentType;
}

export function Sidebar({ panes, active, onSelect }: {
  panes: PaneDefinition[];
  active: string;
  onSelect: (id: string) => void;
}) {
  const current = panes.find((pane) => pane.id === active) ?? panes[0];
  return (
    <aside className="sidebar glass">
      <nav className="sidebar-tabs">
        {panes.map((pane) => (
          <button
            key={pane.id}
            className={`icon-btn ${pane === current ? "active" : ""}`}
            title={pane.title}
            aria-label={pane.title}
            onClick={() => onSelect(pane.id)}
          >
            <pane.icon size={16} />
          </button>
        ))}
      </nav>
      <div className="sidebar-content">{current && <current.component />}</div>
    </aside>
  );
}
