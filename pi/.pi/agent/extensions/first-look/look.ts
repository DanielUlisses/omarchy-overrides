// Picks what to look up before the model starts. A small model guesses which command to
// run, and guesses wrong; which check fits a question is easy to decide here instead.

import { fixedAddress, MAKING } from "./route.ts";

export interface Command { route: string; summary: string; args?: string; examples?: string[]; hidden?: boolean }

const NETWORK = /\b(networks?|connections?|internet|wi-?fi|dns|dhcp|vpn|tailscale|ethernet|cable|router|gateway|provider|isp|outage|online|offline|no connection|connection (is|keeps|drops?|lost)|disconnect\w*|ping|subnet|static ip)\b/i;
const TROUBLE = /\b(slow|sluggish|lag\w*|memory|ram|swap|cpu|hot|fans?|freez\w*|frozen|froze|hang\w*|stuck|crash\w*|unresponsive|badly|misbehav\w*|(full|space).{0,15}disk|disk.{0,10}(full|space)|services?|laptop feels)\b/i;
const SOUND = /\b(mic|microphone|sound|audio|speakers?|headset|headphones?|volume|muted?|hear)\b/i;
// About what comes out, not what goes in: "nobody can hear me" is the microphone.
const LISTENS = /\bhear(ing)?\b(?! (me|us)\b)|\bno (sound|audio)\b|\b(speakers?|headphones?)\b/i;
const MIC = /\b(mic|microphone)\b.{0,25}\b(not|work\w*|muted?|low|quiet)\b|\bhear me\b/i;
const THEME_NOW = /\b(current|active) theme\b|\b(which|what) theme\b(?!.{0,20}\b(should|can|could|has|looks)\b)|\btheme\b.{0,40}\b(errors?|fail\w*|not (fully |completely )?appl\w+|problem|broke\w*)\b|\b(errors?|fail\w*|problem|went wrong)\b.{0,40}\btheme\b/i;
const HOST = /\b(?:\d{1,3}\.){3}\d{1,3}\b(?!\/)/g;
const HOWTO = /\b(how (do|can|to)|why|error|fail\w*|not working|does(n't| not) work|can(no|')t|configure|set ?up|enable|disable|install)\b/i;
const MINE = /\b(meetings?|calls?|devbox\w*|tickets?|todoist|jira|hours|calendar|mail|client|omarchy|theme|keybinding|super ?\+)\b/i;
/** Whether the Arch Wiki may know: a how-to or an error, not Daniel's own things or Omarchy's. */
export function wikiFor(prompt: string): string[] {
  if (!HOWTO.test(prompt) || MAKING.test(prompt) || MINE.test(prompt)) return [];
  const words = [...new Set(prompt.toLowerCase().match(/[a-z0-9][a-z0-9_.-]{2,}/g) ?? [])].filter((w) => !STOP.has(w));
  return words.length > 1 && words.length < 14 ? words : [];
}

/** The checks for a question, most specific first: argument lists, never a shell string. */
export function checksFor(prompt: string, apps: string[]): string[][] {
  if (fixedAddress(prompt)) return [];
  if (MAKING.test(prompt)) return [];
  const words = new Set(prompt.toLowerCase().match(/[a-z][a-z0-9-]{2,}/g) ?? []);
  const out: string[][] = [];
  const trouble = TROUBLE.test(prompt);
  if (trouble) for (const app of apps) if (words.has(app)) out.push(["laptop-check", app]);
  if (trouble && !out.length && !SOUND.test(prompt)) out.push(["laptop-check"]);
  if (SOUND.test(prompt)) out.push(LISTENS.test(prompt) && !MIC.test(prompt) ? ["audio-check", "speakers"] : ["audio-check"]);
  if (THEME_NOW.test(prompt)) out.push(["theme-check"]);
  if (NETWORK.test(prompt)) out.push(["net-check"]);
  if (NETWORK.test(prompt) || /\b(reach|connect|access|answer|up|down|alive|online)/i.test(prompt)) for (const ip of prompt.match(HOST) ?? []) out.push(["net-check", ip]);
  return out.slice(0, 3);
}

const STOP = new Set("a an the my is are was it its i to of in on for and or not no do does how what which who why when can you me this that with from at by be get got back here there want need should help check quickly please line add edit file change anything command omarchy make work working call say last out did good code show switch turn top laptop desktop computer".split(" "));
const SAME: Record<string, string> = { mic: "microphone", bar: "shell", dock: "shell", topbar: "shell", wifi: "wi-fi", sound: "audio", speaker: "audio", speakers: "audio", microphone: "audio", wallpaper: "background", colors: "theme", disappeared: "restart", gone: "restart", missing: "restart", switch: "set", change: "set", warmer: "nightlight", night: "nightlight", record: "screenrecording", install: "add" };
const stem = (w: string) => w.replace(/(ing|es|s|ed)$/, "");

export function terms(text: string, widen = false): string[] {
  const out: string[] = [];
  for (const w of text.toLowerCase().match(/[a-z][a-z0-9-]+/g) ?? []) {
    if (widen && SAME[w]) out.push(stem(SAME[w]));
    if (!STOP.has(w)) out.push(stem(w));
  }
  return out;
}

/** The real Omarchy commands closest to the question (BM25; the route counts double, and its
 *  group must be named: a shared word in a summary alone brings in unrelated commands). */
export function commandsFor(prompt: string, all: Command[], most = 5): Command[] {
  const docs = all.filter((c) => !c.hidden && !/password|secret|token/.test(c.route)).map((c) => ({ c, t: [...terms(c.route), ...terms(c.route), ...terms(c.summary)] }));
  const mean = docs.reduce((n, d) => n + d.t.length, 0) / (docs.length || 1);
  const wanted = [...new Set(terms(prompt, true))];
  const seen = new Map(wanted.map((w) => [w, docs.filter((d) => d.t.includes(w)).length]));
  return docs.map(({ c, t }) => {
    const route = terms(c.route);
    let score = wanted.includes(route[0]) ? 3 : 0;
    if (!route.some((w) => wanted.includes(w))) return { c, score: 0 };
    for (const w of wanted) {
      const n = t.filter((x) => x === w).length;
      if (n) score += Math.log(1 + (docs.length - seen.get(w)! + 0.5) / (seen.get(w)! + 0.5)) * (n * 2.2) / (n + 1.2 * (0.25 + 0.75 * t.length / mean));
    }
    return { c, score };
  }).filter((x) => x.score > 6).sort((a, b) => b.score - a.score).slice(0, most).map((x) => x.c);
}

/** One call per question that changes nothing it has not already tried. */
export class Limits {
  private seen = new Map<string, number>();
  private count = 0;
  private most: number;
  constructor(most = 8) { this.most = most; }
  reset(most = this.most) { this.seen.clear(); this.count = 0; this.most = most; }
  changed() { this.seen.clear(); }
  stop(tool: string, input: unknown): string {
    const key = tool + JSON.stringify(input).replace(/\s+/g, " ");
    const times = (this.seen.get(key) ?? 0) + 1;
    this.seen.set(key, times);
    if (++this.count > this.most) return "You have looked enough. Answer now, from the results you have. Say in one line what you could not find out.";
    if (times > 1) return "You already ran exactly this; its result is above. Use it, try something different, or answer.";
    return "";
  }
}

/** An answer that says something was done, when nothing that changes anything ran. */
export function falseClaim(answer: string): string {
  const m = answer.match(/\b(I(?:'ve| have)? (?:just |now |already )?(?:ran|restarted|fixed|killed|stopped|started|changed|applied|updated|installed|enabled|disabled|edited|added|removed|set|renamed|moved|copied|deleted|created|saved)\b[^.\n]{0,60}|(?:command|script) (?:has been|was) (?:executed|run) successfully|should now be (?:back|working|fixed)\b)/i);
  return m ? `it says "${m[1].trim()}", but nothing was changed: say what Daniel should run instead` : "";
}
