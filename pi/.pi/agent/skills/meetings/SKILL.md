---
name: meetings
description: Find and summarize calls transcribed on this laptop. Use for "the meeting", "the call", decisions, or action items.
---

# Meetings

Files are in `~/.local/share/omarchy-dynamic-island/meetings`, named `<date>-<time>-<title>`:

- `.summary.md`: read this first. It may be missing.
- `.transcript.md`: the full text. It is long.
- `.meta.json`: the title.

Steps:

1. `ls -t ~/.local/share/omarchy-dynamic-island/meetings/*.transcript.md | head` and pick the call.
2. Check its size with `wc -w`. Over 5000 words does not fit: read it in parts with `sed -n '1,150p'` and note the facts of each part.
3. Answer with: decisions, action items with who owns them, open questions.

Use only what the text says. The transcript mishears names, so quote the words when unsure. Read only: never edit or delete these files.
