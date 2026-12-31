about: keyboard shortcuts: what one does, or adding one
when: \b(keybind\w*|key binding|shortcut|hotkey)\b|\b(super|ctrl|alt) ?\+ ?\w+
---
- Daniel's key bindings are in `~/repos/daniel/omarchy-overrides/overrides/omarchy-overrides.lua`, one line each. Never `bindings.lua` or `hyprland.conf`.
- The form is always three strings, keys, name, command: `o.bind("SUPER + F12", "Music", "xdg-terminal-exec -e ncmpcpp")`. `xdg-terminal-exec -e` is for programs that run in a terminal.
- Answer with that file's whole path, the line, and whether the keys are free. To see what a key does: `grep -n "F12" <that file>`.
- Hyprland reads the file again when it is saved.
