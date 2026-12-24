import { useEffect, useRef } from "react";
import { useIndex } from "../vault/metadata";
import { handleMarkdownClick } from "./interactions";
import { renderMarkdown } from "./renderer";

export function ReadingView({ content, path, onToggleTask }: {
  content: string;
  path: string;
  onToggleTask: (line: number) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  // Re-render when the file list changes, since link targets may now resolve.
  const version = useIndex((s) => s.version);

  useEffect(() => renderMarkdown(ref.current!, content, path), [content, path, version]);

  return (
    <div
      ref={ref}
      className="markdown-body"
      onClick={(event) => {
        const box = event.target as HTMLElement;
        if (box.matches(".task-box")) {
          event.preventDefault();
          onToggleTask(Number(box.dataset.line));
        } else handleMarkdownClick(event.nativeEvent, path);
      }}
      onAuxClick={(event) => event.button === 1 && handleMarkdownClick(event.nativeEvent, path)}
    />
  );
}
