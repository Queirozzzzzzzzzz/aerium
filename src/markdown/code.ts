/**
 * Blanks out code blocks, code spans, `%%comments%%` and frontmatter while keeping
 * every offset and line break, so later scans ignore them.
 */
const SKIPPED =
  /^\uFEFF?---\r?\n[\s\S]*?\r?\n(?:---|\.\.\.)[ \t]*(?=\r?\n|$)|^([ \t]*)(`{3,}|~{3,})[\s\S]*?(?:^[ \t]*\2[`~]*[ \t]*$|(?![\s\S]))|(`+)(?:(?!\3)[^\n])+\3|%%[\s\S]*?%%/gm;

export function maskCode(text: string): string {
  // The frontmatter alternative is only valid at the very start of the document.
  return text.replace(SKIPPED, (match, _indent, _fence, _ticks, offset: number) => {
    if (match.replace(/^\uFEFF/, "").startsWith("---") && offset > 0) return match;
    return match.replace(/[^\n\r]/g, " ");
  });
}
