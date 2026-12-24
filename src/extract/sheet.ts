/** Spreadsheet rows as tab-separated text. */
export function sheetText(name: string, rows: string[][]): string {
  const lines = rows.map((cells) =>
    Array.from(cells, (cell) => (cell ?? "").replace(/[\t\r\n]+/g, " ")).join("\t").trimEnd(),
  );
  return `${name}\n${lines.join("\n")}`;
}

/** Excel's day count as `2026-03-01`, `14:30:00` or both. */
export function serialDate(serial: number, date1904: boolean): string {
  const epoch = date1904 ? Date.UTC(1904, 0, 1) : Date.UTC(1899, 11, 30);
  const iso = new Date(epoch + Math.round(serial * 86_400) * 1000).toISOString();
  if (serial < 1) return iso.slice(11, 19);
  return Number.isInteger(serial) ? iso.slice(0, 10) : `${iso.slice(0, 10)} ${iso.slice(11, 19)}`;
}

/** Whether a number format shows a date or time. Quoted text and `[Red]` do not count. */
export const isDateFormat = (id: number, code = "") =>
  (id >= 14 && id <= 22) || (id >= 45 && id <= 47) || /[ymdhs]/i.test(code.replace(/"[^"]*"|\[[^\]]*\]|\\./g, ""));
