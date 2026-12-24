# Aerium

A local-first Markdown knowledge base for the desktop, with a calm Frutiger Aero look. Your notes are plain `.md` files in a folder you choose. No accounts, no network, no cloud.

Built with Tauri, React and TypeScript.

## Features

- **Vaults:** create, open and switch between folders. Existing Obsidian vaults work as they are.
- **Files:** explorer with create, rename, move (drag and drop), duplicate and delete to the recycle bin; select several with Ctrl+click, Shift+click or Ctrl+A to move, copy, bookmark or delete them together; drop files and folders from Windows onto a folder or canvas to copy them in.
- **Text extraction:** right-click a PDF, Word (`.docx`), PowerPoint (`.pptx`), Excel (`.xlsx`), OpenDocument (`.odt`, `.ods`, `.odp`), EPUB, RTF or HTML file to save its text as a `.txt` beside it. Done offline.
- **Editor:** live preview, source mode and reading view, plus plain editing of `.txt` files; tables, code blocks, callouts, task lists, LaTeX, embeds; paste or drop attachments.
- **Links:** `[[wikilinks]]` with suggestions, headings and aliases; backlinks, unlinked mentions, outgoing links; links update when files are renamed.
- **Organising:** global search, tags, properties (YAML frontmatter), bookmarks, daily notes, templates.
- **Views:** tabs and split panes, global and local graph, and a canvas in the open JSON Canvas format.
- **Appearance:** a Windows 7 Aero style, on by default, with glass, colourful icons and nature scenery. Turn it off in Settings → Appearance for the plainer look.
- **Comfort:** light and dark themes, accent colour, text size, command palette and rebindable shortcuts.

Autosave is always on. Changes made by other programs are picked up automatically, and Aerium asks before an external change and your unsaved edit would collide.

## Install

Run `Aerium_0.1.0_x64-setup.exe` (see [Build](#build) for where it is created). It needs the Microsoft Edge WebView2 runtime, which Windows 11 and current Windows 10 include.

The installer is not code-signed, so Windows SmartScreen may warn on first run.

## Development

Requirements:

- [Node.js](https://nodejs.org) 22 or newer
- [Rust](https://rustup.rs) (stable)
- Windows: Visual Studio 2022 Build Tools with the "Desktop development with C++" workload
- macOS / Linux: the [Tauri prerequisites](https://tauri.app/start/prerequisites/)

On Windows:

```sh
winget install Rustlang.Rustup
winget install Microsoft.VisualStudio.2022.BuildTools --override "--passive --add Microsoft.VisualStudio.Workload.VCTools --includeRecommended"
```

Then, in a new terminal:

```sh
npm install
npm run tauri dev
```

## Test

```sh
npm test                 # TypeScript unit tests (Vitest)
npm run typecheck
cd src-tauri && cargo test && cargo clippy --all-targets
```

## Build

```sh
npm run tauri build
```

This produces:

- `src-tauri/target/release/aerium.exe` — the application
- `src-tauri/target/release/bundle/nsis/Aerium_0.1.0_x64-setup.exe` — the Windows installer

The installer target is set in `src-tauri/tauri.conf.json` (`bundle.targets`). To package for macOS or Linux, change it (for example to `dmg` or `appimage`) and build on that system. Only Windows has been tested.

## Your data

- Notes, attachments and canvases are ordinary files in your vault.
- `.obsidian/`, `.git/` and `.trash/` are never modified. A few Obsidian preferences (attachment folder, daily notes, templates) are read once as defaults.
- Aerium's settings, window layout and search index live in the app data folder (`%APPDATA%\app.aerium.desktop` on Windows), not in the vault.
- Files are written atomically, so an interrupted save cannot leave half a note behind.

## Default shortcuts

| Action | Keys |
| --- | --- |
| Command palette | Ctrl+P |
| Go to file | Ctrl+O |
| Search all files | Ctrl+Shift+F |
| New note / new tab | Ctrl+N / Ctrl+T |
| Toggle reading view | Ctrl+E |
| Graph view | Ctrl+G |
| Today's daily note | Ctrl+Shift+D |
| Insert template | Ctrl+Shift+T |
| Split right | Ctrl+\ |
| Settings | Ctrl+, |

All shortcuts can be changed in Settings → Hotkeys.

## Limitations

- Obsidian community plugins and themes are not supported.
- Raw HTML in notes is sanitised, and remote images are not loaded.
- Footnotes and Mermaid diagrams are shown as plain text.
- Links inside frontmatter are not indexed or updated on rename.
- Text extraction does not read scanned pages (no OCR) or the old `.doc`, `.xls` and `.ppt` formats.

## Project layout

```
src-tauri/src/   Rust: vault-scoped file access, watcher, search, app data
src/app/         shell, commands, hotkeys
src/vault/       vault state, documents and autosave, explorer, metadata index
src/markdown/    parsing and rendering
src/editor/      CodeMirror setup, live preview, properties
src/workspace/   tabs and split panes
src/search/      query syntax and search pane
src/sidebar/     backlinks, outline, tags and other panes
src/graph/       graph view
src/canvas/      JSON Canvas editor
src/features/    daily notes, templates, bookmarks, palette, switcher
src/settings/    preferences and settings window
src/shared/      utilities used by several modules
```
