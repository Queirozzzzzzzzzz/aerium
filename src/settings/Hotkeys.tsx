import { RotateCcw, X } from "lucide-react";
import { useState } from "react";
import { COMMANDS, type Command } from "../app/commands";
import { chordOf, displayHotkey, hotkeyOf } from "../app/hotkeys";
import { updateSettings, useSettings } from "./settingsStore";

function setHotkey(command: Command, chord: string | undefined) {
  const { [command.id]: _, ...others } = useSettings.getState().hotkeys;
  updateSettings({ hotkeys: chord === undefined ? others : { ...others, [command.id]: chord } });
}

export function Hotkeys() {
  const overrides = useSettings((s) => s.hotkeys);
  const [filter, setFilter] = useState("");
  const [recording, setRecording] = useState<string | null>(null);
  const used = Map.groupBy(COMMANDS.filter((c) => hotkeyOf(c)), hotkeyOf);

  return (
    <>
      <input className="input" placeholder="Filter commands…" value={filter} onChange={(e) => setFilter(e.target.value)} />
      {COMMANDS.filter((c) => c.name.toLowerCase().includes(filter.toLowerCase())).map((command) => {
        const chord = hotkeyOf(command);
        const clash = (used.get(chord)?.length ?? 0) > 1;
        return (
          <div key={command.id} className="hotkey-row">
            <span>{command.name}</span>
            <button
              className={`hotkey-recorder ${recording === command.id ? "recording" : ""} ${clash ? "clash" : ""}`}
              title={clash ? "Used by more than one command" : "Click, then press the new shortcut"}
              onClick={() => setRecording(command.id)}
              onBlur={() => setRecording(null)}
              onKeyDown={(e) => {
                if (recording !== command.id) return;
                const next = chordOf(e.nativeEvent);
                if (e.key === "Escape") e.stopPropagation();
                else if (!next) return;
                else setHotkey(command, next);
                e.preventDefault();
                setRecording(null);
              }}
            >
              {recording === command.id ? "Press keys…" : chord ? displayHotkey(chord) : "None"}
            </button>
            <button className="icon-btn" title="Remove shortcut" disabled={!chord} onClick={() => setHotkey(command, "")}>
              <X size={13} />
            </button>
            <button
              className="icon-btn"
              title="Restore default"
              disabled={!(command.id in overrides)}
              onClick={() => setHotkey(command, undefined)}
            >
              <RotateCcw size={13} />
            </button>
          </div>
        );
      })}
    </>
  );
}
