// What a local model may do without asking. Everything not known to be
// read-only is asked about, so a command nobody thought of is asked about too.

import { realpathSync } from "node:fs";
import { homedir } from "node:os";
import { basename, dirname, resolve } from "node:path";

const READ_ONLY = new Set([
  "ls", "cat", "head", "tail", "wc", "grep", "rg", "stat", "file", "du", "df", "free", "uname", "uptime", "date", "id",
  "whoami", "pwd", "echo", "printf", "which", "type", "sort", "uniq", "cut", "tr", "column", "jq", "basename", "dirname",
  "realpath", "readlink", "lscpu", "lsblk", "lspci", "lsusb", "ps", "pgrep", "sensors", "true", "test", "[", "cd", "diff", "cmp",
  "sha256sum", "shellcheck", "man", "nproc", "ss", "find", "hostname", "seq", "tac", "nl", "tree",
]);

// Programs that read or change something depending on their arguments.
const READ_ONLY_CALLS: RegExp[] = [
  /^git (status|log|diff|show|rev-parse|blame|ls-files)\b/,
  /^ip( -\S+)* (addr|a|address|link|route|r|neigh)( show\b.*| list\b.*)?$/,
  /^nmcli( -\S+( [\w.,-]+)?)* (device|dev|d|connection|con|c|general|g)( (status|show)\b.*)?$/,
  /^systemctl( --user)? (status|is-active|is-enabled|list-units|list-timers|cat|show)\b/,
  /^pacman -(Q|Si|Ss)\w*\b/,
  /^hostnamectl( status)?$/,
  /^omarchy (commands|version|(theme|font) (list|current))( --(json|markdown|all|check))*$/,
  /^omarchy( [a-z][a-z-]*){0,3} --help$/,
  /^ollama (list|ps|show)\b/,
  /^hyprctl( -j)? (monitors|clients|workspaces|binds|layers|version|activewindow|devices)( -j)?$/,
  /^bash -n [^\s]+$/,
  /^audio-check( speakers)?$/,
  /^theme-check$/,
  /^tickets-list( [\w-]+)?$/,
  /^pactl( (-f|--format)[ =]?json)? (info|stat|get-default-(sink|source)|get-(sink|source)-(volume|mute) [\w.@-]+|list( short)?( (sinks|sources|cards|modules|clients|sink-inputs|source-outputs))?( short)?)$/,
  /^(laptop|net)-check( [\w.-]+)?$/,
  /^wiki( --page)?( [\w."'-]+)+$/,
  /^command -v [\w.-]+$/,
  /^journalctl( (--user|--no-pager|-q|-b|-r|-e|-x|-p \w+|-n \d+|-u [\w@.-]+|--since \S+))*$/,
  /^coredumpctl (list|info)( [\w.-]+)*$/,
  /^net-static --print( [\w.:\/-]+){1,3}$/,
];

// Flags that make a reading program write or run something.
const UNSAFE_FLAGS: Record<string, RegExp> = {
  find: /\s-(delete|exec|execdir|ok|okdir|fprint\w*|fls)\b/,
  sort: /\s(-\w*o|--output|--compress-program)/,
  rg: /\s--pre\b/,
  date: /\s(-s|--set)\b/,
  file: /\s(-C|--compile)\b/,
  git: /\s(--output|--ext-diff|--textconv|-c)\b/,
  ss: /\s(-\w*K|--kill)\b/,
  hostname: /hostname\s+\S/,
  tree: /\s-o\b/,
  uniq: /\s[^-\s]\S*\s+[^-\s]\S*/,
  man: /\s(-P|--pager|-H|--html)/,
};

// Secrets: asked about even to read.
const SECRET = /(\.ssh\b|\.gnupg\b|\.aws\b|\.azure\b|\.kube\b|credentials|\.env\b|secret(?!ary)|token|password|\.netrc|\.pgpass|id_(rsa|ed25519)|\.pem\b|\.key\b|1password|keyrings|\/proc\/\S*\/environ)/i;

/** Why a shell command needs a yes, or "" when it only reads. `more`: a pattern of whole
 *  commands that only read too, from the feature in use. */
export function bashReason(command: string, more = ""): string {
  const cmd = command.trim();
  if (/\bsudo\b|\bpkexec\b|\bdoas\b/.test(cmd)) return "runs as root";
  if (/^grep '\^Host dev-' ~\/\.ssh\/config$/.test(cmd)) return "";
  if (SECRET.test(cmd)) return "may read a password, token or key";
  // Harmless redirections go first; any other one writes a file.
  const plain = cmd.replace(/\s*(2|&|1)?>\s*\/dev\/null/g, "").replace(/\s*2>&1/g, "");
  if (/[<>]/.test(plain)) return "writes to a file or reads through a redirection";
  if (/`|\$\(/.test(plain)) return "runs a command inside another";
  // A | or ; inside quotes joins nothing. Left alone where quoting is hard to be sure of.
  const flat = /#|\$['"]/.test(plain) ? plain : plain.replace(/\\.|'[^']*'|"(?:[^"\\]|\\.)*"/gs, (q) => q.replace(/[|;&\n]/g, " "));
  for (const piece of flat.split(/\|\||&&|[|;&\n]/)) {
    const call = piece.trim().replace(/\s+/g, " ");
    if (!call) continue;
    const name = call.split(" ")[0];
    if (UNSAFE_FLAGS[name]?.test(" " + call.replace(/["'\\]/g, ""))) return `${name} can change things with these options`;
    if (READ_ONLY.has(name) || READ_ONLY_CALLS.some((r) => r.test(call)) || (more && new RegExp(`^(${more})$`).test(call))) continue;
    return `runs ${name}`;
  }
  return "";
}

function real(path: string): string {
  try { return realpathSync(path); } catch { return resolve(realParent(path), basename(path)); }
}
function realParent(path: string): string {
  const up = dirname(path);
  return up === path ? path : real(up);
}

/** Why reading, writing or editing this path needs a yes, or "". */
export function pathReason(tool: string, path: string, cwd: string): string {
  const full = real(resolve(cwd, path.replace(/^@/, "").replace(/^~(?=\/|$)/, homedir())));
  if (SECRET.test(full)) return "may hold a password, token or key";
  if (tool === "read" || tool === "ls" || tool === "grep" || tool === "find") return "";
  const here = real(cwd);
  // The home folder itself is not a work folder: its dotfiles run at login.
  if (here !== homedir() && here !== "/" && full.startsWith(here + "/")) return "";
  return "is outside the folder you are working in";
}
