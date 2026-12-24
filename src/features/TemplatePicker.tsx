import fuzzysort from "fuzzysort";
import { displayName } from "../shared/path";
import { attempt, toast } from "../shared/ui/overlayStore";
import { Picker } from "../shared/ui/Picker";
import { insertTemplate, templateFiles } from "./templates";

export function TemplatePicker({ onClose }: { onClose: () => void }) {
  const templates = templateFiles();
  return (
    <Picker
      placeholder="Choose a template…"
      items={(query) => (query ? fuzzysort.go(query, templates).map((r) => r.target) : templates)}
      keyOf={(path) => path}
      render={(path) => <span>{displayName(path)}</span>}
      onPick={(path) => {
        if (path) void attempt(() => insertTemplate(path));
        else if (!templates.length) toast("Set a templates folder in Settings and add a note to it.");
      }}
      onClose={onClose}
    />
  );
}
