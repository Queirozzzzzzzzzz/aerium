/** A minimal RTF reader: keeps the text, drops formatting, fonts and pictures. */

/** Groups holding data rather than document text. `\*` groups are skipped too. */
const SKIPPED = new Set(["fonttbl", "colortbl", "stylesheet", "info", "pict", "header", "footer", "fldinst", "object"]);

const SYMBOLS: Record<string, string> = {
  par: "\n", line: "\n", sect: "\n", page: "\n", row: "\n", tab: "\t", cell: "\t",
  emdash: "—", endash: "–", bullet: "•", lquote: "‘", rquote: "’", ldblquote: "“", rdblquote: "”",
};

const ENCODINGS: Record<string, string> = { "932": "shift_jis", "936": "gbk", "949": "euc-kr", "950": "big5" };

function decoderFor(codepage: string): TextDecoder {
  try {
    return new TextDecoder(ENCODINGS[codepage] ?? `windows-${codepage}`);
  } catch {
    return new TextDecoder("windows-1252");
  }
}

export function rtfText(bytes: Uint8Array): string {
  const source = new TextDecoder("latin1").decode(bytes);
  if (!source.startsWith("{\\rtf")) throw new Error("This is not a valid RTF file");
  const token = /\\'([0-9a-f]{2})|\\([a-z]+)(-?\d+)? ?|\\([^a-z])|([{}])|[\r\n]+|([^\\{}\r\n]+)/gi;
  let decoder = decoderFor("1252");
  let state = { skip: false, fallback: 1 };
  const stack: (typeof state)[] = [];
  let text = "";
  let encoded: number[] = []; // consecutive \'hh bytes, decoded together
  let pending = 0; // fallback characters that follow a \u escape
  const flush = () => {
    if (encoded.length) text += decoder.decode(new Uint8Array(encoded));
    encoded = [];
  };

  for (let match; (match = token.exec(source)); ) {
    const [, hex, word, argument, symbol, brace, plain] = match;
    if (hex) {
      if (pending) pending--;
      else if (!state.skip) encoded.push(parseInt(hex, 16));
      continue;
    }
    flush();
    if (brace === "{") {
      stack.push(state);
      state = { ...state };
      pending = 0;
    } else if (brace === "}") {
      state = stack.pop() ?? state;
      pending = 0;
    } else if (word) {
      if (word === "bin") token.lastIndex += Number(argument ?? 0);
      else if (word === "ansicpg") decoder = decoderFor(argument ?? "1252");
      else if (word === "uc") state.fallback = Number(argument ?? 1);
      else if (SKIPPED.has(word)) state.skip = true;
      else if (state.skip) continue;
      else if (word === "u") {
        text += String.fromCharCode(Number(argument) & 0xffff);
        pending = state.fallback;
      } else text += SYMBOLS[word] ?? "";
    } else if (symbol) {
      if (symbol === "*") state.skip = true;
      else if (state.skip) continue;
      else if ("\\{}".includes(symbol)) text += symbol;
      else if (symbol === "~") text += " ";
      else if (symbol === "\n" || symbol === "\r") text += "\n";
    } else if (plain) {
      const kept = plain.slice(pending);
      pending = Math.max(0, pending - plain.length);
      if (!state.skip) text += kept;
    }
  }
  flush();
  return text;
}
