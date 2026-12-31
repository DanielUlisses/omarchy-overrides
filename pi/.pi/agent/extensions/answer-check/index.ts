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
  let written = false; // a text of its own (a summary, an email): what it says is not about this laptop now
  let paste = "", must = "", never = ""; // what the answer must hold or never may, from a recipe or a feature
  pi.events.on("pi-local:route", (data) => { ({ paste = "", must = "", never = "", written = false } = data as { paste?: string; must?: string; never?: string; written?: boolean }); });
  let before: string[] = []; // what was wrong with the answer it was asked to correct
  pi.on("input", async () => { tries = 0; changed = false; before = []; return undefined; });
  pi.on("tool_result", async (event) => {
    if (event.toolName === "omarchy" || event.toolName === "recipe") { if ((event.details as { changed?: boolean } | undefined)?.changed) changed = true; return undefined; }
    if (/^(Daniel said no|Not run)/.test((event.content as { text?: string }[]).map((c) => c.text ?? "").join(""))) return undefined; // refused: nothing changed
    if (!event.isError && (event.toolName !== "bash" ? !["read", "ask"].includes(event.toolName) : bashReason(String((event.input as { command?: string }).command ?? "")))) changed = true;
    return undefined;
  });

  pi.on("agent_before_settle", async (event, ctx) => {
    const last = ctx.sessionManager.getBranch().filter((e) => e.type === "message").at(-1);
    const message = last?.type === "message" ? last.message : undefined;
    if (message?.role !== "assistant" || message.stopReason === "aborted" || message.stopReason === "error") return undefined;
    const answer = message.content.map((c) => (c.type === "text" ? c.text : "")).join("\n");
    const wrong = written ? [] : problems(answer);
    const lost = paste.split("\n").some((l) => l.trim() && !l.startsWith("#") && !answer.includes(l.trim()));
    if (lost) wrong.push(`the commands are missing or changed. They are exactly:\n\`\`\`bash\n${paste}\n\`\`\``);
    if (must && !changed && !answer.includes(must)) wrong.push(`it leaves out the fix for this laptop: \`${must}\``);
    if (never && answer.includes(never)) wrong.push(`\`${never}\` is wrong here, it does the opposite. Look at the facts you were given again`);
    const claim = changed || written ? "" : falseClaim(answer);
    if (claim) wrong.push(claim);
    // It sometimes looks things up, or is asked to correct, and then says nothing.
    const silent = !answer.trim();
    if (silent) wrong.push(...(before.length ? before : ["there was no answer at all"]));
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
        content: silent ? `You wrote no answer. Write the whole answer now, from what you were given and found, with no more tools. What was wrong before:\n${list}` : `Your answer was checked on this laptop and has mistakes:\n${list}\n\nLeave out what does not exist, or look up the right one with one command that only reads. Then write the whole answer again, corrected and short, starting from the facts you were given, without mentioning this check.`,
        display: false,
      }],
      continue: true,
    };
  });
}
