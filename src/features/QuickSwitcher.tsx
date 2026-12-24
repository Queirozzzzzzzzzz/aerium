import fuzzysort from "fuzzysort";
import { dirname, displayName, join, stripMd } from "../shared/path";
import { attempt } from "../shared/ui/overlayStore";
import { Picker } from "../shared/ui/Picker";
import { newNoteFolder } from "../markdown/openLink";
import { createNote, validateName } from "../vault/fileActions";
import { allNotes } from "../vault/metadata";
import { useVault } from "../vault/vaultStore";
import { activeFile, openFile, targetFor } from "../workspace/store";

interface Choice {
  path: string;
  /** Path without `.md`, or an alias of the note. */
  text: string;
  alias: boolean;
}

const LIMIT = 60;

export function QuickSwitcher({ onClose }: { onClose: () => void }) {
  const { files, data } = useVault.getState();
  const choices: Choice[] = [...files.values()]
    .filter((e) => !e.isDir)
    .map((e) => ({ path: e.path, text: stripMd(e.path), alias: false }));
  for (const [path, meta] of allNotes()) {
    for (const alias of meta.aliases) choices.push({ path, text: alias, alias: true });
  }
  const recent = data.recentFiles
    .filter((p) => files.has(p))
    .map((path) => ({ path, text: stripMd(path), alias: false }));

  const create = (query: string) => {
    const parts = stripMd(query.trim()).split("/");
    if (parts.some((part) => validateName(part))) return;
    const folder = parts.length > 1 ? join(...parts.slice(0, -1)) : newNoteFolder(activeFile() ?? "");
    void attempt(async () => openFile(await createNote(folder, `${parts.at(-1)}.md`)));
  };

  return (
    <Picker
      placeholder="Find or create a note…"
      items={(query) =>
        query
          ? fuzzysort.go(query, choices, { key: "text", limit: LIMIT }).map((r) => r.obj)
          : recent.length
            ? recent
            : choices.slice(0, LIMIT)
      }
      keyOf={(choice) => `${choice.path} ${choice.text}`}
      render={(choice) => (
        <>
          <span>{choice.alias ? choice.text : displayName(choice.path)}</span>
          <small>{choice.alias ? choice.path : dirname(choice.path)}</small>
        </>
      )}
      onPick={(choice, query, event) => {
        if (choice) openFile(choice.path, { target: targetFor(event) });
        else if (query.trim()) create(query);
      }}
      onClose={onClose}
      footer="Enter to open · Ctrl+Enter new tab · Shift+Enter create"
    />
  );
}
