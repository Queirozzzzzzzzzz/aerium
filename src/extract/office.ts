/** Word, PowerPoint, Excel, OpenDocument and EPUB, all zip archives of XML. */
import { htmlText, decodeText } from "./html";
import { isDateFormat, serialDate, sheetText } from "./sheet";
import { all, attribute, parseXml, relationships, resolvePart, unzip, type Archive } from "./zip";

const children = (node: Node, render: (child: Node) => string) => Array.from(node.childNodes, render).join("");

/** A table cell stays on one line, followed by a tab. */
const cell = (text: string) => `${text.trim().replace(/\n+/g, " ")}\t`;
const row = (text: string) => `${text.replace(/\t$/, "")}\n`;

/** Word and PowerPoint share their names for paragraphs, runs and tables. */
function ooxml(node: Node): string {
  if (node.nodeType !== Node.ELEMENT_NODE) return "";
  const element = node as Element;
  switch (element.localName) {
    case "t":
      return element.textContent ?? "";
    case "tab":
      return "\t";
    case "br":
    case "cr":
      return "\n";
    case "pPr": // tab stop definitions, not tabs
    case "rPr":
    case "Fallback": // repeats the text of a shape for older programs
      return "";
    case "p":
      return `${children(element, ooxml)}\n`;
    case "tc":
      return cell(children(element, ooxml));
    case "tr":
      return row(children(element, ooxml));
    default:
      return children(element, ooxml);
  }
}

export function docx(bytes: Uint8Array): string {
  const archive = unzip(bytes);
  const notes = ["word/footnotes.xml", "word/endnotes.xml"].filter((part) => archive[part]);
  return ["word/document.xml", ...notes].map((part) => ooxml(parseXml(archive, part).documentElement)).join("\n");
}

export function pptx(bytes: Uint8Array): string {
  const archive = unzip(bytes);
  const main = "ppt/presentation.xml";
  const targets = relationships(archive, main);
  return all(parseXml(archive, main), "sldId")
    .map((slide) => targets.get(attribute(slide, "id", true) ?? ""))
    .filter((part) => part !== undefined)
    .map((part) => ooxml(parseXml(archive, part).documentElement))
    .join("\n\n");
}

/** Column `C` of the reference `C7` is 2. */
const columnOf = (reference: string) =>
  [...reference.replace(/\d+$/, "")].reduce((n, letter) => n * 26 + letter.charCodeAt(0) - 64, 0) - 1;

/** Text of a shared or inline string, without the phonetic guides of East Asian text. */
const richText = (element: Element) =>
  all(element, "t")
    .filter((t) => t.parentElement?.localName !== "rPh")
    .map((t) => t.textContent)
    .join("");

/** For each cell style, whether it formats a date. */
function dateStyles(archive: Archive): boolean[] {
  if (!archive["xl/styles.xml"]) return [];
  const styles = parseXml(archive, "xl/styles.xml");
  const codes = new Map(all(styles, "numFmt").map((f) => [f.getAttribute("numFmtId"), f.getAttribute("formatCode")]));
  const [formats] = all(styles, "cellXfs");
  return (formats ? all(formats, "xf") : []).map((xf) => {
    const id = xf.getAttribute("numFmtId");
    return isDateFormat(Number(id), codes.get(id) ?? "");
  });
}

export function xlsx(bytes: Uint8Array): string {
  const archive = unzip(bytes);
  const main = "xl/workbook.xml";
  const workbook = parseXml(archive, main);
  const targets = relationships(archive, main);
  const shared = archive["xl/sharedStrings.xml"]
    ? all(parseXml(archive, "xl/sharedStrings.xml"), "si").map(richText)
    : [];
  const isDate = dateStyles(archive);
  const date1904 = all(workbook, "workbookPr").some((p) => ["1", "true"].includes(p.getAttribute("date1904") ?? ""));

  const value = (c: Element): string => {
    const type = c.getAttribute("t");
    if (type === "inlineStr") return richText(c);
    const raw = all(c, "v")[0]?.textContent ?? "";
    if (type === "s") return shared[Number(raw)] ?? "";
    if (type === "b") return raw === "1" ? "TRUE" : "FALSE";
    if (raw && !type && isDate[Number(c.getAttribute("s"))]) return serialDate(Number(raw), date1904);
    return raw;
  };

  return all(workbook, "sheet")
    .map((sheet) => {
      const part = targets.get(attribute(sheet, "id", true) ?? "");
      if (!part) return "";
      const rows = all(parseXml(archive, part), "row").map((r) => {
        const cells: string[] = [];
        for (const c of all(r, "c")) {
          const reference = c.getAttribute("r");
          cells[reference ? columnOf(reference) : cells.length] = value(c);
        }
        return cells;
      });
      return sheetText(sheet.getAttribute("name") ?? "", rows);
    })
    .join("\n\n");
}

/** OpenDocument keeps text directly inside paragraphs, mixed with markup. */
function odfInline(node: Node): string {
  if (node.nodeType === Node.TEXT_NODE) return node.textContent ?? "";
  if (node.nodeType !== Node.ELEMENT_NODE) return "";
  const element = node as Element;
  switch (element.localName) {
    case "tab":
      return "\t";
    case "line-break":
      return "\n";
    case "s":
      return " ".repeat(Math.min(Number(attribute(element, "c")) || 1, 1000));
    case "annotation":
      return "";
    default:
      return children(element, odfInline);
  }
}

function odfBlock(node: Node): string {
  if (node.nodeType !== Node.ELEMENT_NODE) return "";
  const element = node as Element;
  switch (element.localName) {
    case "p":
    case "h":
      return `${odfInline(element)}\n`;
    case "tracked-changes": // deleted text
    case "annotation":
      return "";
    case "table-cell":
      return cell(children(element, odfBlock));
    case "table-row":
      return row(children(element, odfBlock));
    default:
      return children(element, odfBlock);
  }
}

const odfBody = (bytes: Uint8Array) => all(parseXml(unzip(bytes), "content.xml"), "body")[0];

export function odt(bytes: Uint8Array): string {
  const body = odfBody(bytes);
  return body ? odfBlock(body) : "";
}

export const odp = odt;

export function ods(bytes: Uint8Array): string {
  const body = odfBody(bytes);
  // Sheets are padded with huge runs of repeated empty cells and rows.
  const repeats = (element: Element, name: string) => Math.min(Number(attribute(element, name)) || 1, 1000);
  return (body ? all(body, "table") : [])
    .map((table) => {
      const rows: string[][] = [];
      for (const r of all(table, "table-row")) {
        const cells: string[] = [];
        let column = 0;
        for (const c of Array.from(r.children)) {
          const repeated = repeats(c, "number-columns-repeated");
          const text = odfBlock(c).trim();
          if (text) for (let i = 0; i < repeated; i++) cells[column + i] = text;
          column += repeated;
        }
        const times = cells.length ? repeats(r, "number-rows-repeated") : 1;
        for (let i = 0; i < times; i++) rows.push(cells);
      }
      return sheetText(attribute(table, "name") ?? "", rows);
    })
    .join("\n\n");
}

export function epub(bytes: Uint8Array): string {
  const archive = unzip(bytes);
  const root = all(parseXml(archive, "META-INF/container.xml"), "rootfile")[0]?.getAttribute("full-path");
  const book = parseXml(archive, root ?? "");
  const items = new Map(all(book, "item").map((i) => [i.getAttribute("id"), i.getAttribute("href") ?? ""]));
  // The spine gives the chapters in reading order.
  return all(book, "itemref")
    .map((reference) => {
      const href = items.get(reference.getAttribute("idref"));
      const chapter = href ? archive[resolvePart(root ?? "", decodeURIComponent(href))] : undefined;
      return chapter ? htmlText(decodeText(chapter)) : "";
    })
    .join("\n\n");
}
