// Copying a code block without selecting it. After an answer with code, a row above the
// prompt has a button for each block:
//   [ copy ]        puts the block on the clipboard
//   [ to prompt ]   a single command: puts it in the prompt as "!command", for Enter to run
// Without the mouse: alt+c copies the first block, again the next one; /code 2 copies the second.
// pi has its own for the rest: ctrl+x copies the whole answer, and selecting text copies it.

import { copyToClipboard, type ExtensionAPI, type ExtensionContext } from "@earendil-works/pi-coding-agent";
import { truncateToWidth } from "@earendil-works/pi-tui";
import { type Block, blocks, command, numbered, row } from "./blocks.ts";

const text = (content: unknown) => (Array.isArray(content) ? content.map((c) => (c?.type === "text" ? c.text : "")).join("\n") : String(content ?? ""));

export default function (pi: ExtensionAPI) {
  let now: Block[] = [], next = 0;

  async function copy(i: number, ctx: ExtensionContext) {
    const b = now[i];
    if (!b) return ctx.ui.notify(now.length ? `The last answer has ${now.length} code block(s).` : "The last answer has no code block.", "info");
    try { await copyToClipboard(b.code); } catch (e) { return ctx.ui.notify(`Not copied: ${(e as Error).message}`, "warning"); }
    next = (i + 1) % now.length;
    const lines = b.code.split("\n").length;
    ctx.ui.notify(`Copied${now.length > 1 ? ` block ${i + 1}` : ""}: ${lines > 1 ? `${lines} lines` : b.code.trim().slice(0, 60)}`, "info");
  }

  function show(ctx: ExtensionContext) {
    now = []; next = 0;
    for (const e of ctx.sessionManager.getBranch()) {
      if (e.type !== "message") continue;
      if (e.message.role === "user") now = [];
      const said = e.message.role === "assistant" ? text((e.message as { content?: unknown }).content) : "";
      if (said.trim()) now = blocks(said);
    }
    if (ctx.mode !== "tui") return;
    if (!now.length) return ctx.ui.setWidget("copy", undefined);
    const mine = now;
    ctx.ui.setWidget("copy", (_tui, theme) => ({
      render: (width: number) => row(mine, width).map((l) => truncateToWidth(l.parts.map((p) => theme.fg(p.kind === "button" ? "accent" : "dim", p.text)).join(""), width)),
      handleMouse(event: { type: string; button: string; x: number; y: number; width: number }) {
        const hit = row(mine, event.width)[event.y]?.buttons.find((b) => event.x >= b.from && event.x < b.to);
        if (!hit || event.button !== "left") return undefined;
        if (event.type === "press") return { handled: true }; // or it starts a selection
        if (event.type !== "click") return undefined;
        if (hit.act === "copy") void copy(hit.block, ctx);
        else if (ctx.ui.getEditorText().trim()) ctx.ui.notify("The prompt is not empty.", "info"); // his own text stays
        else ctx.ui.setEditorText("!" + command(mine[hit.block]));
        return { handled: true };
      },
      invalidate() {},
    }));
  }

  pi.on("session_start", async (_event, ctx) => show(ctx));
  pi.on("agent_settled", async (_event, ctx) => show(ctx));
  pi.on("before_agent_start", async (_event, ctx) => { if (ctx.mode === "tui") ctx.ui.setWidget("copy", undefined); });

  pi.registerMarkdownTransformer((markdown, { messageType }) => (messageType === "assistant" ? numbered(markdown) : markdown));
  pi.registerShortcut("alt+c", { description: "Copy the code block of the last answer; again: the next one", handler: async (ctx) => copy(next, ctx) });
  pi.registerCommand("code", {
    description: "Copy a code block of the last answer: /code, /code 2",
    handler: async (args, ctx) => copy(args.trim() ? Number(args) - 1 : 0, ctx),
  });
}
