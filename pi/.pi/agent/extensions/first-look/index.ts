// Runs the right read-only check before the model sees the question, and adds the real
// Omarchy commands that fit it (look.ts). Then keeps the model from going round in circles.
// The facts cost context only in the questions that need them.

import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { execFile } from "node:child_process";
import { type Command, Limits, checksFor, commandsFor, fixedAddress, hintsFor, wikiFor } from "./look.ts";
import { fitting, forget, notes, remember } from "./notes.ts";

function run(cmd: string, args: string[], timeout: number): Promise<string> {
  return new Promise((done) => execFile(cmd, args, { timeout, maxBuffer: 4e6 }, (_err, out) => done(String(out).trim())));
}

const APPS = `ps -eo cgroup=,comm= | grep -oE 'app-[^/]*\\.(scope|service)|[^ ]+$' | sed -E 's/\\\\x2d/-/g; s/^app-//; s/-[0-9a-f]+\\.scope$//; s/\\.service$//'`;
/** Words that name something running: "teams-for-linux" gives teams. */
async function apps(): Promise<string[]> {
  const common = new Set(["for", "linux", "com", "org", "google", "desktop", "browser", "the", "memory", "service", "session", "app", "bin", "daemon", "system", "network", "manager"]);
  const words = (await run("bash", ["-c", APPS], 3000)).toLowerCase().split(/[^a-z0-9]+/);
  return [...new Set(words)].filter((w) => w.length > 2 && !common.has(w));
}

/** Packages and services here that carry one of the words: it may be set up already. */
async function already(words: string[]): Promise<string> {
  const fits = (l: string) => words.some((w) => w.length > 3 && l.toLowerCase().includes(w));
  const pick = async (cmd: string, args: string[]) => (await run(cmd, args, 4000)).split("\n").filter(fits).slice(0, 5);
  const units = ["list-units", "--all", "--plain", "--no-legend", "--no-pager"];
  const [packages, system, user] = await Promise.all([pick("pacman", ["-Q"]), pick("systemctl", units), pick("systemctl", ["--user", ...units])]);
  const running = [...system, ...user].map((l) => l.trim().split(/\s+/)).map(([name, , active, sub]) => `${name} is ${active} (${sub})`);
  return packages.length || running.length ? `Already on this laptop:\n${[...packages.map((p) => `package ${p}`), ...running.slice(0, 5)].map((l) => "- " + l).join("\n")}` : "";
}

export default function (pi: ExtensionAPI) {
  const limits = new Limits();
  let commands: Command[] | undefined;

  pi.on("before_agent_start", async (event, ctx) => {
    if (event.messageType !== "user") return undefined;
    limits.reset();
    commands ??= await run("omarchy", ["commands", "--json"], 5000).then((s) => JSON.parse(s).commands as Command[]).catch(() => []);
    const checks = checksFor(event.prompt, await apps());
    if (checks.length && ctx.hasUI) ctx.ui.notify(`Checking first: ${checks.map((c) => c.join(" ")).join(", ")}`, "info");
    const found = await Promise.all(checks.map(async ([cmd, ...args]) => {
      const out = await run(cmd, args, 15000);
      return out && `$ ${[cmd, ...args].join(" ")}\n${out.slice(0, 3200)}`;
    }));
    const parts = found.filter(Boolean);
    if (parts.length) parts.unshift("These checks just ran on this laptop. Their numbers are real and current: answer from them, starting from the VERDICT line. If the verdict says something is fine, say so, even if Daniel thought otherwise.");
    const address = fixedAddress(event.prompt);
    if (address === "?") parts.push("A fixed address is asked for, but no address is given. Use `ask` for it, then run `net-static --print <address>/24` and give its output.");
    else if (address) {
      const lines = await run("net-static", ["--print", address], 5000);
      if (lines) parts.push(`\`net-static --print ${address}\` just made these commands for this laptop, with its real wired card. They are right and tested. Answer with exactly this code block, all lines, nothing changed or added inside it:\n\`\`\`bash\n${lines}\n\`\`\`\nAfter the block write this and stop:\n${/\/\d/.test(event.prompt) ? "" : "I assumed /24. "}It lasts until the next reboot. To undo: \`net-static --undo\`. To do it all in one command: \`net-static ${address}\`.`);
    }
    const words = parts.length ? [] : wikiFor(event.prompt);
    const [here, wiki] = words.length ? await Promise.all([already(words), run("wiki", words, 8000)]) : ["", ""];
    if (here) parts.push(here);
    if (wiki) parts.push("From the offline Arch Wiki. It may be about another setup: use only what fits this question.\n" + wiki.slice(0, 2400));
    const known = fitting(event.prompt);
    if (known.length) parts.unshift("Daniel told you to remember:\n" + known.map((l) => "- " + l).join("\n"));
    const hints = hintsFor(event.prompt);
    if (hints.length) parts.push("How it is on this laptop:\n" + hints.map((h) => "- " + h).join("\n"));
    const near = hints.length || address ? [] : commandsFor(event.prompt, commands);
    if (near.length) parts.push("Omarchy commands that may fit (all real; use one only if it does what was asked):\n" + near.map((c) => `- ${c.route}${c.args ? " " + c.args.slice(0, 80) : ""}: ${c.summary}`).join("\n"));
    const route = { checks: checks.map((c) => c.join(" ")), hints: hints.length, commands: near.map((c) => c.route), wiki: wiki ? words : [], already: here ? words : [], address, remembered: known.length };
    pi.events.emit("pi-local:route", { prompt: event.prompt, route: Object.fromEntries(Object.entries(route).filter(([, v]) => (Array.isArray(v) ? v.length : v))) });
    if (!parts.length) return undefined;
    return { message: { customType: "first-look", content: parts.join("\n\n"), display: false } };
  });

  const say = (text: string, ctx: { ui: { notify(t: string, k: "info"): void } }) => ctx.ui.notify(text, "info");
  pi.registerCommand("remember", { description: "Keep a fact: /remember the office printer is 10.0.0.9", handler: async (args, ctx) => say(remember(args), ctx) });
  pi.registerCommand("memories", { description: "List the facts it keeps", handler: async (_args, ctx) => say(notes().map((l, i) => `${i + 1}. ${l}`).join("\n") || "Nothing remembered yet. Use /remember <fact>.", ctx) });
  pi.registerCommand("forget", { description: "Forget one, by its number in /memories", handler: async (args, ctx) => say(forget(args.trim()), ctx) });

  pi.on("tool_call", async (event) => {
    if (event.toolName === "write" || event.toolName === "edit") limits.changed();
    const reason = limits.stop(event.toolName, event.input);
    return reason ? { block: true, reason } : undefined;
  });
}
