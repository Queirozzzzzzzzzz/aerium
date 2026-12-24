import { FileText, Folder, Search, X } from "lucide-react";
import { toggleBookmark } from "../features/bookmarks";
import { searchFor } from "../search/searchStore";
import { updateSettings } from "../settings/settingsStore";
import { displayName } from "../shared/path";
import { updateVaultData, useVault } from "../vault/vaultStore";
import type { Bookmark } from "../vault/vaultData";
import { openFile, targetFor } from "../workspace/store";
import { Hint } from "./common";

const ICONS = { file: FileText, folder: Folder, search: Search };

function open(bookmark: Bookmark, event: React.MouseEvent) {
  if (bookmark.type === "search") searchFor(bookmark.value);
  else if (bookmark.type === "file") openFile(bookmark.value, { target: targetFor(event) });
  else {
    const parts = bookmark.value.split("/");
    const folders = parts.map((_, i) => parts.slice(0, i + 1).join("/"));
    updateVaultData({ expanded: [...new Set([...useVault.getState().data.expanded, ...folders])] });
    updateSettings({ leftPane: "files" });
  }
}

export function BookmarksPane() {
  const bookmarks = useVault((s) => s.data.bookmarks);
  if (!bookmarks.length) return <Hint>Right-click a file or folder and choose “Bookmark”.</Hint>;
  return (
    <div className="pane-scroll">
      {bookmarks.map((bookmark) => {
        const Icon = ICONS[bookmark.type];
        return (
          <div key={`${bookmark.type}:${bookmark.value}`} className="mention">
            <button className="list-item" title={bookmark.value} onClick={(e) => open(bookmark, e)}>
              <Icon size={14} />
              <span>{bookmark.type === "search" ? bookmark.value : displayName(bookmark.value)}</span>
            </button>
            <button className="icon-btn" title="Remove bookmark" onClick={() => toggleBookmark(bookmark)}>
              <X size={13} />
            </button>
          </div>
        );
      })}
    </div>
  );
}
