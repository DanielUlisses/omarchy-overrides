// Guard and checks for local models: small ones forget instructions, so the
// rules that matter are kept here and not only in AGENTS.md.
//
// - Asks before a command that is not known to only read, a write outside the
//   work folder, or anything near a secret (rules.ts). No screen: refused.
// - After a shell script is written or edited, runs bash -n and shellcheck and
//   puts what they say in the result, so the model sees its mistake at once.

import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";
import { execFile } from "node:child_process";
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { resolve } from "node:path";
import { bashReason, pathReason } from "./rules.ts";

const no = (what: string) => `Daniel said no, so nothing was changed. No more tools for this question. Do not explain or apologize. Answer with this and nothing else: Not done, nothing was changed. To do it yourself: \`${what}\``;
const PATH_TOOLS = ["read", "write", "edit", "ls", "grep", "find"];

function run(cmd: string, args: string[]): Promise<string> {
  return new Promise((done) => execFile(cmd, args, { timeout: 10000 }, (err, out, errOut) => done(err ? (String(out) + String(errOut)).trim() : "")));
}

export default function (pi: ExtensionAPI) {
  const allowed = new Set<string>();
  let explain = false; // Daniel only asked how or why (first-look decides)
  let reads = ""; // the feature's own commands that only read
  pi.events.on("pi-local:route", (data) => { const d = data as { route: { intent?: string }; reads?: string }; explain = d.route.intent === "explain"; reads = d.reads ?? ""; });

  // After a no, a small model tries variants of the same thing until one is allowed. So a no
  // ends the looking and changing for this question: only the answer is left.
  let refused = "";
  pi.events.on("pi-local:refused", (what) => { refused = no(String(what)); });
  pi.events.on("pi-local:unanswered", () => { refused = "Daniel gave no answer. No more tools for this question: say in one line what you need to know, and stop."; });
  pi.on("before_agent_start", async () => { refused = ""; return undefined; });

  async function ask(ctx: ExtensionContext, key: string, what: string, why: string) {
    if (allowed.has(key)) return undefined;
    if (explain && !/password/.test(why)) return { block: true, reason: `Not run: it ${why}, and Daniel asked to know, not to change anything. Give him the command if it is the right one, or look with one that only reads.` };
    if (!ctx.hasUI) return { block: true, reason: `Not run: it ${why}, and nobody is here to allow it. Find a read-only way, or say what you need.` };
    const answer = await ctx.ui.select(`It ${why}:\n\n  ${what}\n\nAllow?`, ["Yes, once", "Yes, this exact one for the session", "No"]);
    if (answer === "Yes, this exact one for the session") allowed.add(key);
    if (answer?.startsWith("Yes")) return undefined;
    refused = /^(write|edit) /.test(what) ? "Daniel said no, so nothing was changed. No more tools for this question. Do not apologize. Answer in a few lines: the file, and what to put in it." : no(what);
    return { block: true, reason: refused };
  }

  pi.on("tool_call", async (event, ctx) => {
    const input = event.input as Record<string, unknown>;
    if (refused) return { block: true, reason: refused };
    if (event.toolName === "bash") {
      const command = String(input.command ?? "");
      const why = bashReason(command, reads);
      return why ? ask(ctx, "bash " + command, command, why) : undefined;
    }
    if (PATH_TOOLS.includes(event.toolName)) {
      const path = String(input.path ?? ".");
      const why = pathReason(event.toolName, path, ctx.cwd);
      return why ? ask(ctx, `${event.toolName} ${resolve(ctx.cwd, path)}`, `${event.toolName} ${path}`, why) : undefined;
    }
    if (["ask", "omarchy", "recipe"].includes(event.toolName)) return undefined; // the last two ask by themselves
    const what = `${event.toolName} ${JSON.stringify(input).slice(0, 300)}`;
    return ask(ctx, what, what, "uses a tool that is not on the read-only list");
  });

  pi.on("tool_result", async (event, ctx) => {
    if (event.isError || (event.toolName !== "write" && event.toolName !== "edit")) return undefined;
    const path = String((event.input as Record<string, unknown>).path ?? "");
    const full = resolve(ctx.cwd, path.replace(/^~(?=\/|$)/, homedir()));
    let first = "";
    try { first = readFileSync(full, "utf8").split("\n", 1)[0]; } catch { return undefined; }
    if (!full.endsWith(".sh") && !/^#!.*\b(ba)?sh\b/.test(first)) return undefined;
    const syntax = await run("bash", ["-n", full]);
    // Also what shellcheck only mentions: lines that can never run, and unquoted variables.
    const lint = syntax || [await run("shellcheck", ["-S", "warning", "-f", "gcc", full]), await run("shellcheck", ["-i", "SC2317,SC2086", "-f", "gcc", full])].filter(Boolean).join("\n");
    const text = lint ? `Checks found problems. Fix them before you run it:\n${lint.slice(0, 1500)}` : "Checks passed: bash -n, shellcheck.";
    return { content: [...event.content, { type: "text" as const, text }] };
  });
}
