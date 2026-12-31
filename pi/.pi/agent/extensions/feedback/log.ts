// The two files the harness is improved from, one JSON object a line:
// pi/feedback/feedback.jsonl (Daniel's notes) and misses.jsonl (found by code).

import { appendFileSync, mkdirSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

const DIR = process.env.PI_FEEDBACK_DIR ?? join(homedir(), ".omarchy-overrides/pi/feedback");

export interface Exchange {
  question: string;
  /** What first-look chose: checks, hints, commands, wiki words, an address. Empty: nothing fitted. */
  route: Record<string, unknown>;
  tools: { id: string; tool: string; input: unknown; result: string; error: boolean }[];
  /** What answer-check found wrong, one list for each time. */
  corrections: string[][];
  warned: boolean;
  answer: string;
}

/** Why an exchange is worth a look, or nothing. */
export function missed(e: Exchange): string[] {
  const out: string[] = [];
  if (!Object.keys(e.route).length) out.push("no route");
  if (e.warned) out.push("still wrong after the corrections");
  else if (e.corrections.length) out.push("sent back");
  if (!e.answer.trim()) out.push("no answer");
  return out;
}

/** Adds one record; says why when it could not. */
export function save(file: string, record: object): string {
  try {
    mkdirSync(DIR, { recursive: true, mode: 0o700 });
    appendFileSync(join(DIR, file), JSON.stringify({ at: new Date().toISOString(), ...record }) + "\n", { mode: 0o600 });
    return "";
  } catch (error) { return String(error); }
}
