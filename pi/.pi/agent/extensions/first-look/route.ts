// What a question wants, decided by rule before the model reads it: an explanation or a
// change, about this laptop or something else, and which feature it is about.

import { readdirSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

export type Intent = "explain" | "do" | "script" | "unclear" | "claude";

// Writing a script or a file is work, not a question about this laptop now.
export const MAKING = /\b(write|create|generate|make)\b.*\b(script|file|function|program|\w+\.(sh|py))\b|\bscript (the|a|my|this)\b|\b(need|want)\b.{0,20}\bscript\b/i;
const BIG = /\b(refactor\w*|pull request|open an? PR|codebase|unit tests?|(rewrite|migrate|port) (the|my) (app|module|project|repo)|(whole|entire) (repo\w*|project)|push (the|a|my) branch)\b/i;
// "restart it", with nothing before it to say what.
const NOTHING_NAMED = /^\s*(please |can you |could you )*(\w+)( up| off| on| down)? (it|that|this|them)( thing| up| off| on| down| again| now| please)*\s*[.!?]*\s*$|^\s*(it|this|that)( thing)?( is|'s| does)?( not|n't) work(ing|s)?( again| now)?\s*[.!?]*\s*$|^\s*it('s| is)? (broke|broken|failed|crashed|stuck)\s*[.!?]*\s*$/i;
const HANDS_OFF = /\b(do ?n[o']?t|do not|without|not) (run\w*|execut\w*|chang\w*|apply\w*|do anything)|\bgive me (the|a) commands?\b|\b(which|what) (command|file|line|key)\b/i;
const ASKING = /\b(how (do|can|could|would|should|to)|why|what|which|who|where|when|is (it|my|the|there)|are (my|the|there)|does|did|was|were|tell me|show me|explain|check)\b|\?\s*$/i;
const ORDER = /(^|[,.;:!]\s*|\b(and|then|please|you|to) )(restart|reload|bounce|bind|set|turn|switch|enable|disable|start|stop|install|remove|fix|change|add|put|give|assign|open|close|kill|update|make|use|apply|mute|unmute|connect|disconnect)\b/i;

/** Said in words that he wants to know, or that nothing may be changed. */
export const asksOnly = (prompt: string) => HANDS_OFF.test(prompt) || ASKING.test(prompt);

/** Whether Daniel wants to know or wants it done. Only "do" may lead to a change, after a yes. */
export function intentOf(prompt: string): Intent {
  if (BIG.test(prompt)) return "claude";
  if (MAKING.test(prompt)) return "script";
  if (NOTHING_NAMED.test(prompt) && !/^\s*(please )?(do|try|run|show|explain|repeat) /i.test(prompt)) return "unclear";
  if (asksOnly(prompt)) return "explain";
  return ORDER.test(prompt) || /^\s*(yes|ok|okay|sure|do|run|try|go ahead)\b/i.test(prompt) ? "do" : "explain";
}

/** A request about a machine that is not this laptop: its commands would land on the wrong one. */
export function otherMachine(prompt: string): string {
  const m = prompt.match(/\b(?:the|my|a|our|another|that) ((?:\w+ )?(?:machine|server|printer|nas|router|modem|box|vm|host|raspberry pi|desktop pc|phone|tv))\b/i);
  if (!m || /\b(this|my|the) (laptop|computer)\b|\b(ethernet|network|wired|lan|cable)( \w+)? ?(card|port)?\b/i.test(prompt)) return "";
  // Reaching it from here is about this laptop; setting something on it is not.
  return /\b(set|give|assign|change|configure|restart|reboot|install|update|enable|put)\b/i.test(prompt) && !/\b(reach|connect to|access)\b/i.test(prompt) ? m[1] : "";
}

/** The address to give this laptop's wired card, when that is what is asked: "" when the
 *  request is about something else, "?" when it names no address. /24 when it gives none. */
export function fixedAddress(prompt: string): string {
  const topic = /\b(static|fixed|manual)\b.{0,20}\b(ip|address)\b|\b(ip|address)\b.{0,20}\b(static|fixed|manually)\b|\b(without|no) dhcp\b|\b(set|assign|give|put|add|configure|change)\b.{0,40}\b(ip|address)\b|\b(always|must|should)\b.{0,20}\bhave the (ip|address)\b|\b(put|set|assign|give|use)\b.{0,20}\b(\d{1,3}\.){3}\d{1,3}\/\d/i.test(prompt);
  if (!topic || /\b(remove|undo|delete|what is|show|find)\b/i.test(prompt)) return "";
  const found = prompt.match(/\b((?:\d{1,3}\.){3}\d{1,3})(\/\d{1,2})?(?![\d.])/);
  return found ? found[1] + (found[2] ?? "/24") : "?";
}

/** One thing the assistant can do: features/<name>/feature.md, header lines, "---", then the
 *  instructions, which the model reads only for a question on it. Only "about" is needed.
 *    about: what it is for, in one line; decide.ts picks by it
 *    when:  a pattern that settles it at once, without asking the model
 *    check: a command that only reads, run first
 *    tools: the tools it gets, instead of read, bash and omarchy
 *    reads: a pattern of commands of its own that only read, so the guard need not ask
 *    must, never: what every right answer holds, or no right answer does (answer-check) */
export interface Feature { name: string; about: string; when?: RegExp; check: string[]; tools: string[]; reads: string; must: string; never: string; text: string }
const AGENT = process.env.PI_CODING_AGENT_DIR ?? join(homedir(), ".pi/agent");
const DIR = join(AGENT, "features");
export function features(dir = DIR): Feature[] {
  let names: string[] = [];
  try { names = readdirSync(dir).sort(); } catch { return []; }
  return names.flatMap((name) => {
    try {
      const [head, ...text] = readFileSync(join(dir, name, "feature.md"), "utf8").split(/^---$/m);
      const has = (key: string) => head.match(new RegExp(`^${key}: *(.+)$`, "m"))?.[1].trim() ?? "";
      return [{ name, about: has("about"), when: has("when") ? new RegExp(has("when"), "i") : undefined, check: has("check").split(/\s+/).filter(Boolean),
        tools: has("tools").split(/[\s,]+/).filter(Boolean), reads: has("reads"), must: has("must"), never: has("never"), text: text.join("---").trim() }];
    } catch { return []; } // one broken feature does not take the others down
  });
}
/** The feature whose words a question uses most, by name when equal. */
export function featureFor(prompt: string, all = features()): Feature | undefined {
  const hits = (p: Feature) => !p.when ? 0 : [...prompt.matchAll(new RegExp(p.when.source, "gi"))].length;
  return all.map((p) => ({ p, n: hits(p) })).filter((x) => x.n).sort((a, b) => b.n - a.n)[0]?.p;
}

export interface Bind { modmask: number; key: string; description?: string; dispatcher?: string; arg?: string }
const MASK: Record<string, number> = { shift: 1, ctrl: 4, control: 4, alt: 8, super: 64 };
/** Whether the keys a question names are free, from Hyprland's own list of bindings. */
export function keysIn(prompt: string, binds: Bind[]): string {
  const m = prompt.match(/\b(?:(?:super|shift|ctrl|control|alt) ?\+ ?)+[a-z0-9]+\b/i);
  if (!m || !binds.length) return "";
  const parts = m[0].toLowerCase().split(/ ?\+ ?/), key = parts.pop()!;
  const mask = parts.reduce((n, p) => n | MASK[p], 0), name = [...parts, key].map((p) => p.toUpperCase()).join(" + ");
  const used = binds.find((b) => b.modmask === mask && b.key.toLowerCase() === key);
  return used ? `${name} is in use now: ${used.description || `${used.dispatcher} ${used.arg}`}. Say so before the new line, which would do both.` : `${name} is free: nothing uses it now.`;
}

/** What to say about each verdict in what the checks printed (verdicts.md), one line a verdict. */
export function adviceFor(output: string, file = join(AGENT, "verdicts.md")): string[] {
  let rules: [RegExp, string][] = [];
  try { rules = [...readFileSync(file, "utf8").matchAll(/^- `([^`]+)` (.+)$/gm)].map((m) => [new RegExp(m[1]), m[2]]); } catch { return []; }
  const said = (line: string) => {
    for (const [when, text] of rules) { const m = line.match(when); if (m) return text.replace(/\$(\d)/g, (_, n) => m[Number(n)] ?? ""); }
    return "";
  };
  return [...new Set((output.match(/^VERDICT: .*$/gm) ?? []).map(said))].filter(Boolean);
}
