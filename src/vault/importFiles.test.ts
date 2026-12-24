import { beforeEach, describe, expect, it, vi } from "vitest";
import { ipc } from "../shared/ipc";
import { importEntries } from "./importFiles";

vi.mock("../shared/ipc", () => ({ ipc: { createBinary: vi.fn(), createFolder: vi.fn() } }));
// Would start the metadata worker, which does not exist outside the webview.
vi.mock("./updateLinks", () => ({ planLinkUpdate: vi.fn() }));
vi.mock("./vaultStore",() => ({
  refreshVault: vi.fn(),
  updateVaultData: vi.fn(),
  useVault: { getState: () => ({ files: new Map([["in/a.md", {}], ["in/v1.2", {}]]) }) },
}));

const file = (name: string) =>
  ({
    name,
    isFile: true,
    isDirectory: false,
    file: (done: (f: File) => void) => done(new File(["x"], name)),
  }) as unknown as FileSystemEntry;

const folder = (name: string, ...children: FileSystemEntry[]) =>
  ({
    name,
    isFile: false,
    isDirectory: true,
    createReader: () => {
      // One entry per batch, then an empty batch, as large folders are delivered.
      const batches = [...children.map((c) => [c]), []];
      return { readEntries: (done: (batch: FileSystemEntry[]) => void) => done(batches.shift()!) };
    },
  }) as unknown as FileSystemEntry;

const written = () => vi.mocked(ipc.createBinary).mock.calls.map(([path]) => path);

describe("importEntries", () => {
  beforeEach(() => vi.clearAllMocks());

  it("never reuses the name of an existing item", async () => {
    expect(await importEntries([file("a.md"), folder("v1.2")], "in")).toEqual(["in/a 1.md", "in/v1.2 1"]);
  });

  it("copies folders recursively, leaving hidden items behind", async () => {
    const tree = folder("top", file("one.md"), folder(".obsidian", file("app.json")), folder("sub", file("two.png")));
    await importEntries([tree, file(".env")], "");
    expect(vi.mocked(ipc.createFolder).mock.calls.map(([path]) => path)).toEqual(["top", "top/sub"]);
    expect(written()).toEqual(["top/one.md", "top/sub/two.png"]);
  });
});
