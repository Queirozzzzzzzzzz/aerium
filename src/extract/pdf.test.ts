// Runs in Node, without a simulated window, so pdf.js finds its own worker.
import { strToU8 } from "fflate";
import { describe, expect, it } from "vitest";
import { extractText } from ".";

/** The smallest valid one-page PDF showing `text`. */
function pdf(text: string): Uint8Array {
  const content = `BT /F1 12 Tf 20 100 Td (${text}) Tj ET`;
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 200] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
    `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ];
  let file = "%PDF-1.4\n";
  const offsets = objects.map((object, i) => {
    const offset = file.length;
    file += `${i + 1} 0 obj\n${object}\nendobj\n`;
    return offset;
  });
  const table = offsets.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("");
  const xref = file.length;
  file += `xref\n0 6\n0000000000 65535 f \n${table}trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return strToU8(file);
}

describe("extractText on PDF", () => {
  it("reads page text", async () => {
    expect(await extractText(pdf("Hello from a PDF"), "pdf")).toBe("Hello from a PDF\n");
  });

  it("says so when there is no text", async () => {
    await expect(extractText(pdf(""), "pdf")).rejects.toThrow("No text found");
  });
});
