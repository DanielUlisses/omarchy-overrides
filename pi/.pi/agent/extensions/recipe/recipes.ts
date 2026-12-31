// Tested scripts for known jobs. Code picks the recipe, fills in its value and decides if it
// may run; the model only explains. A recipe is recipes/<name>.json: a script that takes one
// value and has --print, how long its change lasts, and how to undo it.

import { spawnSync } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { homedir } from "node:os";
import { laptop } from "../answer-check/check.ts";
import { fixedAddress, intentOf, otherMachine } from "../first-look/route.ts";

export interface Recipe { name: string; what: string; slot: "address" | "service"; lasts: "reboot" | "always" | "once"; command: string[]; undo?: string }
export interface Match { recipe: Recipe; value: string; commands: string; sure: boolean; why: string; assumed: string }

const DIR = join(process.env.PI_CODING_AGENT_DIR ?? join(homedir(), ".pi/agent"), "recipes");
export function recipes(dir = DIR): Recipe[] {
  try { return readdirSync(dir).filter((f) => f.endsWith(".json")).map((f) => JSON.parse(readFileSync(join(dir, f), "utf8"))); } catch { return []; }
}

/** How long a change has to last, by the words of the request; "" when it does not say. */
export function duration(prompt: string): "reboot" | "always" | "" {
  if (/\b(temporar\w*|for now|until (i |the |a |next |my )*(reboot|restart))\b|\b(not|n't|no need)\b.{0,30}\b(stay|keep|survive|persist\w*|permanent\w*|last)\b/i.test(prompt)) return "reboot";
  return /\b(always|permanent\w*|persist\w*|survives?|for good|every boot|stays?|keeps?)\b|\bafter (a |the |every |each )?(reboot|restart|boot)/i.test(prompt) ? "always" : "";
}

const VALID = {
  address: (v: string) => /^(\d{1,3}\.){3}\d{1,3}\/(\d|[12]\d|3[0-2])$/.test(v) && v.split("/")[0].split(".").every((n) => Number(n) < 256),
  service: (v: string) => /^[\w@.-]+$/.test(v) && !!(laptop.unit(v, true) || laptop.unit(v, false)),
};
const COMMON = new Set("restart service services please start again stuck system user network time laptop computer dictation".split(" "));
/** The one service a request to restart names, or "". */
export function serviceIn(prompt: string): string {
  if (!/\b(restart|reload|start|bounce)\w*\b/i.test(prompt)) return "";
  const named = [...new Set(prompt.toLowerCase().match(/[a-z][\w@.-]{3,}/g) ?? [])].map((w) => w.replace(/[.,]+$/, "")).filter((w) => !COMMON.has(w) && VALID.service(w));
  return named.length === 1 ? named[0] : "";
}

/** The commands a recipe would run, from its own --print; "" when it can't. */
export function printed(r: Recipe, value: string): string {
  const out = spawnSync(r.command[0], [...r.command.slice(1), "--print", value], { encoding: "utf8", timeout: 5000 });
  return out.status === 0 ? out.stdout.trim() : "";
}

/** The recipe for a request, its value filled in, and whether it may run after a yes. */
export function match(prompt: string, all = recipes()): Match | undefined {
  if (otherMachine(prompt)) return undefined;
  const address = fixedAddress(prompt), lasts = duration(prompt);
  const slot = address ? "address" : "service";
  const value = address || serviceIn(prompt);
  if (!value || value === "?" || !VALID[slot](value)) return undefined;
  const recipe = all.find((r) => r.slot === slot && (slot === "service" || r.lasts === (lasts || "reboot")));
  const commands = recipe && printed(recipe, value);
  if (!recipe || !commands) return undefined;
  // Sure enough to run: asked to do it, the value given in full, and how long it lasts said.
  const guessed = slot === "address" ? [!/\/\d/.test(prompt) && "I assumed /24.", !lasts && "I assumed it may go away at the next reboot."].filter(Boolean).join(" ") : "";
  const why = intentOf(prompt) !== "do" ? "Daniel asked for the commands, not to run them" : guessed ? "something was assumed" : "";
  return { recipe: { ...recipe, what: recipe.what.replace("$value", () => value) }, value, commands, sure: !why, why, assumed: guessed };
}

/** The same, where "yes, do it" goes back to the recipe of the question before. */
export function follow(prompt: string, before: Match | undefined): Match | undefined {
  const now = match(prompt);
  if (now || !before || !/^\s*(yes|ok|okay|sure|please do|do it|run it|go ahead)\b/i.test(prompt)) return now;
  return { ...before, sure: !before.assumed, why: before.assumed && "something was assumed" };
}
