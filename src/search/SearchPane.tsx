import { useVirtualizer } from "@tanstack/react-virtual";
import { BookmarkPlus, CaseSensitive } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { toggleBookmark } from "../features/bookmarks";
import type { SearchResult } from "../shared/ipc";
import { displayName, dirname } from "../shared/path";
import { useIndex } from "../vault/metadata";
import { openFile, targetFor } from "../workspace/store";
import { Highlight } from "./Highlight";
import { parseQuery } from "./queryParser";
import { runSearch } from "./runSearch";
import { useSearch } from "./searchStore";

type Row = { path: string; count: number } | { path: string; line: number; text: string };

export function SearchPane() {
  const { query, caseSensitive } = useSearch();
  const version = useIndex((s) => s.version);
  const [results, setResults] = useState<SearchResult[]>([]);
  const [error, setError] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const scroller = useRef<HTMLDivElement>(null);

  useEffect(() => input.current?.focus(), []);

  useEffect(() => {
    let current = true;
    const timer = setTimeout(() => {
      runSearch(query, caseSensitive).then(
        (found) => current && (setResults(found), setError("")),
        (failure) => current && (setResults([]), setError(String(failure))),
      );
    }, 200);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [query, caseSensitive, version]);

  const patterns = useMemo(() => parseQuery(query).include, [query]);
  const rows = useMemo<Row[]>(
    () => results.flatMap((r) => [{ path: r.path, count: r.matches.length }, ...r.matches.map((m) => ({ path: r.path, ...m }))]),
    [results],
  );
  const virtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement: () => scroller.current,
    estimateSize: () => 30,
    overscan: 8,
  });

  return (
    <div className="pane">
      <div className="search-box">
        <input
          ref={input}
          className="input"
          placeholder="Search… (tag: path: file:)"
          value={query}
          spellCheck={false}
          onChange={(e) => useSearch.setState({ query: e.target.value })}
        />
        <button
          className={`icon-btn ${caseSensitive ? "active" : ""}`}
          title="Match case"
          onClick={() => useSearch.setState({ caseSensitive: !caseSensitive })}
        >
          <CaseSensitive size={16} />
        </button>
        <button
          className="icon-btn"
          title="Bookmark this search"
          disabled={!query.trim()}
          onClick={() => toggleBookmark({ type: "search", value: query.trim() })}
        >
          <BookmarkPlus size={15} />
        </button>
      </div>
      {query.trim() && <div className="pane-count">{error || `${results.length} files`}</div>}
      <div ref={scroller} className="pane-scroll">
        <div style={{ height: virtualizer.getTotalSize(), position: "relative" }}>
          {virtualizer.getVirtualItems().map((item) => {
            const row = rows[item.index]!;
            return (
              <div
                key={item.key}
                data-index={item.index}
                ref={virtualizer.measureElement}
                style={{ position: "absolute", top: 0, width: "100%", transform: `translateY(${item.start}px)` }}
              >
                {"count" in row ? (
                  <button className="list-item group" title={row.path} onClick={(e) => openFile(row.path, { target: targetFor(e) })}>
                    <strong>
                      <Highlight text={displayName(row.path)} patterns={patterns} caseSensitive={caseSensitive} />
                    </strong>
                    <small>{dirname(row.path)}</small>
                    {row.count > 0 && <span className="count">{row.count}</span>}
                  </button>
                ) : (
                  <button className="list-item match" onClick={(e) => openFile(row.path, { target: targetFor(e), line: row.line })}>
                    <Highlight text={row.text} patterns={patterns} caseSensitive={caseSensitive} />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
