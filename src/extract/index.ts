/** Turns documents into plain text, entirely on this machine. */
import { epub, odp, ods, odt, pptx, docx, xlsx } from "./office";
import { decodeText, htmlText } from "./html";
import { rtfText } from "./rtf";

const EXTRACTORS: Record<string, (bytes: Uint8Array) => string | Promise<string>> = {
  // Loaded on demand: the PDF library is large and rarely needed.
  pdf: async (bytes) => (await import("./pdf")).pdfText(bytes),
  docx,
  pptx,
  xlsx,
  odt,
  odp,
  ods,
  epub,
  rtf: rtfText,
  html: (bytes) => htmlText(decodeText(bytes)),
  htm: (bytes) => htmlText(decodeText(bytes)),
};

export const canExtract = (extension: string) => Object.hasOwn(EXTRACTORS, extension);

export async function extractText(bytes: Uint8Array, extension: string): Promise<string> {
  if (!canExtract(extension)) throw new Error(`Cannot extract text from .${extension} files`);
  const raw = await EXTRACTORS[extension]!(bytes);
  const text = raw
    .replace(/\r\n?/g, "\n")
    .replace(/[^\S\n]+$/gm, "")
    .replace(/\n{3,}/g, "\n\n")
    .replace(/^\n+|\n+$/g, "");
  if (!text) throw new Error("No text found. Scanned pages are images, and reading those (OCR) is not supported.");
  return `${text}\n`;
}
