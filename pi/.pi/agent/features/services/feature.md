about: restart or look at one service that runs in the background
when: \b(services?|daemon|systemd|dictation|voxtype|ollama)\b
---
- Daniel's own services (voxtype for dictation, ollama): `systemctl --user restart <name>`, without sudo. Logs: `journalctl --user -u <name> -n 30`.
- The system's: `sudo systemctl restart <name>`. Logs: `journalctl -u <name> -n 30`.
- Restart a service with systemctl, never with `kill`: that leaves it to chance if it comes back.
- Asked why one failed: give the `journalctl` line for it as well as the reason.
