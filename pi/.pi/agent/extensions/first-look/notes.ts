// What Daniel asked it to remember, one fact a line, outside the repository. Only the
// lines that fit a question are shown to the model, so the list can grow for free.

import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { terms } from "./look.ts";

const FILE = process.env.PI_NOTES ?? join(homedir(), ".local/share/pi/notes.md");
const SECRET = /\b(password|passwd|passphrase|secret|token|api[ _-]?key|private key)\b\s*(is|=|:)|-----BEGIN|\b(sk|ghp|gho|xox[abp]|AKIA)[-_A-Za-z0-9]{12,}/i;

export function notes(): string[] {
  try { return readFileSync(FILE, "utf8").split("\n").filter((l) => l.startsWith("- ")).map((l) => l.slice(2)); } catch { return []; }
}
/** Saves a fact; says why not when it must not be kept. */
export function remember(text: string): string {
  const fact = text.replace(/\s+/g, " ").trim();
  if (!fact) return "Nothing to remember. Use: /remember the office printer is 10.0.0.9";
  if (SECRET.test(fact)) return "Not saved: that looks like a password or key. Keep it in your password manager.";
  if (notes().includes(fact)) return "Already remembered.";
  mkdirSync(dirname(FILE), { recursive: true, mode: 0o700 });
  appendFileSync(FILE, `- ${fact}\n`, { mode: 0o600 });
  return `Remembered: ${fact}`;
}
/** Forgets the line with that number, as /memories lists them. */
export function forget(which: string): string {
  const all = notes(), n = Number(which);
  if (!Number.isInteger(n) || n < 1 || n > all.length) return `Say which number, 1 to ${all.length}: /memories lists them.`;
  const [gone] = all.splice(n - 1, 1);
  writeFileSync(FILE, all.map((l) => `- ${l}\n`).join(""), { mode: 0o600 });
  return `Forgotten: ${gone}`;
}
/** The facts that share a word with the question, most shared words first. */
export function fitting(prompt: string, all = notes(), most = 4): string[] {
  const wanted = new Set(terms(prompt, true));
  return all.map((l) => ({ l, n: new Set(terms(l).filter((w) => wanted.has(w))).size })).filter((x) => x.n).sort((a, b) => b.n - a.n).slice(0, most).map((x) => x.l);
}
