import { searchFor } from "../search/searchStore";
import { tagMap, useIndex } from "../vault/metadata";
import { Hint } from "./common";

/** Tags with the number of notes using each, parents including their nested tags. */
export function tagTree(tags: Map<string, string[]>): [tag: string, count: number][] {
  const notes = new Map<string, Set<string>>();
  for (const [tag, paths] of tags) {
    const parts = tag.split("/");
    parts.forEach((_, i) => {
      const prefix = parts.slice(0, i + 1).join("/");
      const set = notes.get(prefix) ?? new Set();
      for (const path of paths) set.add(path);
      notes.set(prefix, set);
    });
  }
  const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });
  return [...notes].map(([tag, set]): [string, number] => [tag, set.size]).sort((a, b) => collator.compare(a[0], b[0]));
}

export function TagsPane() {
  useIndex((s) => s.version);
  const tags = tagTree(tagMap());
  if (!tags.length) return <Hint>No tags yet. Write #like-this in a note.</Hint>;
  return (
    <div className="pane-scroll">
      {tags.map(([tag, count]) => (
        <button
          key={tag}
          className="list-item"
          style={{ paddingLeft: 10 + (tag.split("/").length - 1) * 14 }}
          onClick={() => searchFor(`tag:#${tag}`)}
        >
          <span>#{tag.split("/").pop()}</span>
          <span className="count">{count}</span>
        </button>
      ))}
    </div>
  );
}
