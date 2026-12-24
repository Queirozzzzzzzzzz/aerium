import { updateVaultData, useVault } from "../vault/vaultStore";
import type { Bookmark } from "../vault/vaultData";

const same = (a: Bookmark, b: Bookmark) => a.type === b.type && a.value === b.value;

export const isBookmarked = (bookmark: Bookmark) => useVault.getState().data.bookmarks.some((b) => same(b, bookmark));

export function toggleBookmark(bookmark: Bookmark) {
  const current = useVault.getState().data.bookmarks;
  updateVaultData({
    bookmarks: isBookmarked(bookmark) ? current.filter((b) => !same(b, bookmark)) : [...current, bookmark],
  });
}
