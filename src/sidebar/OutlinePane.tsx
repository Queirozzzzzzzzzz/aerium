import { useMemo } from "react";
import { maskCode } from "../markdown/code";
import { findHeadings } from "../markdown/headings";
import { noteMeta } from "../vault/metadata";
import { openFile } from "../workspace/store";
import { Hint, useActiveNote } from "./common";

export function OutlinePane() {
  const { path, content } = useActiveNote();
  // Prefer the text being edited, so the outline follows as you type.
  const headings = useMemo(
    () => (content !== undefined ? findHeadings(content, maskCode(content)) : ((path && noteMeta(path)?.headings) || [])),
    [path, content],
  );
  if (!path) return <Hint>Open a note to see its outline.</Hint>;
  if (!headings.length) return <Hint>This note has no headings.</Hint>;
  const top = Math.min(...headings.map((h) => h.level));
  return (
    <div className="pane-scroll">
      {headings.map((heading) => (
        <button
          key={heading.line}
          className="list-item"
          style={{ paddingLeft: 10 + (heading.level - top) * 14 }}
          onClick={() => openFile(path, { line: heading.line })}
        >
          {heading.text.replace(/[*_`=]|\[\[|\]\]/g, "")}
        </button>
      ))}
    </div>
  );
}
