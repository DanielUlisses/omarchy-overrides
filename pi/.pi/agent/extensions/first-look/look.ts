// Picks what to look up before the model starts. A small model guesses which command to
// run, and guesses wrong; which check fits a question is easy to decide here instead.

export interface Command { route: string; summary: string; args?: string; examples?: string[]; hidden?: boolean }

const NETWORK = /\b(networks?|connections?|internet|wi-?fi|dns|dhcp|vpn|tailscale|ethernet|cable|router|gateway|offline|no connection|connection (is|keeps|drops?|lost)|disconnect\w*|ping|subnet|static ip)\b/i;
const TROUBLE = /\b(slow|sluggish|lag\w*|memory|ram|swap|cpu|hot|fans?|freez\w*|frozen|hang\w*|stuck|crash\w*|unresponsive|badly|misbehav\w*|disk (is )?(full|space)|services?|laptop feels)\b/i;
const SOUND = /\b(mic|microphone|sound|audio|speakers?|headset|headphones?|volume|muted?|hear)\b/i;
const HOST = /\b(?:\d{1,3}\.){3}\d{1,3}\b(?!\/)/g;
// Writing a script or changing a file is work, not a question about this laptop now.
const MAKING = /\b(write|create|generate)\b.*\b(script|file|function|program|\w+\.sh)\b/i;

const HOWTO = /\b(how (do|can|to)|why|error|fail\w*|not working|does(n't| not) work|can(no|')t|configure|set ?up|enable|disable|install)\b/i;
const MINE = /\b(meetings?|calls?|devbox\w*|tickets?|todoist|jira|hours|calendar|mail|client|omarchy|theme|keybinding|super ?\+)\b/i;
/** Whether the Arch Wiki may know: a how-to or an error, not Daniel's own things or Omarchy's. */
export function wikiFor(prompt: string): string[] {
  if (!HOWTO.test(prompt) || MAKING.test(prompt) || MINE.test(prompt)) return [];
  const words = [...new Set(prompt.toLowerCase().match(/[a-z0-9][a-z0-9_.-]{2,}/g) ?? [])].filter((w) => !STOP.has(w));
  return words.length > 1 && words.length < 14 ? words : [];
}

// Where to look, only when the topic comes up: in AGENTS.md these would cost context in
// every question, and be forgotten by the time one needs them.
const HINTS: [RegExp, string][] = [
  [/\b(keybind\w*|key binding|shortcut|hotkey)\b|\b(super|ctrl|alt) ?\+/i,
    'Daniel\'s key bindings are all in ~/repos/daniel/omarchy-overrides/overrides/omarchy-overrides.lua, one line each, not in bindings.lua. The form: o.bind("SUPER + F9", "Name", "command"). For a program that runs in a terminal the command is "xdg-terminal-exec -e program". Search that file for the keys first: a new line must not take keys already in use.'],
  [/\b(top ?bar|bar|dock|launcher|notifications?)\b.*\b(disappear\w*|gone|missing|frozen|stuck|not (showing|working)|back|broken)\b|\b(disappear\w*|gone|missing|lost|frozen)\b.*\b(top ?bar|bar|dock)\b/i,
    "The bar, launcher and notifications are one program, the Omarchy shell. When one is gone or frozen, the fix is `omarchy restart shell`. If the bar is still hidden after that, it was toggled off, and `omarchy toggle bar off` shows it again (off shows, on hides)."],
];
export function hintsFor(prompt: string): string[] { return HINTS.filter(([when]) => when.test(prompt)).map(([, what]) => what); }

/** The address to give this laptop's wired card, when that is what is asked: "" when the
 *  request is about something else, "?" when it names no address. /24 when it gives none. */
export function fixedAddress(prompt: string): string {
  const topic = /\b(static|fixed|manual)\b.{0,20}\b(ip|address)\b|\b(ip|address)\b.{0,20}\b(static|fixed|manually)\b|\b(without|no) dhcp\b|\b(set|assign|give|put|add|configure|change)\b.{0,40}\b(ip|address)\b/i.test(prompt);
  if (!topic || /\b(remove|undo|delete|what is|show|find)\b/i.test(prompt)) return "";
  const found = prompt.match(/\b((?:\d{1,3}\.){3}\d{1,3})(\/\d{1,2})?(?![\d.])/);
  return found ? found[1] + (found[2] ?? "/24") : "?";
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
  if (SOUND.test(prompt)) out.push(["audio-check"]);
  if (NETWORK.test(prompt)) out.push(["net-check"]);
  if (NETWORK.test(prompt) || /\b(reach|connect|access|answer)/i.test(prompt)) for (const ip of prompt.match(HOST) ?? []) out.push(["net-check", ip]);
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
  constructor(most = 10) { this.most = most; }
  reset() { this.seen.clear(); this.count = 0; }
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
  const m = answer.match(/\b(I(?:'ve| have)? (?:just |now |already )?(?:ran|restarted|fixed|killed|stopped|started|changed|applied|updated|installed|enabled|disabled|edited|added|removed|set)\b[^.\n]{0,60}|should now be (?:back|working|fixed)\b)/i);
  return m ? `it says "${m[1].trim()}", but nothing was changed: say what Daniel should run instead` : "";
}
