---
name: scripts
description: Tested commands for jobs on this laptop. Use for a static IP, a network without DHCP, or reaching a device over a cable.
---

# Tested commands

Use these instead of writing your own. Fill in the values and run them.

## Static IP until reboot

`~/repos/daniel/omarchy-overrides/bin/net-static <card> <address/prefix> [gateway]`

- Find the card: `ip -br link`. The cable is `en...`, Wi-Fi is `wl...`.
- The address keeps its prefix: `192.168.15.2/24`.
- Leave the gateway out unless Daniel wants the internet through that card.
- Go back: `net-static --undo <card>`, same path.
