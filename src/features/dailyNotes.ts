import { ipc } from "../shared/ipc";
import { isMarkdown, join, stem, stripMd } from "../shared/path";
import { toast } from "../shared/ui/overlayStore";
import { refreshVault, useVault } from "../vault/vaultStore";
import { openFile } from "../workspace/store";
import { fillTemplate, formatDate } from "./dates";

export function dailyNotePath(date = new Date()): string {
  const { dailyFolder, dailyFormat } = useVault.getState().data;
  return join(dailyFolder, `${formatDate(dailyFormat || "YYYY-MM-DD", date)}.md`);
}

async function templateContent(path: string): Promise<string> {
  const template = useVault.getState().data.dailyTemplate;
  if (!template) return "";
  const file = isMarkdown(template) ? template : `${stripMd(template)}.md`;
  try {
    return fillTemplate((await ipc.read(file)).replace(/\r\n/g, "\n"), stem(path));
  } catch {
    toast(`Daily note template not found: ${file}`, "error");
    return "";
  }
}

export async function openDailyNote() {
  const path = dailyNotePath();
  if (!useVault.getState().files.has(path)) {
    await ipc.create(path, await templateContent(path));
    await refreshVault();
  }
  openFile(path);
}
