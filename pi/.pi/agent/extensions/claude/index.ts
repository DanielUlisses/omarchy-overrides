// /claude <request>: hands the last answer and a request over to a Claude session in the
// background. The one thing here that sends something off this laptop, so Daniel sees the
// whole text, can change it, and says yes each time. The model can not start it.
//   /claude <request>   or "forward this to claude to ..."
//   /claude open        the last session, in a new window
//   /claude waiting     requests kept while offline

import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";
import { spawn } from "node:child_process";
import { keep, last, online, packed, remember, sent, start, state, title, waiting, wanted } from "./send.ts";

const text = (content: unknown) => (Array.isArray(content) ? content.map((c) => (c?.type === "text" ? c.text : "")).join("\n") : String(content ?? ""));
const SEND = "Yes, send it", LATER = "Keep it for later", NO = "No";

export default function (pi: ExtensionAPI) {
  let watching: NodeJS.Timeout | undefined;
  const stop = () => { if (watching) clearInterval(watching); watching = undefined; };
  pi.on("session_shutdown", async () => stop());
  pi.on("session_start", async (_event, ctx) => { const l = last(); if (l && !l.told && l.age < 30 && ctx.hasUI) watch(l.id, ctx); });

  function watch(id: string, ctx: ExtensionContext) {
    stop();
    let asked = 0;
    watching = setInterval(async () => {
      const now = await state(id);
      if (now === "busy" && ++asked < 180) return; // half an hour
      stop();
      if (now === "busy" || !now) return;
      remember(id, true);
      const say = now === "done" ? "Claude is done" : "Claude is waiting for you";
      ctx.ui.notify(`${say}. Open it: /claude open`, "info");
      spawn("notify-send", ["-a", "pi", say, "SUPER + P, then /claude open"], { stdio: "ignore" }).on("error", () => {});
    }, 10000);
    watching.unref();
  }

  async function offer(whole: string, ctx: ExtensionContext, kept = "") {
    const final = (await ctx.ui.editor("This is all that goes to Claude. Change it if you like:", whole))?.trim();
    if (!final) return ctx.ui.notify("Nothing was sent.", "info");
    const up = await online();
    const pick = await ctx.ui.select(`${up ? "Send" : "You are offline. Keep"} these ${final.length} characters ${up ? "to Claude? They leave this laptop." : "to send later?"}`, up ? [SEND, LATER, NO] : [LATER, NO]);
    if (pick !== SEND && pick !== LATER) return ctx.ui.notify("Nothing was sent.", "info");
    let file = "";
    try { file = keep(final); } catch (e) { return ctx.ui.notify(`Not sent, it could not be saved: ${(e as Error).message}`, "warning"); }
    if (kept) sent(kept); // the one just saved takes its place
    if (pick === LATER) return ctx.ui.notify("Kept. Send it with /claude waiting", "info");
    ctx.ui.notify("Starting Claude...", "info");
    const { id, error } = await start(final);
    if (!id) return ctx.ui.notify(`Claude did not start: ${error}\nThe request is kept: /claude waiting`, "warning");
    sent(file);
    remember(id, false);
    watch(id, ctx);
    ctx.ui.notify(`Claude is working on it (${title(final)}). I'll say when it is done. Open it now: /claude open`, "info");
  }

  async function hand(request: string, ctx: ExtensionContext) {
    if (!ctx.hasUI) return;
    let question = "", answer = "";
    for (const e of ctx.sessionManager.getBranch()) {
      if (e.type !== "message") continue;
      const said = text((e.message as { content?: unknown }).content);
      if (e.message.role === "user") question = said;
      if (e.message.role === "assistant" && said.trim()) answer = said;
    }
    await offer(packed(request, question, answer), ctx);
  }

  pi.on("input", async (event, ctx) => {
    const request = event.source === "extension" ? "" : wanted(event.text);
    if (!request || !ctx.hasUI) return undefined;
    await hand(request, ctx);
    return { action: "handled" as const };
  });

  pi.registerCommand("claude", {
    description: "Hand the last answer to Claude: /claude draft an email from this. Also: open, waiting",
    getArgumentCompletions: (prefix: string) => [{ value: "open", label: "open", description: "The last session, in a new window" }, { value: "waiting", label: "waiting", description: "Requests kept while offline" }].filter((x) => x.value.startsWith(prefix)),
    handler: async (args, ctx) => {
      const request = args.trim();
      if (!request) return ctx.ui.notify("Say what Claude should do with the last answer: /claude draft an email from this", "info");
      if (request === "open") {
        const id = last()?.id;
        if (!id) return ctx.ui.notify("Nothing was sent yet. All sessions: claude agents", "info");
        spawn("xdg-terminal-exec", ["-e", "bash", "-ic", `claude attach ${id}; exec bash`], { detached: true, stdio: "ignore" }).on("error", () => ctx.ui.notify(`Open it with: claude attach ${id}`, "info")).unref();
        return;
      }
      if (request === "waiting") {
        const all = waiting();
        if (!all.length) return ctx.ui.notify("Nothing is waiting.", "info");
        const names = all.map((w, i) => `${i + 1}. ${title(w.text)}`);
        const one = all[names.indexOf((await ctx.ui.select("Which one?", names)) ?? "")];
        return one ? offer(one.text, ctx, one.file) : undefined;
      }
      await hand(request, ctx);
    },
  });
}
