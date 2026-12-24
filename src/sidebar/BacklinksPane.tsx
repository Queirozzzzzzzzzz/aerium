import { Link2 } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Highlight } from "../search/Highlight";
import { escapeRegex } from "../search/queryParser";
import { ipc } from "../shared/ipc";
import { displayName, stem } from "../shared/path";
import { attempt } from "../shared/ui/overlayStore";
import { updateFile } from "../vault/documents";
import { backlinkMap, noteMeta, resolver, type Backlink } from "../vault/metadata";
import { useVault } from "../vault/vaultStore";
import { openFile, targetFor } from "../workspace/store";
import { Hint, Section, useActiveNote } from "./common";
import { findMention, linkMention } from "./mentions";

interface Mention {
  source: string;
  line: number;
  text: string;
}

function FileHeader({ path }: { path: string }) {
  return (
    <button className="list-item group" title={path} onClick={(e) => openFile(path, { target: targetFor(e) })}>
      <strong>{displayName(path)}</strong>
    </button>
  );
}

function LinkedMentions({ backlinks }: { backlinks: Backlink[] }) {
  const sources = Map.groupBy(backlinks, (b) => b.source);
  if (!backlinks.length) return <Hint>No other note links here.</Hint>;
  return (
    <>
      {[...sources].map(([source, links]) => (
        <div key={source}>
          <FileHeader path={source} />
          {links.map(({ link }) => (
            <button
              key={link.from}
              className="list-item match"
              onClick={(e) => openFile(source, { target: targetFor(e), line: link.line })}
            >
              {link.context}
            </button>
          ))}
        </div>
      ))}
    </>
  );
}

/** Notes that name this one without linking to it. */
function UnlinkedMentions({ path, version }: { path: string; version: number }) {
  const [mentions, setMentions] = useState<Mention[] | null>(null);
  const names = useMemo(() => [stem(path), ...(noteMeta(path)?.aliases ?? [])].filter((n) => n.length > 1), [path, version]);

  useEffect(() => {
    let current = true;
    const files = [...useVault.getState().files.values()]
      .filter((e) => !e.isDir && e.path !== path && e.path.endsWith(".md"))
      .map((e) => e.path);
    const pattern = names.map(escapeRegex).join("|");
    void attempt(async () => {
      const results = pattern ? await ipc.search(files, { include: [pattern], exclude: [], caseSensitive: false }) : [];
      if (!current) return;
      setMentions(
        results.flatMap((r) =>
          r.matches.filter((m) => findMention(m.text, names)).map((m) => ({ source: r.path, line: m.line, text: m.text })),
        ),
      );
    });
    return () => {
      current = false;
    };
  }, [path, names, version]);

  if (!mentions) return <Hint>Searching…</Hint>;
  if (!mentions.length) return <Hint>No unlinked mentions.</Hint>;

  const link = ({ source, line }: Mention) =>
    attempt(() => updateFile(source, (content) => linkMention(content, line, names, resolver().linkText(path))));

  return (
    <>
      {[...Map.groupBy(mentions, (m) => m.source)].map(([source, found]) => (
        <div key={source}>
          <FileHeader path={source} />
          {found.map((mention) => (
            <div key={mention.line} className="mention">
              <button className="list-item match" onClick={() => openFile(source, { line: mention.line })}>
                <Highlight text={mention.text} patterns={names.map(escapeRegex)} />
              </button>
              <button className="icon-btn" title="Turn into a link" onClick={() => link(mention)}>
                <Link2 size={14} />
              </button>
            </div>
          ))}
        </div>
      ))}
    </>
  );
}

export function BacklinksPane() {
  const { path, version } = useActiveNote();
  const [showUnlinked, setShowUnlinked] = useState(false);
  if (!path) return <Hint>Open a note to see its backlinks.</Hint>;
  const backlinks = backlinkMap().get(path) ?? [];
  return (
    <div className="pane-scroll">
      <Section title="Linked mentions" count={backlinks.length}>
        <LinkedMentions backlinks={backlinks} />
      </Section>
      <Section title="Unlinked mentions" initiallyOpen={false} onOpen={setShowUnlinked}>
        {showUnlinked && <UnlinkedMentions key={path} path={path} version={version} />}
      </Section>
    </div>
  );
}
