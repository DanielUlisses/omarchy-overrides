about: the bar, dock, launcher or notifications are gone or frozen
when: \b(top ?bar|bar|panel|dock|launcher|notifications?)\b.*\b(disappear\w*|vanish\w*|gone|missing|frozen|stuck|(not|n't) (showing|working|show)|back|broken)\b|\b(disappear\w*|vanish\w*|gone|missing|lost|frozen)\b.*\b(top ?bar|bar|panel|dock)\b
must: omarchy restart shell
never: omarchy toggle bar on
---
- The bar, dock, launcher and notifications are one program, the Omarchy shell. Gone or frozen: `omarchy restart shell` brings it back.
- Only if the bar is still hidden after that: `omarchy toggle bar off`. It is `off`, because it turns the hiding off.
- Answer with these two commands in this order. Nothing to look up.
