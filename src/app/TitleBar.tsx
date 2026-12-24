import { getCurrentWindow } from "@tauri-apps/api/window";
import { Minus, Search, Square, X } from "lucide-react";
import icon from "../assets/icon.svg";

export function TitleBar({ vaultName, onSearch }: { vaultName?: string; onSearch?: () => void }) {
  const appWindow = getCurrentWindow();
  return (
    <header className="titlebar" data-tauri-drag-region>
      <div className="titlebar-brand" data-tauri-drag-region>
        <img src={icon} alt="" />
        <span>Aerium</span>
        {vaultName && <small>{vaultName}</small>}
      </div>
      {onSearch ? (
        <button className="titlebar-search" onClick={onSearch}>
          <Search size={13} />
          <span>Go to note…</span>
        </button>
      ) : (
        <span data-tauri-drag-region />
      )}
      <div className="window-controls">
        <button aria-label="Minimize" onClick={() => appWindow.minimize()}>
          <Minus size={14} />
        </button>
        <button aria-label="Maximize" onClick={() => appWindow.toggleMaximize()}>
          <Square size={11} />
        </button>
        <button aria-label="Close" className="close" onClick={() => appWindow.close()}>
          <X size={15} />
        </button>
      </div>
    </header>
  );
}
