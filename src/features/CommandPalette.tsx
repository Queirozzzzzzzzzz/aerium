import fuzzysort from "fuzzysort";
import { COMMANDS } from "../app/commands";
import { displayHotkey, hotkeyOf, runCommand } from "../app/hotkeys";
import { Picker } from "../shared/ui/Picker";

export function CommandPalette({ onClose }: { onClose: () => void }) {
  const available = COMMANDS.filter((c) => c.id !== "palette" && (c.when?.() ?? true));
  return (
    <Picker
      placeholder="Type a command…"
      items={(query) => (query ? fuzzysort.go(query, available, { key: "name" }).map((r) => r.obj) : available)}
      keyOf={(command) => command.id}
      render={(command) => (
        <>
          <span>{command.name}</span>
          {hotkeyOf(command) && <kbd>{displayHotkey(hotkeyOf(command))}</kbd>}
        </>
      )}
      onPick={(command) => command && runCommand(command)}
      onClose={onClose}
    />
  );
}
