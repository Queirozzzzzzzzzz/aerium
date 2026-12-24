import { useSettings, type Settings } from "./settingsStore";

const systemDark = window.matchMedia("(prefers-color-scheme: dark)");

function apply({ theme, aero, accentHue, fontSize }: Settings) {
  const root = document.documentElement;
  const dark = theme === "dark" || (theme === "system" && systemDark.matches);
  root.dataset.theme = dark ? "dark" : "light";
  root.dataset.skin = aero ? "aero" : "default";
  root.style.setProperty("--hue", String(accentHue));
  root.style.setProperty("--font-size", `${fontSize}px`);
}

/** Keeps the document's theme in step with the settings and the OS. */
export function watchTheme() {
  apply(useSettings.getState());
  useSettings.subscribe(apply);
  systemDark.addEventListener("change", () => apply(useSettings.getState()));
}
