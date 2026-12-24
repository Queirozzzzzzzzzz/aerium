import { useState } from "react";
import { Modal } from "../shared/ui/Modal";
import { Hotkeys } from "./Hotkeys";
import { Appearance, DailyNotes, Editor, FilesAndLinks, Templates, Vaults } from "./sections";
import "./settings.css";

const SECTIONS = {
  Appearance,
  Editor,
  "Files and links": FilesAndLinks,
  "Daily notes": DailyNotes,
  Templates,
  Hotkeys,
  Vault: Vaults,
};

export function SettingsModal({ onClose }: { onClose: () => void }) {
  const [active, setActive] = useState<keyof typeof SECTIONS>("Appearance");
  const Section = SECTIONS[active];
  return (
    <Modal onClose={onClose} className="settings">
      <nav>
        {(Object.keys(SECTIONS) as (keyof typeof SECTIONS)[]).map((name) => (
          <button key={name} className={name === active ? "active" : ""} onClick={() => setActive(name)}>
            {name}
          </button>
        ))}
      </nav>
      <div className="settings-body">
        <h2>{active}</h2>
        <Section />
      </div>
    </Modal>
  );
}
