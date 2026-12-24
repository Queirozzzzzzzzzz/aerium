import { parseNote, type NoteMeta } from "./parser";

export interface ParseRequest {
  id: number;
  contents: (string | null)[];
}

export interface ParseResponse {
  id: number;
  results: (NoteMeta | null)[];
}

self.onmessage = ({ data }: MessageEvent<ParseRequest>) => {
  const results = data.contents.map((content) => (content === null ? null : parseNote(content)));
  self.postMessage({ id: data.id, results } satisfies ParseResponse);
};
