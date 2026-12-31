// Before pi settles, looks up every command in the answer (check.ts). One that can't
// work goes back to the model to correct, twice at most; what is still wrong after
// that is shown to Daniel, so a wrong command never looks like a checked one.

import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { falseClaim } from "../first-look/look.ts";
import { bashReason } from "../local-guard/rules.ts";
import { problems } from "./check.ts";

const TRIES = 2;

export default function (pi: ExtensionAPI) {
  let tries = 0, changed = false;
  let before: string[] = []; // what was wrong with the answer it was asked to correct
  pi.on("input", async () => { tries = 0; changed = false; before = []; return undefined; });
  pi.on("tool_result", async (event) => {
    if (!event.isError && (event.toolName !== "bash" ? !["read", "ask"].includes(event.toolName) : bashReason(String((event.input as { command?: string }).command ?? "")))) changed = true;
    return undefined;
  });

  pi.on("agent_before_settle", async (event, ctx) => {
    const last = ctx.sessionManager.getBranch().filter((e) => e.type === "message").at(-1);
    const message = last?.type === "message" ? last.message : undefined;
    if (message?.role !== "assistant" || message.stopReason === "aborted" || message.stopReason === "error") return undefined;
    const answer = message.content.map((c) => (c.type === "text" ? c.text : "")).join("\n");
    const wrong = problems(answer);
    const claim = changed ? "" : falseClaim(answer);
    if (claim) wrong.push(claim);
    // Asked to correct, it sometimes looks things up and then says nothing.
    const silent = !answer.trim() && before.length > 0;
    if (silent) wrong.push(...before);
    before = wrong;
    if (!wrong.length) return undefined;
    pi.events.emit("pi-local:check", { wrong, warned: tries >= TRIES }); // for the misses log
    const list = wrong.map((p) => "- " + p).join("\n");
    if (tries >= TRIES) {
      if (ctx.hasUI) ctx.ui.notify(`Do not run this answer as it is:\n${list}`, "warning");
      else console.log(`\nDo not run this answer as it is:\n${list}`);
      return undefined;
    }
    tries++;
    if (ctx.hasUI) ctx.ui.notify("Correcting the answer: it does not match this laptop.", "info");
    return {
      entries: [...event.entries, {
        type: "custom_message" as const,
        customType: "answer-check",
        content: silent ? `You wrote no answer. Write the whole corrected answer now, with no more commands. It had these mistakes:\n${list}` : `Your answer was checked on this laptop and has mistakes:\n${list}\n\nLook up what is right with a read-only command (\`omarchy <group> --help\`, \`command -v\`, \`<command> --help\`). Then write the whole answer again, corrected, without mentioning this check.`,
        display: false,
      }],
      continue: true,
    };
  });
}
