// The recipe tool: runs the tested script that fits what was asked, after a yes, and only
// when code is sure of it (recipes.ts). Otherwise it hands over the commands to paste.

import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { Type } from "typebox";
import { follow, type Match } from "./recipes.ts";

const LASTS = { reboot: "until the next reboot", always: "until it is undone, also after a reboot", once: "" };

export default function (pi: ExtensionAPI) {
  let found: Match | undefined;
  pi.on("before_agent_start", async (event) => {
    if (event.messageType === "user") found = follow(event.prompt, found);
    return undefined;
  });

  pi.registerTool({
    name: "recipe",
    label: "Recipe",
    description: "Run the tested script that was found for this request. It asks Daniel first.",
    parameters: Type.Object({ name: Type.String({ description: "The recipe's name, as given above" }) }),
    executionMode: "sequential",
    async execute(_id, params, _signal, _update, ctx) {
      const say = (text: string, changed = false) => ({ content: [{ type: "text" as const, text }], details: { changed } });
      if (!found || params.name !== found.recipe.name) return say(found ? `Only ${found.recipe.name} fits this request.` : "No recipe fits this request. Say so, and do not make up commands.");
      const { recipe, value, commands, sure, why } = found;
      const paste = `Give Daniel exactly these commands, in one code block:\n\`\`\`bash\n${commands}\n\`\`\``;
      if (!sure || !ctx.hasUI) return say(`Not run: ${why || "nobody is here to allow it"}. ${paste}`);
      const more = [LASTS[recipe.lasts] && `It lasts ${LASTS[recipe.lasts]}.`, recipe.undo && `To undo: ${recipe.undo}.`].filter(Boolean).join(" ");
      const answer = await ctx.ui.select(`It will ${recipe.what.replace(/^a /, "set a ")}.${more ? " " + more : ""} The commands:\n\n${commands.replace(/^/gm, "  ")}\n\nAllow?`, ["Yes, once", "No"]);
      if (answer !== "Yes, once") { pi.events.emit("pi-local:refused", commands); return say(`Daniel did not allow it, so nothing was changed. ${paste}`); }
      const out = await pi.exec(recipe.command[0], [...recipe.command.slice(1), value], { timeout: 60000 });
      return say(`${out.code === 0 && !out.killed ? "Done." : "It FAILED, say so."}\n${(out.stdout + out.stderr).trim().slice(0, 1500)}${recipe.undo ? `\nTo undo: ${recipe.undo}` : ""}`, true);
    },
  });
}
