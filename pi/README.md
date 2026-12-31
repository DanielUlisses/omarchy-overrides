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
| `extensions/first-look` | Decides by rule what the question wants (know, do, script, unclear, a job for Claude), runs the check that fits, finds the one feature it is about, and gives the model only what that feature needs. Stops loops. `/remember`, `/memories`, `/forget` |
| `.pi/agent/features/<name>/feature.md` | One thing it can do: what it is for, instructions, tools. See "Adding a feature". They replace the skills: the model forgot to read those |
| `extensions/first-look/decide.ts` | When no rule places a question, the model itself picks the feature from their one-line descriptions, about 0.7 s |
| `.pi/agent/verdicts.md` | What to say about each verdict of the checks. Only the matching line reaches the model |
| `extensions/omarchy-tool` | The tool `omarchy`: checks a command against `omarchy commands --all --json`, runs it when it only reads, asks first when it changes something |
| `extensions/recipe`, `.pi/agent/recipes/*.json` | Known jobs as tested scripts: temporary IP (`net-static`), lasting IP (`net-keep`), restart a service (`service-restart`). Code picks the recipe and fills it in. It runs only after a yes, and only when he asked for it to be done, gave the whole value and said how long it lasts. Otherwise he gets the commands to paste |
| `extensions/answer-check` | Commands, services and processes named in an answer must exist here. Sends the answer back twice at most, then warns |
| `extensions/local-guard` | Asks before anything not known to only read. After a no, no more tools for that question |
| `extensions/ask` | One short question instead of a guess |
| `extensions/feedback` | `/feedback <note>` saves the last question, what was looked up, the tool calls and the answer with a note. Questions nothing fitted and answers sent back are saved by themselves |
| `bin/pi-local` | pi with its flags, in one place. `pi-local rpc` for other programs |
| `bin/net-check`, `laptop-check`, `audio-check`, `theme-check`, `tickets-list`, `wiki` | Read only, work offline, print a verdict first. Useful without pi too |
| `bin/net-static`, `net-keep` | A fixed address on the cable until the next reboot, or for good. `--print` shows the commands, `--undo` |
| `bin/service-restart` | Restarts one service, the user's or the system's. `--print` |

## Adding a feature

Make `.pi/agent/features/<name>/feature.md`. No code is needed: the model picks it by its
`about` line, and reads the instructions only for a question on it.

```
about: things in the house: lights, lamps, room temperature, blinds
tools: bash
reads: home list( \S+)?
---
- The command is `home`. `home list` shows every device and its state. ...
```

Only `about` is needed. `when` is a pattern that settles it at once, for words that leave no
doubt. `check` is a command that only reads and runs first. `tools` replaces read, bash and
omarchy. `reads` is a pattern of its own commands that only read. `must` and `never` are what
every right answer holds, or no right answer does. Keep the instructions under 1300 characters.

What it may change is not decided by the model or the feature: local-guard asks before every
command that is not known to only read. An MCP server's tools are not loaded yet (`--no-mcp` in
`bin/pi-local`): a feature that needs one has to turn it on there, and name its tools in `tools`.

Add its questions to `tests/pi/decide.yaml`; the pretend home there shows how. Add features one
at a time and score all questions after each: a new `about` line can draw questions from another.

## Rules that came out of testing

- Put the conclusion in the check, not in the prompt. Given raw events the model blames the
  wrong thing; given "NOT the laptop" it explains it well.
- A fact that is needed for one topic goes in a feature, not in `AGENTS.md`: that file is
  read with every question and the context is 16K. `run.sh` checks that the commands in them exist.
- Two narrow features beat a broad one. Given facts for three topics, the model answers all three.
- What code can look up (are these keys free, which verdict was it) is looked up by code.
- Few tools. Fuller packages (oh-my-pi, context-mode, rpiv-ask-user-question) were looked at
  and not installed: their tools and prompts take too much of the context.
- Thinking is off: it was slower and not more often right.

## What is still wrong

- A real command used for the wrong job passes the checks.
- With no feature for a topic it may still try commands at random before it answers.
- Bash scripts are not reliable: 0 to 2 right out of 3 in the last repeated test.
- `net-static` is tested in an isolated network, not yet with a real cable. `net-keep` and
  `service-restart` have not been run for real, only with `--print`.
- Drop-down focus on SUPER+P was just fixed and is not confirmed.

## Models compared, 2026-12-30

The baseline is Qwen3.5 4B, text only. Change it only if testing shows the need. Eight
everyday questions, asked once each through this setup:

- **Qwen3.5 4B**: mostly right, uses the tools, fits the GPU, 3 to 47 s an answer.
- **Phi-4-mini**: writes tool calls as text instead of making them, only 73% on the GPU at 16K.
- **Gemma 4 E2B**: fast and small (1.7 GB), but often wrong; once tried to kill the browser unasked.
- Earlier, without this harness: Bonsai 2 9B was right but slow; Bonsai 2 27B, MiMo 9B and
  LFM2.5 8B failed or ran out of time.

## Slash commands, and handing over to Claude

A file `pi/.pi/agent/prompts/<name>.md` is a command `/<name>`, shown in the list when you type `/`.
Its header has `description` and `argument-hint` for that list, and one of these:

- `uses: text`: the text below the header goes to the model with what was typed or pasted
  (`${@:-what to use when nothing is given}`). No checks and no tools, so a pasted text that
  mentions the network starts no network check. "Make it shorter" after it stays with the text.
- `uses: <feature>`: the same, with that feature's facts and tools.
- `shows: <command>`: a command that only reads. Its output is the answer; the model is not asked.

`/claude <request>`, or "forward this to claude to ...", starts a Claude session in the background
with the request and the last answer (`extensions/claude`). It is the only thing here that sends
something off the laptop. It shows the whole text first, to change or refuse, and asks every time.
The session asks before it changes anything. `/claude open` opens it, `/claude waiting` lists what was
kept while offline. The files are in `~/.local/state/pi-local/requests`. Claude Code has to trust the
folder it starts in: `~/repos/daniel`, or `PI_CLAUDE_DIR`.

## On the screen

`extensions/start` lists the commands when pi opens; click one to put it in the prompt. After an
answer with code, `extensions/copy` shows a row for each block: `[ copy ]`, and for a single command
`[ to prompt ]`, which writes it as `!command` for Enter to run. Without the mouse: `alt+c` copies the
first block and then the next, `/code 2` copies the second. pi's own: `ctrl+x` copies the whole
answer, and selecting text copies it.

## Files

`@` in the prompt finds files and folders by any part of the name, in the home folder's own
folders and `repos` (`WHERE` in `extensions/files/files.ts`); `@bank/2026` looks for both words, and
`@~/Doc` or `@/etc/` walks through folders. What it names is read before the model starts: text,
PDF, Word, Excel, slides and OpenDocument; a folder gives its list. Pictures and scans are not read.
`/summarize @report.pdf` works too. A file too long for the model is cut to its start and the
parts that share words with the question, and a notice says how much of it was read. For "rename
@x" or "fix @x" the model gets the path and its tools instead. A file that may hold a password or a
key is only read after a yes. All of it stays on this laptop.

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
  (`select` or `input`) and waits for an `extension_ui_response` with its id. What asks to change something is a `select`
  with the title `reason:\n\n  command\n\nAllow?` and options that start with Yes or No; the Island
  reads that form. "Checking first"
  and "Do not run this answer" arrive as `notify`, which wants no response.
- The checks arrive as a `message_end` whose `customType` is `first-look`.
- `/feedback`, `/remember` and the others are sent as a `prompt`; the response says `handled`
  and no `agent_settled` follows.

## Tests

- `tests/pi/run.sh`: the rules, and `net-check` in made-up network failures. Runs no model.
- `tests/pi/ask.py`: asks the model the questions in `questions.yaml`, three times each over
  RPC, and scores the answers by rule. About 8 minutes, on the GPU. `--questions fresh.yaml`
  asks ones the setup was not adjusted to, `--questions asked.yaml` the ones Daniel got a wrong
  answer to: add one there when `/feedback` says so. pi sees a read-only disk.
  Scores so far: `tests/pi/results.md`.

A new extension, feature, recipe or prompts folder has to be linked first: `bin/run-cmd-stow.sh`.
After a change, quit pi and open it again: it loads all this only when it starts.
