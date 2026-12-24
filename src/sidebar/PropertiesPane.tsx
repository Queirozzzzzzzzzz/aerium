import { searchFor } from "../search/searchStore";
import { allNotes, useIndex } from "../vault/metadata";
import { Hint } from "./common";

/** Every property name used in the vault. */
export function PropertiesPane() {
  useIndex((s) => s.version);
  const counts = new Map<string, number>();
  for (const [, meta] of allNotes()) {
    for (const name of Object.keys(meta.properties)) counts.set(name, (counts.get(name) ?? 0) + 1);
  }
  if (!counts.size) return <Hint>No properties yet. Add frontmatter to a note.</Hint>;
  return (
    <div className="pane-scroll">
      {[...counts]
        .sort((a, b) => a[0].localeCompare(b[0]))
        .map(([name, count]) => (
          <button key={name} className="list-item" onClick={() => searchFor(`[${name}]`)}>
            <span>{name}</span>
            <span className="count">{count}</span>
          </button>
        ))}
    </div>
  );
}
