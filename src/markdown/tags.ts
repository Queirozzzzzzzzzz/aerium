/** `#tags`, following Obsidian's rules: they need at least one non-digit. */
export const TAG_PATTERN = /(?<=^|\s)#([\p{L}\p{N}\p{M}\p{Extended_Pictographic}_\-/]+)/gu;

export const isTag = (name: string) => !/^[\d/]*$/.test(name);

export interface TagRef {
  tag: string;
  line: number;
}

export function findTags(maskedText: string): TagRef[] {
  return maskedText.split("\n").flatMap((content, line) =>
    [...content.matchAll(TAG_PATTERN)].filter((m) => isTag(m[1]!)).map((m) => ({ tag: m[1]!, line })),
  );
}
