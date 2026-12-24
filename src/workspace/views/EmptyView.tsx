import { FilePlus } from "lucide-react";
import { attempt } from "../../shared/ui/overlayStore";
import { createNote } from "../../vault/fileActions";
import { openFile } from "../store";
import icon from "../../assets/icon.svg";

export function EmptyView() {
  return (
    <div className="view-placeholder">
      <img src={icon} alt="" />
      <p>A clear sky. Open a note from the explorer, or start a new one.</p>
      <button className="btn btn-primary" onClick={() => attempt(async () => openFile(await createNote("")))}>
        <FilePlus size={15} /> New note
      </button>
    </div>
  );
}
