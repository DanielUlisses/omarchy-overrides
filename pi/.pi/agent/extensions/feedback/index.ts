// What went right and wrong, kept for a later review: /feedback <note> saves the last
// question with Daniel's note, and a question the harness had nothing for, or an answer
// answer-check sent back, is saved by itself. The model sees none of this. The files stay
// on this laptop: pi/feedback is ignored by git.

import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { bashReason, pathReason } from "../local-guard/rules.ts";
import { type Exchange, missed, save } from "./log.ts";

const MOST = 1500; // characters kept of one tool result
const text = (content: unknown) => (Array.isArray(content) ? content.map((c) => (c?.type === "text" ? c.text : "")).join("\n") : String(content ?? ""));

export default function (pi: ExtensionAPI) {
  let last: Exchange | undefined;
  let found: { prompt: string; route: Record<string, unknown> } | undefined; // first-look's choice
  pi.on("session_start", async () => { last = undefined; });
  pi.on("before_agent_start", async (event) => {
    if (event.messageType === "user") last = { question: event.prompt, route: {}, tools: [], corrections: [], warned: false, answer: "" };
    return undefined;
  });
  pi.events.on("pi-local:route", (data) => { found = data as typeof found; });
  pi.events.on("pi-local:check", (data) => {
    const { wrong, warned } = data as { wrong: string[]; warned: boolean };
    last?.corrections.push(wrong);
    if (last && warned) last.warned = true;
  });

  pi.on("tool_execution_end", async (event, ctx) => {
    const call = last?.tools.find((t) => t.id === event.toolCallId);
    if (!call) return;
    const input = call.input as Record<string, unknown>;
    const why = call.tool === "bash" ? bashReason(String(input.command ?? "")) : input.path ? pathReason(call.tool, String(input.path), ctx.cwd) : "";
    call.error = event.isError;
    call.result = /password/.test(why) ? "(not kept: may hold a password, token or key)" : text(event.result?.content).slice(0, MOST);
  });
  pi.on("tool_execution_start", async (event) => {
    last?.tools.push({ id: event.toolCallId, tool: event.toolName, input: event.args, result: "", error: false });
  });

  pi.on("agent_settled", async (event, ctx) => {
    if (!last) return;
    if (found?.prompt === last.question) last.route = found.route; // either extension may load first
    for (const entry of ctx.sessionManager.getBranch()) {
      if (entry.type !== "message" || entry.message.role !== "assistant") continue;
      const said = text(entry.message.content);
      if (said.trim()) last.answer = said;
    }
    const why = event.aborted ? [] : missed(last);
    if (why.length) save("misses.jsonl", { why, ...last });
  });

  pi.registerCommand("feedback", {
    description: "Say what was right or wrong with the last answer: /feedback it named the wrong service",
    handler: async (args, ctx) => {
      const note = args.trim();
      if (!last) return ctx.ui.notify("Nothing to comment on yet: ask something first.", "info");
      if (!note) return ctx.ui.notify("Say what was right or wrong: /feedback it named the wrong service", "info");
      const failed = save("feedback.jsonl", { note, ...last });
      ctx.ui.notify(failed ? `Not saved: ${failed}` : "Saved with the question, what was looked up and the answer.", failed ? "warning" : "info");
    },
  });
}
