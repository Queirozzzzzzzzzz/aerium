/** Read-only views for attachments. */
import { ExternalLink, FileQuestion, FileType } from "lucide-react";
import { canExtract } from "../../extract";
import { assetUrl, ipc } from "../../shared/ipc";
import { basename, extname } from "../../shared/path";
import { attempt } from "../../shared/ui/overlayStore";
import { extractToText } from "../../vault/fileActions";
import { useVault } from "../../vault/vaultStore";
import type { ViewProps } from "./types";

/** Cache-busting URL, so an image edited elsewhere is reloaded. */
function useFileUrl(path: string) {
  const mtime = useVault((s) => s.files.get(path)?.mtime ?? 0);
  return assetUrl(path, mtime);
}

export function ImageView({ tab }: ViewProps) {
  const url = useFileUrl(tab.view.path!);
  return (
    <div className="media-view">
      <img src={url} alt={basename(tab.view.path!)} />
    </div>
  );
}

export function PdfView({ tab }: ViewProps) {
  const url = useFileUrl(tab.view.path!);
  return <iframe className="pdf-view" src={url} title={basename(tab.view.path!)} />;
}

export function MediaView({ tab }: ViewProps) {
  const path = tab.view.path!;
  const url = useFileUrl(path);
  const video = ["mp4", "webm", "ogv", "mov"].includes(extname(path));
  return <div className="media-view">{video ? <video src={url} controls /> : <audio src={url} controls />}</div>;
}

export function OtherFileView({ tab }: ViewProps) {
  const path = tab.view.path!;
  return (
    <div className="view-placeholder">
      <FileQuestion size={40} />
      <p>Aerium cannot display “{basename(path)}”.</p>
      <button className="btn" onClick={() => attempt(() => ipc.openExternally(path))}>
        <ExternalLink size={15} /> Open in default app
      </button>
      {canExtract(extname(path)) && (
        <button className="btn" onClick={() => attempt(() => extractToText(path))}>
          <FileType size={15} /> Extract text to .txt
        </button>
      )}
    </div>
  );
}
