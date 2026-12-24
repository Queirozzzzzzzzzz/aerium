import { describe, expect, it } from "vitest";
import { fromFlow, toFlow } from "./flow";
import { parseCanvas, serializeCanvas } from "./jsonCanvas";

const source = JSON.stringify({
  nodes: [
    { id: "a", type: "text", x: 0, y: 0, width: 200, height: 100, text: "hi", custom: 1 },
    { id: "b", type: "file", x: 300, y: 0, width: 400, height: 300, file: "Note.md", color: "4" },
  ],
  edges: [{ id: "e", fromNode: "a", fromSide: "right", toNode: "b", toSide: "left", label: "see" }],
  extra: true,
});

describe("JSON Canvas", () => {
  it("round-trips through the editor without losing fields", () => {
    const data = parseCanvas(source);
    const { nodes, edges } = toFlow(data);
    expect(JSON.parse(serializeCanvas(fromFlow(data, nodes, edges)))).toEqual(JSON.parse(source));
  });

  it("treats an empty file as an empty canvas and rejects other content", () => {
    expect(parseCanvas("")).toEqual({ nodes: [], edges: [] });
    expect(serializeCanvas(parseCanvas("{}"))).toBe('{\n\t"nodes":[],\n\t"edges":[]\n}');
    expect(() => parseCanvas("# a note")).toThrow();
    expect(() => parseCanvas('{"nodes":1}')).toThrow();
  });
});
