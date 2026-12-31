// Finding files and folders for "@", and turning one into text. Knows nothing about pi.

import { execFile } from "node:child_process";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { basename, dirname, join } from "node:path";

const HOME = homedir();
// Where "@" looks, besides the files directly in the home folder. What git ignores is left out.
const WHERE = ["Documents", "Downloads", "Projects", "Work", "repos", "scratch", "Pictures", "Videos", "Music", "archive", ".config/hypr", ".config/omarchy"];

const run = (cmd: string, args: string[], timeout = 20000) => new Promise<{ out: string; ok: boolean }>((done) =>
  execFile(cmd, args, { timeout, maxBuffer: 64e6 }, (err, out) => done({ out: String(out), ok: !err })));

export const short = (path: string) => (path.startsWith(HOME + "/") ? "~" + path.slice(HOME.length) : path);
export const full = (path: string) => (path === "~" ? HOME : path.startsWith("~/") ? HOME + path.slice(1) : path);

let index: string[] = [], at = 0;
/** Every file and folder "@" can find; folders end with "/". Looked up again after a minute. */
export async function everything(home = HOME): Promise<string[]> {
  if (index.length && Date.now() - at < 60000) return index;
  const top = readdirSync(home, { withFileTypes: true }).filter((d) => !d.name.startsWith(".")).map((d) => join(home, d.name) + (d.isDirectory() ? "/" : ""));
  const dirs = WHERE.map((d) => join(home, d)).filter((d) => { try { return statSync(d).isDirectory(); } catch { return false; } });
  const { out } = dirs.length ? await run("fd", ["-a", "--color", "never", "--exclude", "node_modules", ".", ...dirs], 5000) : { out: "" };
  index = [...new Set([...top, ...out.split("\n").filter(Boolean)])];
  at = Date.now();
  return index;
}

/** The best fits for what was typed after "@": every word (split at spaces, "/" and "_") is in
 *  the path. The name counts more than the folders above it, short paths more than long ones. */
export function search(all: string[], typed: string, most = 20): string[] {
  const words = typed.toLowerCase().split(/[\s/_]+/).filter(Boolean);
  const scored: [number, string][] = [];
  for (const path of all) {
    const low = short(path).toLowerCase(), clean = low.replace(/\/$/, ""), name = clean.slice(clean.lastIndexOf("/") + 1);
    if (!words.every((w) => low.includes(w))) continue;
    let score = low.length / 20 + low.split("/").length;
    for (const w of words) score -= name === w || name.replace(/\.\w+$/, "") === w ? 30 : name.startsWith(w) ? 18 : name.includes(w) ? 10 : 0;
    scored.push([score, path]);
  }
  return scored.sort((a, b) => a[0] - b[0]).slice(0, most).map(([, p]) => p);
}

/** What is in the folder of a path typed out ("~/Doc", "/etc/ho"). */
export function inside(typed: string, most = 40): string[] {
  const path = full(typed === "~" ? "~/" : typed), dir = path.endsWith("/") ? path : dirname(path), start = path.endsWith("/") ? "" : basename(path).toLowerCase();
  try {
    return readdirSync(dir, { withFileTypes: true })
      .filter((d) => d.name.toLowerCase().startsWith(start) && (start.startsWith(".") || !d.name.startsWith(".")))
      .map((d) => join(dir, d.name) + (d.isDirectory() ? "/" : "")).sort((a, b) => Number(b.endsWith("/")) - Number(a.endsWith("/")) || a.localeCompare(b)).slice(0, most);
  } catch { return []; }
}

/** The files and folders named with "@" in a message; only the ones that exist. */
export function named(message: string): { mark: string; path: string }[] {
  const found: { mark: string; path: string }[] = [];
  for (const m of message.matchAll(/(?<=^|[\s(])@(?:"([^"\n]+)"|([^\s"]+))/g)) {
    for (const typed of m[1] ? [m[1]] : [m[2], m[2].replace(/[).,;:!?]+$/, "")]) {
      const path = full(typed);
      try { if (path.startsWith("/") && statSync(path)) { found.push({ mark: m[1] ? m[0] : "@" + typed, path: path.replace(/(.)\/$/, "$1") }); break; } } catch { /* not a file */ }
    }
  }
  return found;
}

const plain = (xml: string) => xml.replace(/<[^>]+>/g, "").replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16))).replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
  .replace(/&nbsp;/g, " ").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&");
const tidy = (text: string) => text.replace(/\r/g, "").replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
const part = (file: string, name: string) => run("unzip", ["-p", file, name]).then((r) => r.out);
const members = async (file: string, like: RegExp) => (await run("unzip", ["-Z1", file])).out.split("\n").filter((n) => like.test(n))
  .sort((a, b) => Number(a.match(/\d+/)?.[0] ?? 0) - Number(b.match(/\d+/)?.[0] ?? 0));

/** The cells of an Excel sheet, a line each row, " | " between them. */
export function cells(sheet: string, shared: string[]): string {
  return [...sheet.matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/g)].map((r) => {
    const line: string[] = [];
    for (const [, about, body = ""] of r[1].matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const letters = about.match(/\br="([A-Z]+)/)?.[1], v = body.match(/<v[^>]*>([\s\S]*?)<\/v>/)?.[1] ?? "";
      const col = letters ? [...letters].reduce((n, l) => n * 26 + l.charCodeAt(0) - 64, 0) - 1 : line.length;
      if (col > 200) continue;
      while (line.length < col) line.push("");
      line[col] = (/t="s"/.test(about) ? shared[Number(v)] ?? "" : /t="inlineStr"/.test(about) ? plain(body) : plain(v)).replace(/\s+/g, " ").trim();
    }
    return line.join(" | ").replace(/[ |]+$/, "");
  }).filter(Boolean).join("\n");
}

/** A file as text. `error` says why there is none, in words for Daniel. */
export async function read(path: string): Promise<{ text: string; error: string }> {
  const ext = path.toLowerCase().match(/\.(\w+)$/)?.[1] ?? "", no = (error: string) => ({ text: "", error });
  const got = (text: string, empty = "it has no text") => (tidy(text) ? { text: tidy(text), error: "" } : no(empty));
  try {
    const s = statSync(path);
    if (s.isDirectory()) {
      const all = readdirSync(path, { withFileTypes: true }).filter((d) => !d.name.startsWith(".")).map((d) => { try { const i = statSync(join(path, d.name)); return { name: d.name + (d.isDirectory() ? "/" : ""), i }; } catch { return undefined; } }).filter((x) => !!x)
        .sort((a, b) => b.i.mtimeMs - a.i.mtimeMs);
      return got([`A folder with ${all.length} entries, newest first:`, ...all.slice(0, 80).map((x) => `${x.i.mtime.toISOString().slice(0, 10)}  ${x.name}${x.i.isDirectory() ? "" : `  ${Math.ceil(x.i.size / 1024)} KB`}`), ...(all.length > 80 ? [`and ${all.length - 80} more`] : [])].join("\n"));
    }
    if (!s.isFile()) return no("it is not a file");
    if (s.size > 50e6) return no("it is larger than 50 MB");
    if (ext === "pdf") {
      const { out, ok } = await run("pdftotext", ["-enc", "UTF-8", path, "-"]);
      if (!ok) return no("it could not be opened; it may need a password");
      return got(out.split("\f").map((p, i) => (p.trim() ? `[page ${i + 1}]\n${p.trim()}` : "")).filter(Boolean).join("\n\n"), "it holds only pictures (a scan), and I can not read those");
    }
    if (ext === "docx") return got(plain((await part(path, "word/document.xml")).replace(/<w:tab\/>/g, "\t").replace(/<w:br\/>/g, "\n").replace(/<\/w:p>\s*<\/w:tc>/g, " | ").replace(/<\/w:(p|tr)>/g, "\n")));
    if (ext === "odt" || ext === "ods") return got(plain((await part(path, "content.xml")).replace(/<\/text:p>\s*<\/table:table-cell>/g, " | ").replace(/<\/(text:p|text:h|table:table-row)>/g, "\n")));
    if (ext === "pptx") {
      const slides = await members(path, /^ppt\/slides\/slide\d+\.xml$/);
      return got((await Promise.all(slides.map((n) => part(path, n)))).map((x, i) => `[slide ${i + 1}]\n${tidy(plain(x.replace(/<\/a:p>/g, "\n")))}`).join("\n\n"));
    }
    if (ext === "xlsx") {
      const [strings, book, names] = await Promise.all([part(path, "xl/sharedStrings.xml"), part(path, "xl/workbook.xml"), members(path, /^xl\/worksheets\/sheet\d+\.xml$/)]);
      const shared = [...strings.matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) => plain(m[1])), titles = [...book.matchAll(/<sheet\b[^>]*\bname="([^"]*)"/g)].map((m) => plain(m[1]));
      const sheets = await Promise.all(names.map((n) => part(path, n)));
      return got(sheets.map((x, i) => [titles[i], cells(x, shared)]).filter(([, t]) => t).map(([t, c]) => `[sheet ${t ?? ""}]\n${c}`).join("\n\n"));
    }
    const raw = readFileSync(path);
    if (raw.subarray(0, 8000).includes(0)) return no(/^(png|jpe?g|webp|gif|avif|heic)$/.test(ext) ? "it is a picture, and this model only reads text" : "it is not text");
    const text = raw.toString("utf8");
    return got(/^html?$/.test(ext) ? plain(text.replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, "").replace(/<\/(p|div|li|tr|h\d)>|<br\s*\/?>/gi, "\n")) : text, "it is empty");
  } catch (e) {
    const code = (e as NodeJS.ErrnoException).code;
    return no(code === "EACCES" ? "you have no right to read it" : `it could not be read (${code ?? (e as Error).message})`);
  }
}

const COMMON = new Set("the and for with from this that what which who whom when where why how does did are was were has have had can could would should will say says said about into over file document pdf page tell give show list find there their they them its not any all summarize summary explain translate email please".split(" "));
/** Text that fits in `most` characters. Too long: its start, and the parts that share words
 *  with the question, in their order. `kept` is the share that is left, 1 when all of it is. */
export function cut(text: string, question: string, most: number): { text: string; kept: number } {
  if (text.length <= most) return { text, kept: 1 };
  const words = [...new Set(question.toLowerCase().match(/[\p{L}\d]{3,}/gu) ?? [])].filter((w) => !COMMON.has(w)).map((w) => (w.length > 5 ? w.slice(0, w.length - 2) : w));
  const parts: string[] = [];
  for (const line of text.split("\n")) {
    if (parts.length && parts[parts.length - 1].length + line.length < 900) parts[parts.length - 1] += "\n" + line;
    else for (let i = 0; i < Math.max(1, line.length); i += 1500) parts.push(line.slice(i, i + 1500));
  }
  const low = parts.map((p) => p.toLowerCase()), rare = new Map(words.map((w) => [w, Math.log(1 + parts.length / (1 + low.filter((p) => p.includes(w)).length))]));
  const score = low.map((p) => words.reduce((n, w) => n + (p.includes(w) ? rare.get(w)! : 0), 0));
  const picked = new Set<number>();
  let left = most;
  const take = (i: number) => { if (i < 0 || i >= parts.length || picked.has(i) || parts[i].length + 8 > left) return; picked.add(i); left -= parts[i].length + 8; };
  const best = parts.map((_, i) => i).filter((i) => score[i] > 0).sort((a, b) => score[b] - score[a] || a - b);
  if (best.length) { take(0); for (const i of best) { if (left < most * 0.25) break; take(i); take(i + 1); } }
  for (let i = 0; i < parts.length && left > 1000; i++) take(i); // the rest from the start
  let out = "", last = -1;
  for (const i of [...picked].sort((a, b) => a - b)) { out += (last >= 0 && i !== last + 1 ? "\n[...]\n" : out && "\n") + parts[i]; last = i; }
  return { text: last < parts.length - 1 ? out + "\n[...]" : out, kept: out.length / text.length };
}
