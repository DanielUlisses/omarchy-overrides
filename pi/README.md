# Offline assistant (pi) — UNFINISHED

> **Status, 2026-12-30: in daily use, not finished.** Its answers are often right and
> sometimes wrong. Read a command before you run it. Improvements continue in a separate
> project; start from "What is still wrong" below.

pi on a small Ollama model, as a drop-down on SUPER+P, for when there is no network.
`bin/run-cmd-stow.sh` links this folder into the home folder; `installations/setup-local-ai.sh`
installs the model and the offline Arch Wiki.

## The idea

A 4B model explains well and investigates badly: it guesses which command to run. So the
harness looks first, and the model explains what was found.

| Piece | What it does |
|---|---|
| `extensions/first-look` | Picks the check from the question and runs it before the model starts. Adds hints and real Omarchy commands that fit. Stops loops. `/remember`, `/memories`, `/forget` |
| `extensions/answer-check` | Commands, services and processes named in an answer must exist here. Sends the answer back twice at most, then warns |
| `extensions/local-guard` | Asks before anything not known to only read |
| `extensions/ask` | One short question instead of a guess |
| `extensions/feedback` | `/feedback <note>` saves the last question, what was looked up, the tool calls and the answer with a note. Questions nothing fitted and answers sent back are saved by themselves |
| `bin/pi-local` | pi with its flags, in one place. `pi-local rpc` for other programs |
| `bin/net-check`, `laptop-check`, `audio-check`, `wiki` | Read only, work offline, print a verdict first. Useful without pi too |
| `bin/net-static` | A fixed address on the cable until the next reboot |

## Rules that came out of testing

- Put the conclusion in the check, not in the prompt. Given raw events the model blames the
  wrong thing; given "NOT the laptop" it explains it well.
- A fact that is needed for one topic goes in `HINTS` (`first-look/look.ts`), not in
  `AGENTS.md`: that file is read with every question and the context is 16K.
- Few tools. Fuller packages (oh-my-pi, context-mode, rpiv-ask-user-question) were looked at
  and not installed: their tools and prompts take too much of the context.
- Thinking is off: it was slower and not more often right.

## What is still wrong

- A real command used for the wrong job passes the checks. Seen: a permanent static IP when a
  temporary one was asked for.
- Host that does not answer: it adds a cause of its own to what `net-check` says.
- With no hint for a topic it may still try commands at random before it answers.
- Bash scripts are not reliable: 0 to 2 right out of 3 in the last repeated test.
- `net-static` is tested in an isolated network, not yet with a real cable.
- Drop-down focus on SUPER+P was just fixed and is not confirmed.

## Models compared, 2026-12-30

The baseline is Qwen3.5 4B, text only. Change it only if testing shows the need. Eight
everyday questions, asked once each through this setup:

- **Qwen3.5 4B**: mostly right, uses the tools, fits the GPU, 3 to 47 s an answer.
- **Phi-4-mini**: writes tool calls as text instead of making them, only 73% on the GPU at 16K.
- **Gemma 4 E2B**: fast and small (1.7 GB), but often wrong; once tried to kill the browser unasked.
- Earlier, without this harness: Bonsai 2 9B was right but slow; Bonsai 2 27B, MiMo 9B and
  LFM2.5 8B failed or ran out of time.

## Feedback

`pi/feedback/feedback.jsonl` (notes) and `misses.jsonl` (found by code) are what the harness is
improved from. They stay on this laptop: the folder is ignored by git and not linked into the
home folder. A result that may hold a password is left out.

## Driving it from another program

`bin/pi-local rpc` speaks pi's RPC, JSON lines on stdin and stdout (pi 1.10.0,
`/usr/lib/pi-coding-agent/docs/rpc.md`). `tests/pi/ask.py` is a small working client.

- Split on `\n` only, not with Node's readline. Wait for `agent_settled`, not `agent_end`:
  answer-check may send the answer back in between, so an earlier answer is not the last one.
- `ctx.hasUI` is true, so local-guard and ask work: each sends an `extension_ui_request`
  (`select` or `input`) and waits for an `extension_ui_response` with its id. "Checking first"
  and "Do not run this answer" arrive as `notify`, which wants no response.
- The checks arrive as a `message_end` whose `customType` is `first-look`.
- `/feedback`, `/remember` and the others are sent as a `prompt`; the response says `handled`
  and no `agent_settled` follows.

## Tests

- `tests/pi/run.sh`: the rules, and `net-check` in made-up network failures. Runs no model.
- `tests/pi/ask.py`: asks the model the questions in `questions.yaml`, three times each over
  RPC, and scores the answers by rule. About 16 minutes, on the GPU. pi sees a read-only disk.
  Scores so far: `tests/pi/results.md`.

After a change, quit pi and open it again: it loads all this only when it starts.
