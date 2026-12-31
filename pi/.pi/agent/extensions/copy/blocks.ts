// The code blocks of an answer, and the row of buttons for them. Knows nothing about pi.

export interface Block { lang: string; code: string }
export interface Button { act: "copy" | "prompt"; block: number; from: number; to: number } // columns, `to` not included
export interface Line { parts: { text: string; kind: "button" | "dim" }[]; buttons: Button[] }

const FENCE = /^( {0,3})(`{3,}|~{3,})\s*([\w+#.-]*)[^\n`]*$/;

/** The fenced blocks, in order. One still open at the end (an answer cut short) counts too. */
export function blocks(markdown: string): Block[] {
  const found: Block[] = [];
  let open: { mark: string; indent: number; lang: string; lines: string[] } | undefined;
  for (const line of markdown.split("\n")) {
    if (!open) {
      const m = line.match(FENCE);
      if (m) open = { mark: m[2], indent: m[1].length, lang: m[3].toLowerCase(), lines: [] };
    } else if (new RegExp(`^ {0,3}\\${open.mark[0]}{${open.mark.length},}\\s*$`).test(line)) {
      found.push({ lang: open.lang, code: open.lines.join("\n") });
      open = undefined;
    } else open.lines.push(line.replace(new RegExp(`^ {0,${open.indent}}`), ""));
  }
  if (open) found.push({ lang: open.lang, code: open.lines.join("\n") });
  return found.filter((b) => b.code.trim());
}

/** A number above each block, when there are several to tell apart. */
export function numbered(markdown: string): string {
  if (blocks(markdown).length < 2) return markdown;
  let n = 0, mark = "";
  const out: string[] = [];
  const lines = markdown.split("\n");
  lines.forEach((line, i) => {
    const m = line.match(FENCE);
    if (!mark && m) {
      mark = m[2];
      const rest = lines.slice(i + 1), end = rest.findIndex((l) => closes(l, mark));
      if (rest.slice(0, end < 0 ? undefined : end).join("").trim()) out.push(`${m[1]}*⧉ ${++n}*`);
    } else if (mark && closes(line, mark)) mark = "";
    out.push(line);
  });
  return out.join("\n");
}
const closes = (line: string, mark: string) => new RegExp(`^ {0,3}\\${mark[0]}{${mark.length},}\\s*$`).test(line);

/** The one command of a shell block, or "" when it has none or several. */
export function command(b: Block): string {
  if (!/^(bash|sh|shell|console|zsh|)$/.test(b.lang)) return "";
  const lines = b.code.split("\n").map((l) => l.trim()).filter((l) => l && !l.startsWith("#"));
  if (lines.length !== 1 || lines[0].endsWith("\\")) return "";
  const one = lines[0].replace(/^\$ /, "");
  return b.lang || /^[a-z][\w.-]*( |$)/.test(one) ? one : "";
}

/** One line a block, at most `most` of them. Plain text: every character here is one column. */
export function row(all: Block[], width: number, most = 4): Line[] {
  const lines = all.slice(0, most).map((b, i) => {
    const line: Line = { parts: [], buttons: [] };
    let x = 0;
    const add = (text: string, kind: "button" | "dim") => { line.parts.push({ text, kind }); x += text.length; return x; };
    add(" ", "dim");
    const press = (act: Button["act"], text: string) => { const from = x; line.buttons.push({ act, block: i, from, to: add(text, "button") }); add("  ", "dim"); };
    press("copy", all.length > 1 ? `[ copy ${i + 1} ]` : "[ copy ]");
    if (command(b)) press("prompt", "[ to prompt ]");
    const first = (command(b) || b.code.trim().split("\n")[0]).replace(/[^\x20-\x7e]/g, "?"), left = width - x - 1;
    if (left > 8) add(first.length > left ? first.slice(0, left - 3) + "..." : first, "dim");
    return line;
  });
  return lines;
}
