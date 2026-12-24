import { useMemo } from "react";
import { readFrontmatter } from "../markdown/frontmatter";
import { isMarkdown } from "../shared/path";
import { useDocuments } from "../vault/documents";
import { backlinkMap, useIndex } from "../vault/metadata";
import { useActiveFile } from "../workspace/store";

export function StatusBar() {
  const active = useActiveFile();
  const path = active && isMarkdown(active) ? active : null;
  const doc = useDocuments((s) => (path ? s[path] : undefined));
  const version = useIndex((s) => s.version);
  const indexing = useIndex((s) => s.indexing);
  const backlinks = useMemo(() => (path ? (backlinkMap().get(path)?.length ?? 0) : 0), [path, version]);
  const counts = useMemo(() => {
    if (!doc) return null;
    const body = doc.content.slice(readFrontmatter(doc.content).bodyStart);
    return { words: body.match(/[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*/gu)?.length ?? 0, characters: body.length };
  }, [doc?.content]);

  return (
    <footer className="statusbar">
      {indexing && <span>Indexing…</span>}
      {path && counts && (
        <>
          <span>{backlinks} backlinks</span>
          <span>{counts.words} words</span>
          <span>{counts.characters} characters</span>
          <span>{doc!.conflict ? "Not saved: conflict" : doc!.dirty ? "Saving…" : "Saved"}</span>
        </>
      )}
    </footer>
  );
}
