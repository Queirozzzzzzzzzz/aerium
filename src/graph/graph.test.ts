import { expect, it } from "vitest";
import { parseNote } from "../vault/metadata/parser";
import { LinkResolver } from "../vault/metadata/resolver";
import { buildGraph, neighbourhood } from "./buildGraph";

const files = ["a.md", "b.md", "c.md", "lonely.md", "p.png"];
const resolver = new LinkResolver(files);
const notes: [string, ReturnType<typeof parseNote>][] = [
  ["a.md", parseNote("[[b]] [[b]] [[ghost]] ![[p.png]] #x")],
  ["b.md", parseNote("[[a]] [[c]]")],
];
const options = { tags: true, attachments: false, unresolved: true, orphans: false };

it("links notes once, adds tags and missing notes, and honours filters", () => {
  const graph = buildGraph(files, notes, resolver, options);
  expect(graph.nodes.map((n) => n.id).sort()).toEqual(["#x", "?ghost", "a.md", "b.md", "c.md"]);
  expect(graph.links).toHaveLength(4);
  expect(neighbourhood(graph, "c.md", 1).nodes.map((n) => n.id)).toEqual(["b.md", "c.md"]);
});
