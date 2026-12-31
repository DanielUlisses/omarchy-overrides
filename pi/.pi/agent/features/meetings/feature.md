about: what was said or decided in a transcribed call
when: \b(meetings?|(the|my|last|yesterday'?s) call|transcri\w*|action items?)\b
---
Transcribed calls are in `~/.local/share/omarchy-dynamic-island/meetings`, named `<date>-<time>-<title>`.
1. `ls -t ~/.local/share/omarchy-dynamic-island/meetings/*.summary.md | head`, and pick the call.
2. Read its `.summary.md`. Only when that is missing, the `.transcript.md`: `wc -w` first, and over 5000 words read it in parts with `sed -n '1,150p'`.
3. Answer: decisions, action items with who owns them, open questions.
Use only what the text says. It mishears names: quote when unsure. Never edit or delete these files.
