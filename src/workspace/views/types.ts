import type { Tab } from "../layout";

export interface ViewProps {
  tab: Tab;
  /** True when this is the focused tab of the focused pane. */
  focused: boolean;
}
