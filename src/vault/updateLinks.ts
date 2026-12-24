/** Keeps links and canvas cards pointing at files that were renamed or moved. */
import { parseCanvas, serializeCanvas } from "../canvas/jsonCanvas";
import { extname, movedPath } from "../shared/path";
import { toast } from "../shared/ui/overlayStore";
import { updateFile } from "./documents";
import { allNotes, indexSettled } from "./metadata";
import { LinkResolver } from "./metadata/resolver";
import { rewriteLinks, type Move } from "./rewriteLinks";
import { useVault } from "./vaultStore";

const filePaths = () => [...useVault.getState().files.values()].filter((e) => !e.isDir).map((e) => e.path);

function rewriteCanvas(content: string, oldPath: string, newPath: string, move: Move): string {
  const data = parseCanvas(content);
  let changed = false;
  const nodes = data.nodes.map((node) => {
    const file = node.file === undefined ? null : move.moved(node.file);
    const text = node.text === undefined ? undefined : rewriteLinks(node.text, oldPath, newPath, move);
    if (file === null && text === node.text) return node;
    changed = true;
    return { ...node, ...(file !== null && { file }), ...(text !== undefined && { text }) };
  });
  return changed ? serializeCanvas({ ...data, nodes }) : content;
}

/** Call before renaming; run the returned function once the rename has happened. */
export async function planLinkUpdate(from: string, to: string): Promise<() => Promise<void>> {
  await indexSettled();
  const moved = (path: string) => movedPath(path, from, to);
  const oldFiles = filePaths();
  const before = new LinkResolver(oldFiles);

  // Only notes that move, or link to something that moves, need reading.
  const sources = [...allNotes()]
    .filter(([path, meta]) =>
      meta.links.some((l) => {
        const target = before.resolve(l.target, path);
        return target !== null && (moved(path) !== null || moved(target) !== null);
      }),
    )
    .map(([path]) => path);
  sources.push(...oldFiles.filter((path) => extname(path) === "canvas"));

  return async () => {
    const move: Move = { before, after: new LinkResolver(filePaths()), moved };
    const failed: string[] = [];
    for (const oldPath of sources) {
      const newPath = moved(oldPath) ?? oldPath;
      const rewrite = extname(newPath) === "canvas" ? rewriteCanvas : rewriteLinks;
      try {
        await updateFile(newPath, (content) => rewrite(content, oldPath, newPath, move));
      } catch {
        failed.push(newPath);
      }
    }
    if (failed.length) toast(`Could not update links in: ${failed.join(", ")}`, "error");
  };
}
