import { listen } from "@tauri-apps/api/event";
import { create } from "zustand";
import { debounce } from "../shared/debounce";
import { emit, flushAll, onFlush } from "../shared/events";
import { ipc, type FileEntry, type VaultInfo } from "../shared/ipc";
import { jsonSaver, loadJson } from "../shared/persisted";
import { updateSettings, useSettings } from "../settings/settingsStore";
import { toast } from "../shared/ui/overlayStore";
import { importObsidianSettings } from "./obsidianConfig";
import { DEFAULT_VAULT_DATA, vaultId, type VaultData } from "./vaultData";

interface VaultState {
  info: VaultInfo | null;
  files: ReadonlyMap<string, FileEntry>;
  data: VaultData;
}

export const useVault = create<VaultState>(() => ({ info: null, files: new Map(), data: DEFAULT_VAULT_DATA }));

const dataName = () => {
  const { info } = useVault.getState();
  return info ? `vault-${vaultId(info.root)}` : null;
};
const save = jsonSaver(dataName, () => useVault.getState().data);
onFlush(async () => save.flush());

export function updateVaultData(patch: Partial<VaultData>) {
  useVault.setState((s) => ({ data: { ...s.data, ...patch } }));
  save();
}

let refreshing: Promise<void> | null = null;
let refreshAgain = false;

async function reload() {
  const previous = useVault.getState().files;
  const entries = await ipc.list();
  const files = new Map(entries.map((entry) => [entry.path, entry]));
  const changed = entries
    .filter((e) => {
      const old = previous.get(e.path);
      return !e.isDir && (!old || old.mtime !== e.mtime || old.size !== e.size);
    })
    .map((e) => e.path);
  const removed = [...previous.keys()].filter((path) => !files.has(path));
  const added = entries.some((e) => !previous.has(e.path));
  if (!changed.length && !removed.length && !added) return;
  useVault.setState({ files });
  emit("changed", { changed, removed });
}

/** Re-reads the file list. Calls that arrive while one is running are coalesced. */
export function refreshVault(): Promise<void> {
  if (refreshing) {
    refreshAgain = true;
    return refreshing;
  }
  refreshing = (async () => {
    try {
      do {
        refreshAgain = false;
        await reload();
      } while (refreshAgain);
    } finally {
      refreshing = null;
    }
  })();
  return refreshing;
}

export async function openVault(path: string) {
  await flushAll();
  await refreshing;
  const info = await ipc.openVault(path);
  useVault.setState({ info: null, files: new Map(), data: DEFAULT_VAULT_DATA });

  const name = `vault-${vaultId(info.root)}`;
  const isNew = (await ipc.readConfig(name)) === null;
  const defaults = isNew ? { ...DEFAULT_VAULT_DATA, ...(await importObsidianSettings()) } : DEFAULT_VAULT_DATA;
  const data = await loadJson(name, defaults);
  useVault.setState({ info, data });
  await refreshVault();
  if (isNew) save();

  const others = useSettings.getState().recentVaults.filter((v) => v.root !== info.root);
  updateSettings({ recentVaults: [info, ...others].slice(0, 12) });
}

export async function closeVault() {
  await flushAll();
  useVault.setState({ info: null, files: new Map(), data: DEFAULT_VAULT_DATA });
  updateSettings({ reopenLastVault: false });
}

const refreshSoon = debounce(() => {
  refreshVault().catch((e) => toast(`Could not refresh the vault: ${e}`, "error"));
}, 150);

export function watchVaultChanges() {
  void listen<{ vault: string }>("vault-changed", (event) => {
    if (event.payload.vault === useVault.getState().info?.root) refreshSoon();
  });
}
