import { getCurrentWindow } from "@tauri-apps/api/window";
import { createRoot } from "react-dom/client";
import { App } from "./app/App";
import { installHotkeys } from "./app/hotkeys";
import { flushSettings, loadSettings, useSettings } from "./settings/settingsStore";
import { watchTheme } from "./settings/theme";
import { refuseStrayFileDrops } from "./shared/drag";
import { flushAll } from "./shared/events";
import { attempt } from "./shared/ui/overlayStore";
import "./vault/metadata";
import { openVault, watchVaultChanges } from "./vault/vaultStore";
import "./styles/tokens.css";
import "./styles/base.css";
import "./styles/shell.css";
import "./styles/overlays.css";
import "./styles/aero/index.css";

/** Saves pending edits when the window loses focus or closes. */
function saveOnExit() {
  window.addEventListener("blur", () => void flushAll());
  void getCurrentWindow().onCloseRequested(async () => {
    flushSettings();
    // Never let a failed save keep the window from closing for good.
    await Promise.race([flushAll(), new Promise((resolve) => setTimeout(resolve, 3000))]);
  });
}

async function start() {
  await loadSettings();
  watchTheme();
  watchVaultChanges();
  saveOnExit();
  installHotkeys();
  refuseStrayFileDrops();
  createRoot(document.getElementById("root")!).render(<App />);

  const { reopenLastVault, recentVaults } = useSettings.getState();
  if (reopenLastVault && recentVaults[0]) await attempt(() => openVault(recentVaults[0]!.root));
}

void start();
