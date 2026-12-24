import type { ReactNode } from "react";

/** `text` with every match of the patterns marked. */
export function Highlight({ text, patterns, caseSensitive = false }: {
  text: string;
  patterns: string[];
  caseSensitive?: boolean;
}) {
  if (!patterns.length) return <>{text}</>;
  let regex: RegExp;
  try {
    regex = new RegExp(patterns.join("|"), caseSensitive ? "g" : "gi");
  } catch {
    // Valid in Rust's regex syntax but not in JavaScript's.
    return <>{text}</>;
  }
  const parts: ReactNode[] = [];
  let last = 0;
  for (const match of text.matchAll(regex)) {
    if (!match[0]) continue;
    parts.push(text.slice(last, match.index), <mark key={match.index}>{match[0]}</mark>);
    last = match.index + match[0].length;
  }
  parts.push(text.slice(last));
  return <>{parts}</>;
}
