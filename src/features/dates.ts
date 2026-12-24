/** Date formatting with the Moment-style tokens Obsidian uses. */
import dayjs from "dayjs";
import advancedFormat from "dayjs/plugin/advancedFormat";
import weekOfYear from "dayjs/plugin/weekOfYear";

dayjs.extend(advancedFormat);
dayjs.extend(weekOfYear);

export const formatDate = (format: string, date = new Date()) => dayjs(date).format(format);

/** Fills `{{title}}`, `{{date}}`, `{{time}}` and `{{date:FORMAT}}`. */
export function fillTemplate(template: string, title: string, date = new Date()): string {
  return template.replace(/\{\{\s*(title|date|time)\s*(?::([^{}]+))?\}\}/gi, (_, name: string, format?: string) => {
    if (name.toLowerCase() === "title") return title;
    return formatDate(format ?? (name.toLowerCase() === "date" ? "YYYY-MM-DD" : "HH:mm"), date);
  });
}
