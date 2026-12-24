/** A JSON document in the app data directory, saved shortly after each change. */
import { debounce, type Debounced } from "./debounce";
import { ipc } from "./ipc";
import { toast } from "./ui/overlayStore";

export async function loadJson<T extends object>(name: string, defaults: T): Promise<T> {
  try {
    const text = await ipc.readConfig(name);
    return text ? { ...defaults, ...(JSON.parse(text) as Partial<T>) } : defaults;
  } catch (error) {
    toast(`Could not load ${name}: ${error}`, "error");
    return defaults;
  }
}

export function jsonSaver(name: () => string | null, data: () => unknown): Debounced {
  return debounce(() => {
    const target = name();
    if (target) {
      ipc.writeConfig(target, JSON.stringify(data())).catch((e) => toast(`Could not save settings: ${e}`, "error"));
    }
  }, 500);
}
