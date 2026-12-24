/** Small pieces shared by the sidebar panes. */
import { ChevronRight } from "lucide-react";
import { useState, type ReactNode } from "react";
import { useDocuments } from "../vault/documents";
import { useIndex } from "../vault/metadata";
import { isMarkdown } from "../shared/path";
import { useActiveFile } from "../workspace/store";
import "./panes.css";

export function Section({ title, count, initiallyOpen = true, onOpen, children }: {
  title: string;
  count?: number;
  initiallyOpen?: boolean;
  onOpen?: (open: boolean) => void;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(initiallyOpen);
  return (
    <section>
      <button
        className="section-title"
        aria-expanded={open}
        onClick={() => {
          setOpen(!open);
          onOpen?.(!open);
        }}
      >
        <ChevronRight size={13} className={open ? "down" : ""} />
        <span>{title}</span>
        {count !== undefined && <span className="count">{count}</span>}
      </button>
      {open && children}
    </section>
  );
}

export const Hint = ({ children }: { children: ReactNode }) => <p className="empty-hint">{children}</p>;

/** The active note and its current text (if loaded); `version` tracks the index. */
export function useActiveNote() {
  const active = useActiveFile();
  const path = active && isMarkdown(active) ? active : null;
  const content = useDocuments((s) => (path ? s[path]?.content : undefined));
  const version = useIndex((s) => s.version);
  return { path, content, version };
}
