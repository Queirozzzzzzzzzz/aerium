import {
  Bookmark, CalendarDays, LayoutDashboard, Command as CommandIcon, FileSearch, Files, LayoutTemplate, Link, List, ListTree, Search,
  Settings, Share2, Tags, Vault, Waypoints,
} from "lucide-react";
import { SearchPane } from "../search/SearchPane";
import { updateSettings, useSettings } from "../settings/settingsStore";
import { BacklinksPane } from "../sidebar/BacklinksPane";
import { BookmarksPane } from "../sidebar/BookmarksPane";
import { OutgoingPane } from "../sidebar/OutgoingPane";
import { OutlinePane } from "../sidebar/OutlinePane";
import { PropertiesPane } from "../sidebar/PropertiesPane";
import { TagsPane } from "../sidebar/TagsPane";
import "../sidebar/panes.css";
import { CommandPalette } from "../features/CommandPalette";
import { QuickSwitcher } from "../features/QuickSwitcher";
import { TemplatePicker } from "../features/TemplatePicker";
import { SettingsModal } from "../settings/SettingsModal";
import { Modal } from "../shared/ui/Modal";
import { Overlays } from "../shared/ui/Overlays";
import { FileExplorer } from "../vault/FileExplorer";
import { Workspace } from "../workspace/Workspace";
import { VaultPicker } from "../vault/VaultPicker";
import { useVault } from "../vault/vaultStore";
import { AeroIconDefs } from "./AeroIconDefs";
import { COMMANDS } from "./commands";
import { Ribbon, type RibbonAction } from "./Ribbon";
import { runCommand } from "./hotkeys";
import { showModal, useUi } from "./uiStore";
import { Sidebar, type PaneDefinition } from "./Sidebar";
import { SidePanels } from "./SidePanels";
import { StatusBar } from "./StatusBar";
import { TitleBar } from "./TitleBar";

const LEFT_PANES: PaneDefinition[] = [
  { id: "files", title: "Files", icon: Files, component: FileExplorer },
  { id: "search", title: "Search", icon: Search, component: SearchPane },
  { id: "bookmarks", title: "Bookmarks", icon: Bookmark, component: BookmarksPane },
];
const RIGHT_PANES: PaneDefinition[] = [
  { id: "backlinks", title: "Backlinks", icon: Link, component: BacklinksPane },
  { id: "outgoing", title: "Outgoing links", icon: Waypoints, component: OutgoingPane },
  { id: "outline", title: "Outline", icon: ListTree, component: OutlinePane },
  { id: "tags", title: "Tags", icon: Tags, component: TagsPane },
  { id: "properties", title: "All properties", icon: List, component: PropertiesPane },
];

const ribbonAction = (id: string, icon: RibbonAction["icon"]): RibbonAction => {
  const command = COMMANDS.find((c) => c.id === id)!;
  return { title: command.name, icon, run: () => runCommand(command) };
};
const RIBBON = [
  ribbonAction("switcher", FileSearch),
  ribbonAction("graph", Share2),
  ribbonAction("canvas-new", LayoutDashboard),
  ribbonAction("daily", CalendarDays),
  ribbonAction("template", LayoutTemplate),
  ribbonAction("palette", CommandIcon),
];
const RIBBON_FOOTER = [ribbonAction("vault-switch", Vault), ribbonAction("settings", Settings)];

function Modals() {
  const modal = useUi((s) => s.modal);
  const close = () => showModal(null);
  if (modal === "palette") return <CommandPalette onClose={close} />;
  if (modal === "switcher") return <QuickSwitcher onClose={close} />;
  if (modal === "templates") return <TemplatePicker onClose={close} />;
  if (modal === "settings") return <SettingsModal onClose={close} />;
  if (modal === "vaults") {
    return (
      <Modal onClose={close}>
        <VaultPicker onDone={close} />
      </Modal>
    );
  }
  return null;
}

function VaultView() {
  const leftPane = useSettings((s) => s.leftPane);
  const rightPane = useSettings((s) => s.rightPane);
  return (
    <>
      <div className="app-body">
        <Ribbon actions={RIBBON} footer={RIBBON_FOOTER} />
        <SidePanels
          left={<Sidebar panes={LEFT_PANES} active={leftPane} onSelect={(id) => updateSettings({ leftPane: id })} />}
          right={<Sidebar panes={RIGHT_PANES} active={rightPane} onSelect={(id) => updateSettings({ rightPane: id })} />}
        >
          <Workspace />
        </SidePanels>
      </div>
      <StatusBar />
    </>
  );
}

export function App() {
  const info = useVault((s) => s.info);
  return (
    <div className="app">
      <AeroIconDefs />
      <TitleBar vaultName={info?.name} onSearch={info ? () => showModal("switcher") : undefined} />
      {info ? (
        // Remounting on vault change drops all per-vault view state.
        <VaultView key={info.root} />
      ) : (
        <main className="welcome glass">
          <VaultPicker />
        </main>
      )}
      <Modals />
      <Overlays />
    </div>
  );
}
