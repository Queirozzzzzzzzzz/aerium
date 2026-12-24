/** Reading the zip-of-XML containers used by office documents and e-books. */
import { unzipSync } from "fflate";

/** Guards against a small file that unpacks into something enormous. */
const MAX_UNPACKED = 200 * 1024 * 1024;

export type Archive = Record<string, Uint8Array>;

export function unzip(bytes: Uint8Array): Archive {
  let total = 0;
  try {
    return unzipSync(bytes, {
      filter: (file) => {
        // Pictures and other media hold no text.
        if (!/\.(xml|rels|opf|x?html?)$/i.test(file.name)) return false;
        total += file.originalSize;
        if (total > MAX_UNPACKED) throw new Error("This file is too large to extract");
        return true;
      },
    });
  } catch (error) {
    if ((error as Error).message.startsWith("This file")) throw error;
    throw new Error("This file is damaged, password protected or not the format its name says");
  }
}

export function parseXml(archive: Archive, path: string): Document {
  const bytes = archive[path];
  if (!bytes) throw new Error(`This file is damaged: ${path} is missing`);
  const document = new DOMParser().parseFromString(new TextDecoder().decode(bytes), "application/xml");
  if (document.getElementsByTagName("parsererror").length) throw new Error(`This file is damaged: ${path}`);
  return document;
}

/** Elements with this local name, whatever their namespace prefix. */
export const all = (node: Document | Element, name: string) => [...node.getElementsByTagNameNS("*", name)];

/** Attribute by local name: `r:id` is found as `id` only if there is no plain `id`. */
export function attribute(element: Element, name: string, prefixed = false): string | null {
  const found = [...element.attributes].find((a) => a.localName === name && (!prefixed || a.prefix));
  return found?.value ?? null;
}

/** Joins a path written inside the archive onto the folder of the file naming it. */
export function resolvePart(from: string, target: string): string {
  const parts = target.startsWith("/") ? [] : from.split("/").slice(0, -1);
  for (const part of target.split("/")) {
    if (part === "..") parts.pop();
    else if (part && part !== ".") parts.push(part);
  }
  return parts.join("/");
}

/** Relationship id → archive path, for an Office Open XML part. */
export function relationships(archive: Archive, part: string): Map<string, string> {
  const slash = part.lastIndexOf("/") + 1;
  const rels = `${part.slice(0, slash)}_rels/${part.slice(slash)}.rels`;
  return new Map(
    all(parseXml(archive, rels), "Relationship").map((r) => [
      r.getAttribute("Id") ?? "",
      resolvePart(part, r.getAttribute("Target") ?? ""),
    ]),
  );
}
