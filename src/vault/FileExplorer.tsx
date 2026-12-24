import { useVirtualizer } from "@tanstack/react-virtual";
import {
  ArrowDownAZ, Bookmark, ChevronRight, Columns2, Copy, SquarePlus, ExternalLink, File, FileImage, FilePen, FilePlus, FileText,
  Folder, FolderOpen, FolderPlus, LayoutDashboard, ListCollapse, Trash2,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState, type DragEvent, type KeyboardEvent } from "react";
import { isBookmarked, toggleBookmark } from "../features/bookmarks";
import { useSettings } from "../settings/settingsStore";
import { DRAG_PATH, hasOsFiles } from "../shared/drag";
import { ipc, type FileEntry } from "../shared/ipc";
import { basename, dirname, displayName, extname, fileKind, isInside, join } from "../shared/path";
import { attempt, confirmAction, showMenu, type MenuEntry } from "../shared/ui/overlayStore";
import type { OpenTarget } from "../workspace/layout";
import { openFile, targetFor, useActiveFile } from "../workspace/store";
import { createCanvas, createFolder, createNote, deletePath, duplicateFile, moveInto, renamePath, validateName } from "./fileActions";
import { droppedEntries, importEntries } from "./importFiles";
import { visibleRows, type TreeRow } from "./tree";
import { updateVaultData, useVault } from "./vaultStore";
import type { SortOrder } from "./vaultData";
import "./explorer.css";

const ROW_HEIGHT = 28;

const ICONS = { markdown: FileText, canvas: LayoutDashboard, image: FileImage } as Record<string, typeof File>;

const setExpanded = (path: string, open: boolean) => {
  const others = useVault.getState().data.expanded.filter((p) => p !== path);
  updateVaultData({ expanded: open ? [...others, path] : others });
};

export function FileExplorer() {
  const files = useVault((s) => s.files);
  const expanded = useVault((s) => s.data.expanded);
  const order = useVault((s) => s.data.sortOrder);
  const activeFile = useActiveFile();
  const [selected, setSelected] = useState("");
  const [renaming, setRenaming] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<string | null>(null);
  const scroller = useRef<HTMLDivElement>(null);

  const rows = useMemo(() => visibleRows(files.values(), new Set(expanded), order), [files, expanded, order]);
  const virtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement: () => scroller.current,
    estimateSize: () => ROW_HEIGHT,
    overscan: 10,
  });

  useEffect(() => setSelected(activeFile ?? ""), [activeFile]);

  // The rename box only exists while its row is rendered.
  useEffect(() => {
    const index = rows.findIndex((r) => r.entry.path === renaming);
    if (index >= 0) virtualizer.scrollToIndex(index);
  }, [renaming]);

  /** New items go in the selected folder, or beside the selected file. */
  const targetFolder = (path = selected) => (files.get(path)?.isDir ? path : dirname(path));

  const reveal = (path: string) => {
    const folder = dirname(path);
    if (folder) setExpanded(folder, true);
    setSelected(path);
  };

  const newNote = (folder = targetFolder()) =>
    attempt(async () => {
      const path = await createNote(folder);
      reveal(path);
      openFile(path);
      setRenaming(path);
    });

  const newFolder = (folder = targetFolder()) =>
    attempt(async () => {
      const path = await createFolder(folder);
      reveal(path);
      setRenaming(path);
    });

  const remove = async (entry: FileEntry) => {
    const what = entry.isDir ? "folder and everything in it" : "file";
    const ok =
      !useSettings.getState().confirmDelete ||
      (await confirmAction(
        `Delete “${basename(entry.path)}”?`,
        `This ${what} will be moved to the recycle bin.`,
        "Delete",
        true,
      ));
    if (ok) await attempt(() => deletePath(entry.path));
  };

  const commitRename = (entry: FileEntry, name: string) => {
    setRenaming(null);
    scroller.current?.focus();
    // Markdown and canvas files are edited without their extension.
    const hidden = displayName(entry.path) !== basename(entry.path) && !entry.isDir;
    const next = join(dirname(entry.path), hidden ? `${name}.${extname(entry.path)}` : name);
    if (validateName(name) || next === entry.path) return;
    void attempt(async () => {
      await renamePath(entry.path, next);
      setSelected(next);
    });
  };

  const menuFor = (entry: FileEntry | null): MenuEntry[] => {
    const folder = entry ? targetFolder(entry.path) : "";
    const items: MenuEntry[] = [
      { label: "New note", icon: FilePlus, action: () => newNote(folder) },
      { label: "New folder", icon: FolderPlus, action: () => newFolder(folder) },
      {
        label: "New canvas",
        icon: LayoutDashboard,
        action: () =>
          attempt(async () => {
            const path = await createCanvas(folder);
            reveal(path);
            openFile(path);
          }),
      },
    ];
    if (!entry) {
      return [...items, "separator", { label: "Show in file manager", icon: ExternalLink, action: () => attempt(() => ipc.reveal("")) }];
    }
    if (!entry.isDir) {
      items.unshift(
        { label: "Open in new tab", icon: SquarePlus, action: () => openFile(entry.path, { target: "tab" }) },
        { label: "Open to the right", icon: Columns2, action: () => openFile(entry.path, { target: "right" }) },
        "separator",
      );
    }
    items.push("separator", { label: "Rename", icon: FilePen, action: () => setRenaming(entry.path) });
    if (!entry.isDir) {
      items.push({ label: "Make a copy", icon: Copy, action: () => attempt(() => duplicateFile(entry.path)) });
    }
    const bookmark = { type: entry.isDir ? "folder" : "file", value: entry.path } as const;
    items.push(
      { label: isBookmarked(bookmark) ? "Remove bookmark" : "Bookmark", icon: Bookmark, action: () => toggleBookmark(bookmark) },
      { label: "Show in file manager", icon: ExternalLink, action: () => attempt(() => ipc.reveal(entry.path)) },
      "separator",
      { label: "Delete", icon: Trash2, danger: true, action: () => remove(entry) },
    );
    return items;
  };

  const activate = (row: TreeRow, target: OpenTarget = "current") => {
    setSelected(row.entry.path);
    if (row.entry.isDir) setExpanded(row.entry.path, !row.expanded);
    else openFile(row.entry.path, { target });
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (renaming) return;
    const index = rows.findIndex((r) => r.entry.path === selected);
    const row = rows[index];
    const select = (i: number) => {
      const next = rows[Math.max(0, Math.min(rows.length - 1, i))];
      if (next) {
        setSelected(next.entry.path);
        virtualizer.scrollToIndex(rows.indexOf(next));
      }
    };
    if (event.key === "ArrowDown") select(index + 1);
    else if (event.key === "ArrowUp") select(index - 1);
    else if (!row) return;
    else if (event.key === "ArrowRight" && row.entry.isDir) setExpanded(row.entry.path, true);
    else if (event.key === "ArrowLeft" && row.expanded) setExpanded(row.entry.path, false);
    else if (event.key === "Enter") activate(row);
    else if (event.key === "F2") setRenaming(row.entry.path);
    else if (event.key === "Delete") void remove(row.entry);
    else return;
    event.preventDefault();
  };

  const dragProps = (folder: string) => ({
    onDragOver: (event: DragEvent) => {
      if (!event.dataTransfer.types.includes(DRAG_PATH) && !hasOsFiles(event.dataTransfer)) return;
      event.preventDefault();
      event.stopPropagation();
      setDropTarget(folder);
    },
    onDrop: (event: DragEvent) => {
      const path = event.dataTransfer.getData(DRAG_PATH);
      setDropTarget(null);
      if (hasOsFiles(event.dataTransfer)) {
        event.preventDefault();
        event.stopPropagation();
        const entries = droppedEntries(event.dataTransfer);
        void attempt(async () => {
          const added = await importEntries(entries, folder);
          if (folder) setExpanded(folder, true);
          if (added[0]) setSelected(added[0]);
        });
        return;
      }
      if (!path) return;
      event.preventDefault();
      event.stopPropagation();
      if (dirname(path) !== folder && !isInside(folder, path)) void attempt(() => moveInto(path, folder));
    },
  });

  const sortNext: Record<SortOrder, SortOrder> = {
    name: "name-desc",
    "name-desc": "modified",
    modified: "modified-old",
    "modified-old": "name",
  };
  const sortLabel: Record<SortOrder, string> = {
    name: "name (A to Z)",
    "name-desc": "name (Z to A)",
    modified: "newest first",
    "modified-old": "oldest first",
  };

  return (
    <div className="explorer">
      <div className="pane-toolbar">
        <button className="icon-btn" title="New note" onClick={() => newNote()}>
          <FilePlus size={15} />
        </button>
        <button className="icon-btn" title="New folder" onClick={() => newFolder()}>
          <FolderPlus size={15} />
        </button>
        <button
          className="icon-btn"
          title={`Sorted by ${sortLabel[order]}`}
          onClick={() => updateVaultData({ sortOrder: sortNext[order] })}
        >
          <ArrowDownAZ size={15} />
        </button>
        <button className="icon-btn" title="Collapse all" onClick={() => updateVaultData({ expanded: [] })}>
          <ListCollapse size={15} />
        </button>
      </div>
      <div
        ref={scroller}
        className={`explorer-scroll ${dropTarget === "" ? "drop" : ""}`}
        tabIndex={0}
        role="tree"
        onKeyDown={onKeyDown}
        onContextMenu={(e) => showMenu(e, menuFor(null))}
        onDragLeave={() => setDropTarget(null)}
        {...dragProps("")}
      >
        {rows.length === 0 && <p className="empty-hint">This vault is empty.</p>}
        <div style={{ height: virtualizer.getTotalSize(), position: "relative" }}>
          {virtualizer.getVirtualItems().map((item) => {
            const row = rows[item.index]!;
            const { entry } = row;
            const Icon = entry.isDir ? (row.expanded ? FolderOpen : Folder) : (ICONS[fileKind(entry.path)] ?? File);
            const badge = entry.isDir || ["md", "canvas"].includes(extname(entry.path)) ? "" : extname(entry.path);
            return (
              <div
                key={entry.path}
                role="treeitem"
                aria-expanded={entry.isDir ? row.expanded : undefined}
                aria-selected={entry.path === selected}
                className={[
                  "tree-row",
                  entry.path === selected && "selected",
                  entry.path === activeFile && "open",
                  entry.path === dropTarget && "drop",
                ].filter(Boolean).join(" ")}
                style={{ transform: `translateY(${item.start}px)`, paddingLeft: 6 + row.depth * 14 }}
                draggable={renaming !== entry.path}
                onDragStart={(e) => e.dataTransfer.setData(DRAG_PATH, entry.path)}
                onClick={(e) => activate(row, targetFor(e))}
                onAuxClick={(e) => e.button === 1 && !entry.isDir && activate(row, "tab")}
                onContextMenu={(e) => {
                  e.stopPropagation();
                  setSelected(entry.path);
                  showMenu(e, menuFor(entry));
                }}
                {...dragProps(entry.isDir ? entry.path : dirname(entry.path))}
              >
                <ChevronRight
                  size={13}
                  className={`chevron ${row.expanded ? "down" : ""}`}
                  style={{ visibility: entry.isDir ? "visible" : "hidden" }}
                />
                <Icon size={15} className="tree-icon" />
                {renaming === entry.path ? (
                  <RenameInput
                    initial={entry.isDir ? basename(entry.path) : displayName(entry.path)}
                    onDone={(name) => commitRename(entry, name)}
                    onCancel={() => setRenaming(null)}
                  />
                ) : (
                  <span className="tree-name">{entry.isDir ? basename(entry.path) : displayName(entry.path)}</span>
                )}
                {badge && <span className="tree-badge">{badge}</span>}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function RenameInput({ initial, onDone, onCancel }: {
  initial: string;
  onDone: (name: string) => void;
  onCancel: () => void;
}) {
  const [value, setValue] = useState(initial);
  const cancelled = useRef(false);
  return (
    <input
      className="tree-rename"
      autoFocus
      spellCheck={false}
      value={value}
      aria-invalid={Boolean(validateName(value))}
      title={validateName(value) ?? ""}
      onFocus={(e) => e.target.select()}
      onChange={(e) => setValue(e.target.value)}
      onClick={(e) => e.stopPropagation()}
      onBlur={() => !cancelled.current && onDone(value)}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === "Enter") e.currentTarget.blur();
        if (e.key === "Escape") {
          cancelled.current = true;
          onCancel();
        }
      }}
    />
  );
}
