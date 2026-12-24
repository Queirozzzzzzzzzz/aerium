# Aerium: context for AI assistants

A local-first desktop Markdown knowledge base inspired by Obsidian, with its own "Frutiger Aero" look. Windows first; the code should stay cross-platform. See [README.md](README.md) for features and setup, [PROGRESS.md](PROGRESS.md) for status and open checks.

## Product requirements

- Fully offline: no accounts, external APIs or cloud services.
- Notes are plain `.md` files; canvases use the JSON Canvas format (`.canvas`).
- Existing Obsidian vaults must open without their `.obsidian/` configuration being modified.
- Every visible control works: no placeholders or stub features.
- FOSS dependencies only. Stay responsive on large vaults (about 5,000 notes).
- Design: sky blue, aqua, white and subtle green; translucent glass, gentle gradients, gloss, rounded corners, soft shadows, smooth motion; light and dark themes; Obsidian-like layout. Readability and comfort win over decoration.
- Code: SOLID, KISS, DRY. No unnecessary abstractions, dependencies or oversized files.

## Stack

Tauri 2 (Rust, WebView2), React 19, TypeScript (strict), Vite, zustand, CodeMirror 6, markdown-it + DOMPurify, KaTeX, highlight.js, yaml, force-graph, @xyflow/react, react-resizable-panels v4 (numeric sizes are pixels), @tanstack/react-virtual, fuzzysort, dayjs, lucide-react, pdfjs-dist and fflate (text extraction).

## Commands

```
npm install
npm run tauri dev      # run the app
npm run typecheck
npm test               # Vitest
npm run tauri build    # exe and NSIS installer under src-tauri/target/release (slow: LTO)
cargo test             # inside src-tauri/
cargo clippy --all-targets
```

In Git Bash, cargo may need `export PATH="$HOME/.cargo/bin:$PATH"`.

## Map

```
src-tauri/src/
  lib.rs            plugins and command registration
  vault/commands.rs Tauri commands: validate paths, delegate
  vault/paths.rs    the only way from a vault-relative path to a real one
  vault/fs_ops.rs   list, read, atomic write, create, rename, copy, trash
  vault/watcher.rs  debounced `vault-changed` events
  search.rs         parallel content search
  config.rs         JSON files in the app data directory
src/
  main.tsx          startup: settings, theme, watcher, flush on exit, hotkeys
  app/              shell (title bar, ribbon, sidebars, status bar), commands.ts, hotkeys.ts
  shared/           ipc.ts, events.ts, path.ts, persisted.ts, ui/ (modals, menus, toasts, picker)
  vault/            vaultStore, documents (open files), fileActions, FileExplorer, link rewriting
  vault/metadata/   index, web worker, parser, link resolver
  markdown/         link, tag, heading and frontmatter parsing; markdown-it plugins; reading view
  editor/           CodeMirror setup, livePreview/, autocomplete, attachments, properties
  workspace/        layout.ts (pure model), store, tabs and splits, viewRegistry
  extract/          document to plain text (PDF, Office, OpenDocument, EPUB, RTF, HTML)
  sidebar/ search/ graph/ canvas/ features/ settings/ styles/
```

## How it fits together

- **IPC:** the frontend reaches files only through `shared/ipc.ts`. Paths are vault-relative and `/`-separated. A new command goes in `commands.rs` (or `search.rs`/`config.rs`), `lib.rs` and `ipc.ts`.
- **State:** zustand stores: `useVault` (files and per-vault data), `useSettings` (global), `useWorkspace` (layout), `useDocuments` (open text), `useIndex` (metadata version).
- **Change flow:** watcher or file action → `refreshVault()` → `emit("changed")` → documents reload and the index updates → `useIndex.version` bumps → derived maps (`resolver`, `backlinkMap`, `tagMap`) recompute on demand.
- **Events:** `shared/events.ts` carries `renamed`, `deleting` and `changed`. Modules with pending writes register with `onFlush`; `flushAll()` runs before rename, vault switch, blur and exit.
- **Documents:** all views of a file share one `Document` (`vault/documents.ts`), autosaved after 700 ms, keeping CRLF line endings.
- **Commands:** `app/commands.ts` is the single registry for the palette, hotkeys and ribbon.
- **Views:** a new view type needs an entry in `ViewType` (`workspace/layout.ts`) and `workspace/viewRegistry.ts`.
- **Skin:** the Windows 7 Aero look is `styles/aero/`, applied by `data-skin="aero"` on the root (`settings.aero`). Scope every rule to it so the default look is unaffected, and check both themes. Icon colours key off lucide's class names (`aero/icons.css`); add new icons there.
- **Settings:** global preferences live in `settings/settingsStore.ts`; per-vault ones in `vault/vaultData.ts`.

## Rules that must hold

1. Every filesystem command resolves paths through `vault/paths.rs` (`resolve_writable` for any change).
2. Never write to `.obsidian/`, `.git/` or `.trash/`. App data never goes inside a vault.
3. Never overwrite silently: writes are atomic and pass the last-read content as `expected`; create, rename and copy refuse existing targets.
4. Deleting means moving to the recycle bin.
5. Note content is untrusted: rendered HTML goes through DOMPurify, and the CSP in `tauri.conf.json` blocks remote resources. Keep both.

## Pitfalls

- Chromium ignores scrollbar button pseudo-classes behind a `:root` prefix (`styles/aero/scrollbars.css`).
- `dragDropEnabled: false` in `tauri.conf.json` is required for HTML5 drag and drop on Windows.
- Custom DOMPurify URI rules strip SVG attributes and break KaTeX; keep the defaults.
- `.cm-rendered.markdown-body` resets `white-space`, or CodeMirror's leaks into rendered widgets.
- `vite.config.ts` sets `root` to the real path because a lowercase drive letter breaks Vitest.
- Empty notes take focus on open, but must not steal it from a text input (explorer rename).
- Graphs over 1,500 nodes pause redraws when idle; repaint explicitly after visual changes (`graph/renderer.ts`).
- DOM-dependent behavior (sanitising, editor, views) has no unit tests; check it in the running app.

## Known limitations

No Obsidian plugins or themes; footnotes and Mermaid show as plain text; raw HTML is sanitised and remote images are not loaded; links in frontmatter are not indexed or updated on rename.

## Working preferences

- Run type check and tests (and cargo test/clippy for Rust changes) before calling work done, and say what was not verified.
- Keep explanations concise. Ask before significant architectural changes or destructive operations.
- Update this file when the architecture or a rule here changes.
