about: install or enable something, or whether it is installed
when: \b(install(ed)?|enable|set ?up|configure|package)\b
---
- First see if it is there already: `pacman -Q <name>`, `systemctl status <name>`. If it is, say "already" in the first line and stop.
- Packages: `omarchy pkg add <name>`. Never apt, dnf or yum: this is Arch.
