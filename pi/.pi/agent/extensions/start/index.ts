// What is on the screen when the assistant opens: the commands, each one a button that puts
// it in the prompt, and the keys. It scrolls away with the conversation. The model never sees it.

import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";
import { truncateToWidth } from "@earendil-works/pi-tui";

const NOT = /^(code|llama)$/; // code has its own buttons after an answer; llama is not used here
const KEYS = ["@ finds a file or folder and lets the model read it: what does @contract say about notice?", "alt+c copies a code block, ctrl+x the whole answer, selecting text copies it too", "! before a command runs it yourself, shift+enter starts a new line"];

export default function (pi: ExtensionAPI) {
  pi.on("session_start", async (_event, ctx: ExtensionContext) => {
    if (ctx.mode !== "tui") return;
    const all = pi.getCommands().filter((c) => c.source !== "skill" && !NOT.test(c.name))
      .sort((a, b) => Number(b.source === "prompt") - Number(a.source === "prompt")).map((c) => ({ name: "/" + c.name, says: (c.description ?? "").split(/[:.] /)[0] }));
    const wide = Math.max(0, ...all.map((c) => c.name.length));
    ctx.ui.setHeader((_tui, theme) => ({
      render: (width: number) => [
        "", ...all.map((c) => " " + theme.fg("accent", c.name.padEnd(wide)) + "  " + theme.fg("dim", c.says)),
        "", ...KEYS.map((k) => " " + theme.fg("dim", k)), "",
      ].map((l) => truncateToWidth(l, width)),
      handleMouse(event: { type: string; button: string; x: number; y: number }) {
        const c = all[event.y - 1];
        if (!c || event.button !== "left" || event.x < 1 || event.x > c.name.length) return undefined;
        if (event.type === "press") return { handled: true };
        if (event.type !== "click") return undefined;
        if (ctx.ui.getEditorText().trim()) ctx.ui.notify("The prompt is not empty.", "info");
        else ctx.ui.setEditorText(c.name + " ");
        return { handled: true };
      },
      invalidate() {},
    }));
  });
}
