// The / commands made of text: prompts/<name>.md. pi lists them when Daniel types "/"; this
// fills them in, because pi's own way joins a pasted text into one line. Header lines:
//   description, argument-hint: what pi shows in the list
//   shows: a command that only reads; its output is the answer, the model is not asked
//   uses: "text" works on the text alone, with no checks and no tools; else a feature's name

import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

const DIR = join(process.env.PI_CODING_AGENT_DIR ?? join(homedir(), ".pi/agent"), "prompts");
const MOST = 32000; // characters: about 9K tokens, which leaves room for the answer in 16K

export interface Filled { name: string; uses: string; shows: string; text: string; cut: number }

/** A message that starts with one of these commands, filled in; undefined for any other. */
export function fill(message: string, dir = DIR): Filled | undefined {
  const m = message.match(/^\/([a-z][a-z0-9-]*)(?:\s+([\s\S]*))?$/);
  if (!m) return undefined;
  let file: string;
  try { file = readFileSync(join(dir, m[1] + ".md"), "utf8"); } catch { return undefined; }
  const [, head, body] = file.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/) ?? ["", "", file];
  const uses = head.match(/^uses: *(.+)$/m)?.[1].trim() ?? "";
  const shows = head.match(/^shows: *(\S+)$/m)?.[1] ?? "";
  if (!uses && !shows) return undefined; // an ordinary one: pi fills it in
  let given = (m[2] ?? "").trim(), language = "";
  // "to French: ..." where the command asks for a language: ${language:-the usual one}
  if (body.includes("${language")) given = given.replace(/^(?:in)?to ([a-z]+(?: [a-z]+)?)\s*(?::|$)\s*/i, (_, l) => { language = /^portuguese$/i.test(l) ? "Brazilian Portuguese" : l; return ""; });
  const cut = Math.max(0, given.length - MOST);
  const text = body.replace(/\$\{language:-([^}]*)\}/g, (_, other) => language || other).replace(/\$\{@:-([^}]*)\}/g, (_, other) => (given ? given.slice(0, MOST) : other)).trim();
  return { name: m[1], uses, shows, text: shows ? given : text, cut };
}

/** A change to the text just written ("shorter", "in Portuguese"), not a new question. */
export const revises = (prompt: string) => prompt.length < 200 && !/\b(theme|laptop|network|wi-?fi|service|sound)\b/i.test(prompt)
  && /^\s*(please |now |ok,? |can you |could you )*(make (it|this|that|them)|write (it|this)|say|shorten|shorter|longer|simpler|more |less |in (english|portuguese|spanish|\w+ words)|add |remove |leave out|drop |translate|rewrite|rephrase|without )/i.test(prompt);

const DOING = "fix|edit|change|update|replace|rename|move|copy|delete|remove|run|execute|install|open|play|convert|compress|extract|unzip|resize|chmod|write|add|append|sort|save|set|use|make|create";
/** He wants something done with a file ("rename @x"), not something from it. */
export const changes = (prompt: string) => new RegExp(`^\\s*(please |now |ok,? |can you |could you |i (want|need) (you )?to )*(${DOING})\\b|\\b(and|then|to) (${DOING})\\b`, "i").test(prompt)
  && !/^\s*(what|which|who|when|where|why|how (much|many|long)|does|is|are|summarize|explain|translate|list|compare)\b/i.test(prompt);

/** After a file: a question is still about the file, unless it is plainly about this laptop.
 *  `known` is whether the checks or a feature know its words ("wifi", "sound"). */
export const aboutFile = (prompt: string, known: boolean) => prompt.length < 300
  && !(known && /\b(my|me|laptop|computer|machine|here|now|today|working|works?|slow|down|broken|on|off)\b/i.test(prompt)) && !/\b(my|this|the) (laptop|computer|machine)\b/i.test(prompt);
