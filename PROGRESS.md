# Aerium progress

## Phases
- [x] 1. Toolchain and scaffold
- [x] 2. Rust core (paths, fs ops, watcher, search, config) + tests
- [x] 3. Design tokens and app shell
- [x] 4. Vault picker and file explorer
- [x] 5. Markdown helpers, metadata worker, link resolver
- [x] 6. Tabs and split panes
- [x] 7. Editor (live preview, autocomplete, autosave, attachments, properties) and reading view
- [x] 8. Sidebar panes
- [x] 9. Command palette, hotkeys, settings, daily notes, templates
- [x] 10. Graph and canvas
- [x] 11. External changes, conflicts, link updates on rename
- [x] 12. Tests, release build, README

## Key decisions
- Tauri 2 + React 19 + TypeScript; CodeMirror 6 editor; zustand state.
- All file access goes through vault-relative Rust commands (no fs plugin). `.obsidian/`, `.git/`, `.trash/` are never written.
- App data (settings, workspace, caches) lives in the app data dir, never in the vault.
- Frameless window with custom title bar; `dragDropEnabled: false` so HTML5 drag and drop works on Windows.
- Remote resources are blocked by CSP (fully offline).
- Writes are atomic and compare against the last-read content, so external edits are never silently overwritten.
- `trash` crate (recycle bin delete) is flagged unmaintained on crates.io but works; isolated in `fs_ops::trash`.
- Graphs over 1,500 nodes redraw only when something changes and settle faster.
- `vite.config.ts` sets `root` to the real path: a lowercase drive letter in the working directory broke Vitest.
- DOMPurify keeps its default URI rules; a custom one stripped the SVG attributes KaTeX needs.

## Not yet verified by hand
- Running the NSIS installer.
- Drag and drop with a real pointer (tested with simulated drag events).
- Creating a vault through the folder dialog, and dropping an OS file into the editor.
- Dropping files and folders from Windows onto the explorer and canvases.
- Multiple selection in the explorer, including dragging and deleting several items.
- Visual frame rate of large graphs.
- The Aero skin inside the Tauri window (checked in headless Edge with a mocked backend), including the graph view and frame rate.
- Text extraction inside the Tauri window (parsers are unit tested; the menu actions, PDF worker, character maps and real-world documents are not).
