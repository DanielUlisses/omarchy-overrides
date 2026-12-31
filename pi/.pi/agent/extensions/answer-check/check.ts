// Finds the commands in an answer that can't work on this laptop. A small model
// names commands that sound right; whether they exist can be looked up.

import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { homedir } from "node:os";

const KEYWORDS = new Set(("if then else elif fi for while until do done case esac in function select time { } ! [[ (( " +
  ". : [ alias bg break cd command continue declare echo eval exec exit export false fg getopts hash help history jobs kill let local " +
  "printf pwd read readonly return set shift shopt source test trap true type typeset ulimit umask unalias unset wait").split(" "));
// Words that run the command after them; the flags among them that take a value.
const WRAPPERS = new Set(["sudo", "env", "nohup", "time", "exec", "command", "setsid", "nice", "uwsm-app"]);

export interface Tools {
  exists(name: string): boolean;
  /** What systemd says of the unit, for the user or the system. */
  unit(name: string, user: boolean): "active" | "known" | "";
  alive(pid: string): boolean;
  /** Every route of the omarchy command ("omarchy theme set"), and the arguments it takes. */
  omarchy(): Map<string, string>;
}

let routes: Map<string, string> | undefined;
export const laptop: Tools = {
  exists: (name) => name.includes("/")
    ? existsSync(name.replace(/^~(?=\/)|^\$HOME(?=\/)|^\$\{HOME\}(?=\/)/, homedir()))
    : spawnSync("bash", ["-c", 'command -v -- "$1"', "_", name]).status === 0,
  unit(name, user) {
    const says = (verb: string) => spawnSync("systemctl", [...(user ? ["--user"] : []), verb, "--", name], { stdio: "ignore" }).status === 0;
    return says("is-active") ? "active" : says("cat") ? "known" : "";
  },
  alive: (pid) => existsSync(`/proc/${pid}`),
  omarchy() {
    if (routes) return routes;
    routes = new Map();
    try {
      const out = spawnSync("omarchy", ["commands", "--all", "--json"], { encoding: "utf8", timeout: 5000 }).stdout;
      for (const c of JSON.parse(out).commands) for (const r of [c.route, ...(c.routes ?? []), ...(c.aliases ?? [])]) routes.set(String(r), c.args ?? "");
    } catch { /* no list: omarchy commands go unchecked */ }
    return routes;
  },
};

// A real command on something that is not there: a service or a process.
function targetProblem(words: string[], tools: Tools): string {
  const args = words.slice(1).filter((w) => !w.startsWith("-") && !/[$`*Q{<>]/.test(w));
  if (words[0] === "kill") {
    const gone = args.find((a) => /^\d+$/.test(a) && !tools.alive(a));
    return gone ? `there is no process ${gone} now` : "";
  }
  const verb = words[0] === "systemctl" ? args.shift() : "";
  if (!verb || !/^(start|stop|restart|try-restart|reload|status|enable|disable|cat|show|kill|mask|unmask|is-active|is-enabled|reset-failed)$/.test(verb)) return "";
  const user = words.includes("--user");
  for (const unit of args) {
    // Ollama's package has a system unit too, never started here: the running one counts.
    const here = tools.unit(unit, user), there = here === "active" ? "" : tools.unit(unit, !user);
    if (here && there !== "active") continue;
    return there
      ? `${unit} is a ${user ? "system service: use systemctl without --user" : "user service: use `systemctl --user` without sudo"}`
      : `there is no service called ${unit}`;
  }
  return "";
}

// Other systems' tools, which a small model reaches for from habit, often outside a block.
const FOREIGN = /`(?:sudo )?((?:apt|apt-get|dnf|yum|brew|zypper|snap|service|ifconfig|netstat|nslookup|route|chkconfig) [^`\n]+)`/g;

/** Shell blocks, and inline code that is an omarchy command or another system's tool. */
export function snippets(answer: string): { blocks: string[]; inline: string[] } {
  const blocks: string[] = [];
  const rest = answer.replace(/^[ \t]*```([\w-]*)[^\n]*\n([\s\S]*?)(?:^[ \t]*```|$(?![\s\S]))/gm, (_all, lang: string, code: string) => {
    if (/^(|bash|sh|shell|console|zsh)$/i.test(lang)) blocks.push(code.replace(/^\s*\$ /gm, ""));
    return "\n";
  });
  return { blocks, inline: [...rest.matchAll(/`(omarchy(?:-[\w-]+)? [^`\n]+)`/g), ...rest.matchAll(FOREIGN)].map((m) => m[1]) };
}

function omarchyProblem(words: string[], tools: Tools): string {
  const known = tools.omarchy();
  if (words[0] !== "omarchy") return tools.exists(words[0]) ? "" : `\`${words[0]}\` does not exist on this laptop`;
  if (!known.size || words.length < 2 || /^(-.*|commands|version|help)$/.test(words[1])) return "";
  const plain = words.slice(0, words.findIndex((w, i) => i > 0 && !/^[a-z][a-z0-9-]*$/.test(w)) >>> 0);
  for (let n = plain.length; n > 1; n--) {
    const args = known.get(plain.slice(0, n).join(" "));
    if (args === undefined) continue;
    if (n === plain.length) return "";
    // "use <id> | reset | position [top]": the next word is one of the first words.
    const choices = args.replace(/\[[^\]]*\]|<[^>]*>/g, "").split("|").map((a) => a.trim().split(" ")[0]);
    if (args && (choices.length < 2 || choices.some((c) => !/^[a-z]/.test(c)) || choices.includes(plain[n]))) return "";
  }
  // Cut short by an option, a value or "a|b": right as far as it goes.
  if (plain.length < words.length && plain.length > 1 && [...known.keys()].some((k) => k.startsWith(plain.join(" ") + " "))) return "";
  const group = plain.slice(0, 2).join(" ");
  const inGroup = [...known.keys()].filter((r) => r.startsWith(group + " "));
  if (inGroup.length && (plain.length < 3 || words.includes("--help"))) return "";
  const text = words.slice(0, 4).join(" ");
  return inGroup.length ? `\`${text}\` is not an omarchy command. In that group: ${inGroup.slice(0, 12).join(", ")}`
    : `\`${text}\` is not an omarchy command. \`omarchy commands\` lists them`;
}

export function problems(answer: string, tools: Tools = laptop): string[] {
  const found = new Set<string>();
  const { blocks, inline } = snippets(answer);
  for (const code of inline) { const p = omarchyProblem(code.trim().split(/\s+/), tools); if (p) found.add(p); }

  // A key binding without its name or its command does nothing.
  const binds = answer.matchAll(/\bo\.bind\(([^\n]*)\)/g);
  for (const [all, args] of binds) if ((args.replace(/"(?:[^"\\]|\\.)*"/g, "Q").match(/,/g) ?? []).length < 2) found.add(`\`${all}\` needs three parts: the keys, a name, and the command, like o.bind("SUPER + F12", "Music", "xdg-terminal-exec -e ncmpcpp")`);

  for (const block of blocks) {
    // A script's own usage text names its arguments that way, rightly.
    const hole = block.replace(/^.*\busage\b.*$/gim, "").match(/<[a-z][\w .-]*>|\bYOUR_\w+|\/path\/to\/\S*/i);
    if (hole) found.add(`\`${hole[0]}\` is a placeholder: look the real value up, or ask for it`);
    if (hole) continue; // the shell reads <x> as a redirection
    const syntax = spawnSync("bash", ["-n"], { input: block, encoding: "utf8" });
    if (syntax.status) { found.add(`bash can't read a block: ${String(syntax.stderr).trim().split("\n")[0].slice(0, 160)}`); continue; }
    const own = new Set([...block.matchAll(/^\s*(?:function\s+)?([\w-]+)\s*\(\)/gm)].map((m) => m[1]));
    // Text that is not commands: here-documents, comments and quoted strings.
    const code = block.replace(/<<-?\s*(['"]?)(\w+)\1[^\n]*\n[\s\S]*?\n\s*\2(?=\n|$)/g, "\n").replace(/\\\n/g, " ")
      .replace(/'[^']*'|"(?:\\.|[^"\\])*"/g, "Q").replace(/(^|\s)#[^\n]*/g, "$1");
    for (const piece of code.split(/\|\||&&|(?<!\S)\||\|(?!\S)|[;\n]|\$\(|(?<![<>&\d])&(?!>)/)) {
      const words = piece.trim().replace(/^[({!\s]+/, "").split(/\s+/).filter(Boolean);
      while (words.length && (/^\w+\+?=/.test(words[0]) || /^(then|do|else|if|elif|while|until|!)$/.test(words[0]))) words.shift();
      while (words.length > 1 && WRAPPERS.has(words[0])) {
        words.shift();
        while (words.length && (/^-/.test(words[0]) || /^\w+=/.test(words[0]))) { if (/^-[ugnh]$/.test(words[0])) words.shift(); words.shift(); }
      }
      const name = words[0]?.replace(/\)+$/, "");
      const target = name && targetProblem([name, ...words.slice(1)], tools);
      if (target) found.add(target);
      if (!name || KEYWORDS.has(name) || own.has(name) || !/^[~\w./$-][\w.+/${}-]*$/.test(name) || /^(Q|\$(?!HOME|\{HOME).*|-.*|\d+)$/.test(name) || /\)$/.test(words[0])) continue;
      if (name === "omarchy") { const p = omarchyProblem(words, tools); if (p) found.add(p); continue; }
      if (!tools.exists(name)) found.add(`\`${name}\` does not exist on this laptop`);
    }
  }
  return [...found].slice(0, 6);
}
