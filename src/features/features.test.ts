import { expect, it } from "vitest";
import { fillTemplate } from "./dates";

it("fills template variables with Moment-style formats", () => {
  const date = new Date(2026, 11, 24, 9, 5);
  expect(fillTemplate("# {{title}} {{date}} {{time}} {{date:dddd, MMMM Do}} {{unknown}}", "Note", date)).toBe(
    "# Note 2026-12-24 09:05 Thursday, December 24th {{unknown}}",
  );
});
