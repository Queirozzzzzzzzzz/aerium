import { open } from "@tauri-apps/plugin-dialog";
import { FolderOpen, FolderPlus, Vault, X } from "lucide-react";
import icon from "../assets/icon.svg";
import { updateSettings, useSettings } from "../settings/settingsStore";
import { ipc } from "../shared/ipc";
import { attempt, promptText } from "../shared/ui/overlayStore";
import { validateName } from "./fileActions";
import { openVault } from "./vaultStore";
import "./vaultPicker.css";

export async function openWithReopen(path: string) {
  await openVault(path);
  updateSettings({ reopenLastVault: true });
}

async function chooseVault(onDone?: () => void) {
  const path = await open({ directory: true, title: "Open folder as vault" });
  if (path) {
    await attempt(() => openWithReopen(path));
    onDone?.();
  }
}

async function newVault(onDone?: () => void) {
  const name = await promptText("Name your new vault", "My vault", validateName);
  if (!name) return;
  const parent = await open({ directory: true, title: "Choose where to create the vault" });
  if (!parent) return;
  await attempt(async () => openWithReopen(await ipc.createVault(parent, name)));
  onDone?.();
}

export function VaultPicker({ onDone }: { onDone?: () => void }) {
  const recent = useSettings((s) => s.recentVaults);
  const forget = (root: string) => updateSettings({ recentVaults: recent.filter((v) => v.root !== root) });

  return (
    <div className="vault-picker">
      <header>
        <img src={icon} alt="" />
        <h1>Aerium</h1>
        <p>Your notes, as plain Markdown files in a folder you choose.</p>
      </header>
      <div className="vault-actions">
        <button className="btn btn-primary" onClick={() => chooseVault(onDone)}>
          <FolderOpen size={16} /> Open folder as vault
        </button>
        <button className="btn" onClick={() => newVault(onDone)}>
          <FolderPlus size={16} /> Create new vault
        </button>
      </div>
      {recent.length > 0 && (
        <ul className="vault-recent">
          {recent.map((vault) => (
            <li key={vault.root}>
              <button
                onClick={async () => {
                  await attempt(() => openWithReopen(vault.root));
                  onDone?.();
                }}
              >
                <Vault size={17} />
                <span>
                  <strong>{vault.name}</strong>
                  <small>{vault.root}</small>
                </span>
              </button>
              <button className="icon-btn" title="Remove from list" onClick={() => forget(vault.root)}>
                <X size={14} />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
