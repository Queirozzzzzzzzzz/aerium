import { create } from "zustand";
import { updateSettings } from "../settings/settingsStore";

export const useSearch = create(() => ({ query: "", caseSensitive: false }));

/** Shows the search pane with `query` filled in. */
export function searchFor(query: string) {
  useSearch.setState({ query });
  updateSettings({ leftOpen: true, leftPane: "search" });
}
