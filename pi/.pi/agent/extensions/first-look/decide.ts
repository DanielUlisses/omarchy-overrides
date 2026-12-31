// Asks the model itself which feature a question is about, when no rule can tell. It reads
// one line a feature, so a new feature needs a folder and no code. The answer can only be
// one of the names. It decides what to read, never what may be changed: that stays in code.

import type { Feature } from "./route.ts";

const OLLAMA = process.env.OLLAMA_URL ?? "http://127.0.0.1:11434";
const OTHER: Record<string, string> = {
  claude: "change an app's code, work on a repository, a pull request",
  general: "a fact, what a command or a word means, a translation, how something works, or anything not above",
  unclear: "wants something done to 'it' or 'that' without saying what, or to another machine",
};

/** The name of a feature, "unclear", "claude", or "" for anything else and when it can't tell. */
export async function decide(prompt: string, all: Feature[], model: string): Promise<string> {
  const topics = { ...Object.fromEntries(all.filter((f) => f.about).map((f) => [f.name, f.about])), ...OTHER };
  const system = `Sort a request to a laptop assistant into one topic.\n${Object.entries(topics).map(([k, v]) => `${k}: ${v}`).join("\n")}\nAnswer with the topic.`;
  try {
    const answer = await fetch(`${OLLAMA}/api/chat`, {
      method: "POST", signal: AbortSignal.timeout(15000), // the first question of the day loads the model
      body: JSON.stringify({ model, stream: false, think: false, options: { temperature: 0, num_predict: 20 },
        messages: [{ role: "system", content: system }, { role: "user", content: prompt.slice(0, 1500) }],
        format: { type: "object", properties: { topic: { enum: Object.keys(topics) } }, required: ["topic"] } }),
    });
    const { topic } = JSON.parse((await answer.json() as { message: { content: string } }).message.content);
    return topic === "general" || !(topic in topics) ? "" : topic;
  } catch { return ""; }
}
