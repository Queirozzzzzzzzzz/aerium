import { getDocument, GlobalWorkerOptions } from "pdfjs-dist/legacy/build/pdf.mjs";
import workerUrl from "pdfjs-dist/legacy/build/pdf.worker.min.mjs?url";

// Character maps, needed to read many Chinese, Japanese and Korean PDFs.
// Never inlined: the CSP does not allow fetching `data:` URLs.
const CMAPS = import.meta.glob<string>("/node_modules/pdfjs-dist/cmaps/*.bcmap", {
  query: "?url&no-inline",
  import: "default",
  eager: true,
});

/** Stands in for the library's loader, which expects all files under one URL. */
class BundledData {
  async fetch({ filename }: { filename: string }) {
    const url = CMAPS[`/node_modules/pdfjs-dist/cmaps/${filename}`];
    if (!url) throw new Error(`Missing PDF data: ${filename}`);
    return new Uint8Array(await (await fetch(url)).arrayBuffer());
  }
}

// Node, used by the tests, finds the worker by itself.
if (typeof window !== "undefined") GlobalWorkerOptions.workerSrc = workerUrl;

export async function pdfText(bytes: Uint8Array): Promise<string> {
  const task = getDocument({
    data: bytes,
    BinaryDataFactory: BundledData,
    cMapUrl: "bundled/",
    useWorkerFetch: false,
    verbosity: 0,
  });
  try {
    const document = await task.promise;
    const pages: string[] = [];
    for (let number = 1; number <= document.numPages; number++) {
      const page = await document.getPage(number);
      const { items } = await page.getTextContent();
      pages.push(items.map((item) => ("str" in item ? item.str + (item.hasEOL ? "\n" : "") : "")).join(""));
      page.cleanup();
    }
    return pages.join("\n\n");
  } catch (error) {
    if ((error as Error).name === "PasswordException") throw new Error("This PDF is password protected");
    throw error;
  } finally {
    await task.destroy();
  }
}
