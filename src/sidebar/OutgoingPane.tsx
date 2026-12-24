import { FilePlus2 } from "lucide-react";
import { openLink } from "../markdown/openLink";
import { dirname, displayName } from "../shared/path";
import { noteMeta, resolver } from "../vault/metadata";
import { targetFor } from "../workspace/store";
import { Hint, Section, useActiveNote } from "./common";

export function OutgoingPane() {
  const { path } = useActiveNote();
  if (!path) return <Hint>Open a note to see its links.</Hint>;

  const resolved = new Set<string>();
  const unresolved = new Set<string>();
  for (const link of noteMeta(path)?.links ?? []) {
    if (!link.target) continue;
    const target = resolver().resolve(link.target, path);
    if (target) resolved.add(target);
    else unresolved.add(link.target);
  }

  return (
    <div className="pane-scroll">
      <Section title="Links" count={resolved.size}>
        {[...resolved].map((target) => (
          <button key={target} className="list-item group" title={target} onClick={(e) => openLink(target, "", path, targetFor(e))}>
            <strong>{displayName(target)}</strong>
            <small>{dirname(target)}</small>
          </button>
        ))}
        {!resolved.size && <Hint>No links.</Hint>}
      </Section>
      {unresolved.size > 0 && (
        <Section title="Not yet created" count={unresolved.size}>
          {[...unresolved].map((target) => (
            <button key={target} className="list-item" title="Create this note" onClick={(e) => openLink(target, "", path, targetFor(e))}>
              <FilePlus2 size={13} /> {target}
            </button>
          ))}
        </Section>
      )}
    </div>
  );
}
