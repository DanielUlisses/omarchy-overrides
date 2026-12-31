// One tool to ask Daniel instead of guessing. Small on purpose: a questionnaire tool
// takes ten times the context, and a small model that may ask often asks too much.

import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { Type } from "typebox";

const MOST = 2;
const OTHER = "Something else (type it)";

export default function (pi: ExtensionAPI) {
  let asked = 0;
  pi.on("input", async () => { asked = 0; return undefined; });

  pi.registerTool({
    name: "ask",
    label: "Ask",
    description: "Ask Daniel one short question, only when his request can mean different things or a value only he knows is missing. Never ask what a command can tell you, or which command to use: he does not know, you find out.",
    parameters: Type.Object({
      question: Type.String(),
      options: Type.Array(Type.String(), { description: "2 to 4 likely answers, best first", maxItems: 4 }),
    }),
    executionMode: "sequential",
    async execute(_id, params, _signal, _update, ctx) {
      const say = (text: string) => ({ content: [{ type: "text" as const, text }], details: {} });
      if (++asked > MOST) return say("You asked enough. Go on with the most likely meaning, and say in one line what you assumed.");
      if (!ctx.hasUI) return say("Nobody is here to answer. Do not invent a value: stop and say what you need to know.");
      const options = [...new Set(params.options.map((o) => o.trim()).filter(Boolean))].slice(0, 4);
      let answer = options.length ? await ctx.ui.select(params.question, [...options, OTHER]) : OTHER;
      if (answer === OTHER) answer = await ctx.ui.input(params.question);
      if (!answer?.trim()) pi.events.emit("pi-local:unanswered", {}); // it would ask again, in other words
      return say(answer?.trim() ? `Daniel answered: ${answer.trim()}` : "Daniel gave no answer. Stop here and say what you need to know.");
    },
  });
}
