import { showModal } from "../app/uiStore";
import { dailyNotePath } from "../features/dailyNotes";
import { ipc } from "../shared/ipc";
import { attempt } from "../shared/ui/overlayStore";
import { updateVaultData, useVault } from "../vault/vaultStore";
import { Row, Select, Text, Toggle } from "./fields";
import { updateSettings, useSettings } from "./settingsStore";

export function Appearance() {
  const s = useSettings();
  return (
    <>
      <Select
        label="Theme"
        value={s.theme}
        options={{ system: "Match the system", light: "Light sky", dark: "Deep ocean" }}
        onChange={(theme) => updateSettings({ theme })}
      />
      <Toggle
        label="Windows 7 Aero"
        hint="Glass frame, colourful icons and classic controls"
        value={s.aero}
        onChange={(aero) => updateSettings({ aero })}
      />
      <Row label="Accent colour">
        <input
          type="range"
          className="hue"
          min={140}
          max={250}
          value={s.accentHue}
          onChange={(e) => updateSettings({ accentHue: Number(e.target.value) })}
        />
      </Row>
      <Row label="Text size" hint={`${s.fontSize}px`}>
        <input type="range" min={13} max={22} value={s.fontSize} onChange={(e) => updateSettings({ fontSize: Number(e.target.value) })} />
      </Row>
      <Toggle label="Readable line width" value={s.readableWidth} onChange={(readableWidth) => updateSettings({ readableWidth })} />
    </>
  );
}

export function Editor() {
  const s = useSettings();
  return (
    <>
      <Select
        label="Default view for notes"
        value={s.defaultMode}
        options={{ live: "Live preview", source: "Source", reading: "Reading" }}
        onChange={(defaultMode) => updateSettings({ defaultMode })}
      />
      <Toggle label="Spell check" value={s.spellcheck} onChange={(spellcheck) => updateSettings({ spellcheck })} />
      <Toggle label="Line numbers" value={s.lineNumbers} onChange={(lineNumbers) => updateSettings({ lineNumbers })} />
    </>
  );
}

export function FilesAndLinks() {
  const data = useVault((s) => s.data);
  const confirmDelete = useSettings((s) => s.confirmDelete);
  const location = data.newNoteBesideCurrent ? "current" : "folder";
  return (
    <>
      <Select
        label="Where new notes go"
        value={location}
        options={{ folder: "In a chosen folder", current: "Beside the current note" }}
        onChange={(v) => updateVaultData({ newNoteBesideCurrent: v === "current" })}
      />
      {location === "folder" && (
        <Text label="New note folder" placeholder="Vault root" value={data.newNoteFolder} onChange={(newNoteFolder) => updateVaultData({ newNoteFolder })} />
      )}
      <Text
        label="Attachment folder"
        hint="/ for the vault root, ./ beside the note"
        value={data.attachmentFolder}
        onChange={(attachmentFolder) => updateVaultData({ attachmentFolder })}
      />
      <Toggle
        label="Update links on rename"
        value={data.updateLinksOnRename}
        onChange={(updateLinksOnRename) => updateVaultData({ updateLinksOnRename })}
      />
      <Toggle label="Confirm before deleting" value={confirmDelete} onChange={(v) => updateSettings({ confirmDelete: v })} />
    </>
  );
}

function preview(): string {
  try {
    return dailyNotePath();
  } catch {
    return "Invalid format";
  }
}

export function DailyNotes() {
  const data = useVault((s) => s.data);
  return (
    <>
      <Text label="Folder" placeholder="Vault root" value={data.dailyFolder} onChange={(dailyFolder) => updateVaultData({ dailyFolder })} />
      <Text label="Date format" hint={`Today: ${preview()}`} value={data.dailyFormat} onChange={(dailyFormat) => updateVaultData({ dailyFormat })} />
      <Text label="Template file" placeholder="None" value={data.dailyTemplate} onChange={(dailyTemplate) => updateVaultData({ dailyTemplate })} />
    </>
  );
}

export function Templates() {
  const folder = useVault((s) => s.data.templatesFolder);
  return (
    <>
      <Text label="Templates folder" value={folder} onChange={(templatesFolder) => updateVaultData({ templatesFolder })} />
      <p className="setting-note">
        Templates may use {"{{title}}"}, {"{{date}}"}, {"{{time}}"} and custom formats such as {"{{date:dddd, D MMMM}}"}.
      </p>
    </>
  );
}

export function Vaults() {
  const info = useVault((s) => s.info);
  const reopen = useSettings((s) => s.reopenLastVault);
  return (
    <>
      <Row label="Current vault" hint={info?.root}>
        <button type="button" className="btn" onClick={() => attempt(() => ipc.reveal(""))}>
          Show in file manager
        </button>
      </Row>
      <Row label="Open or create another vault">
        <button type="button" className="btn" onClick={() => showModal("vaults")}>
          Switch vault
        </button>
      </Row>
      <Toggle label="Reopen the last vault on start" value={reopen} onChange={(v) => updateSettings({ reopenLastVault: v })} />
      <p className="setting-note">
        Aerium keeps its own settings in your app data folder. An existing .obsidian folder is read for defaults and never
        modified.
      </p>
    </>
  );
}
