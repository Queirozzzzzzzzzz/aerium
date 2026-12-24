/** Turns the metadata index into graph nodes and links. */
import { displayName, isMarkdown } from "../shared/path";
import type { LinkResolver } from "../vault/metadata/resolver";
import type { NoteMeta } from "../vault/metadata/parser";

export type NodeKind = "note" | "attachment" | "tag" | "unresolved";

export interface GraphNode {
  id: string;
  name: string;
  kind: NodeKind;
  degree: number;
}

export interface GraphLink {
  source: string;
  target: string;
}

export interface GraphData {
  nodes: GraphNode[];
  links: GraphLink[];
}

export interface GraphOptions {
  tags: boolean;
  attachments: boolean;
  unresolved: boolean;
  orphans: boolean;
}

export function buildGraph(
  files: readonly string[],
  notes: Iterable<[string, NoteMeta]>,
  resolver: LinkResolver,
  options: GraphOptions,
): GraphData {
  const nodes = new Map<string, GraphNode>();
  const links = new Map<string, GraphLink>();
  const add = (id: string, name: string, kind: NodeKind) => {
    if (!nodes.has(id)) nodes.set(id, { id, name, kind, degree: 0 });
  };
  const connect = (source: string, target: string) => {
    if (source === target) return;
    const key = source < target ? `${source}\n${target}` : `${target}\n${source}`;
    if (links.has(key)) return;
    links.set(key, { source, target });
    nodes.get(source)!.degree++;
    nodes.get(target)!.degree++;
  };

  for (const path of files) {
    if (isMarkdown(path)) add(path, displayName(path), "note");
    else if (options.attachments) add(path, displayName(path), "attachment");
  }

  for (const [path, meta] of notes) {
    if (!nodes.has(path)) continue;
    for (const link of meta.links) {
      if (!link.target) continue;
      const target = resolver.resolve(link.target, path);
      if (target) {
        if (nodes.has(target)) connect(path, target);
      } else if (options.unresolved) {
        const id = `?${link.target.toLowerCase()}`;
        add(id, link.target, "unresolved");
        connect(path, id);
      }
    }
    if (options.tags) {
      for (const tag of meta.tags) {
        add(`#${tag}`, `#${tag}`, "tag");
        connect(path, `#${tag}`);
      }
    }
  }

  const kept = [...nodes.values()].filter((n) => options.orphans || n.degree > 0);
  return { nodes: kept, links: [...links.values()] };
}

/** The nodes within `depth` links of `center`, and the links between them. */
export function neighbourhood(graph: GraphData, center: string, depth: number): GraphData {
  const adjacent = new Map<string, string[]>();
  for (const { source, target } of graph.links) {
    (adjacent.get(source) ?? adjacent.set(source, []).get(source)!).push(target);
    (adjacent.get(target) ?? adjacent.set(target, []).get(target)!).push(source);
  }
  const seen = new Set([center]);
  let frontier = [center];
  for (let step = 0; step < depth; step++) {
    frontier = frontier.flatMap((id) => adjacent.get(id) ?? []).filter((id) => !seen.has(id) && seen.add(id));
  }
  return {
    nodes: graph.nodes.filter((n) => seen.has(n.id)),
    links: graph.links.filter((l) => seen.has(l.source) && seen.has(l.target)),
  };
}

/** Keeps nodes whose name matches the filter, and the links between them. */
export function filterGraph(graph: GraphData, query: string): GraphData {
  const text = query.trim().toLowerCase();
  if (!text) return graph;
  const nodes = graph.nodes.filter((n) => `${n.id} ${n.name}`.toLowerCase().includes(text));
  const ids = new Set(nodes.map((n) => n.id));
  return { nodes, links: graph.links.filter((l) => ids.has(l.source) && ids.has(l.target)) };
}
