// The omarchy tool: the model says which command, code checks it against the real list
// (routes.ts), runs it when it only reads, and asks Daniel first when it changes something.

import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { spawnSync } from "node:child_process";
import { Type } from "typebox";
import { commandsFor } from "../first-look/look.ts";
import { check, type Route } from "./routes.ts";

export default function (pi: ExtensionAPI) {
  let all: Route[] | undefined, intent = "";
  pi.events.on("pi-local:route", (data) => { intent = (data as { route: { intent?: string } }).route.intent ?? ""; });

  pi.registerTool({
    name: "omarchy",
    label: "Omarchy",
    description: "Check and run one omarchy command (theme, font, bar, screen, sound, restart, update). Checks that it is real and right first. Asks Daniel before it changes anything.",
    parameters: Type.Object({ command: Type.String({ description: 'Such as: theme set "Tokyo Night"' }) }),
    executionMode: "sequential",
    async execute(_id, params, _signal, _update, ctx) {
      const say = (text: string, changed = false) => ({ content: [{ type: "text" as const, text }], details: { changed } });
      try { all ??= JSON.parse(spawnSync("omarchy", ["commands", "--all", "--json"], { encoding: "utf8", timeout: 5000, maxBuffer: 8e6 }).stdout).commands as Route[]; } catch { return say("The list of omarchy commands can't be read now."); }
      const c = check(params.command, all, (text) => commandsFor(text, all as never, 3) as Route[]);
      if (c.wrong) return say(c.wrong);
      if (!c.reads) {
        if (intent !== "do" || !ctx.hasUI) return say(`Right: \`${c.text}\` is real. It was not run, because Daniel asked how. Give him this command.`);
        const answer = await ctx.ui.select(`It changes something on this laptop:\n\n  ${c.text}\n\nAllow?`, ["Yes, once", "No"]);
        if (answer !== "Yes, once") { pi.events.emit("pi-local:refused", c.text); return say(`Daniel did not allow it, so nothing was changed. Give him the command to run himself: \`${c.text}\`. Then stop.`); }
      }
      const out = await pi.exec("omarchy", c.argv, { timeout: 60000 }); // restarting the sound can take 30 s
      return say(`$ ${c.text}\n${(out.stdout + out.stderr).trim().slice(0, 3000) || (out.code === 0 ? "Done." : "")}${out.code === 0 && !out.killed ? "" : `\nIt FAILED (${out.killed ? "too slow" : out.code}).`}`, !c.reads);
    },
  });
}
