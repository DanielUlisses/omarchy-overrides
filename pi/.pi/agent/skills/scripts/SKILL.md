---
name: scripts
description: Tested commands for jobs on this laptop. Use for a static IP, a network without DHCP, or reaching a router or device over a cable.
---

# Tested commands

Use these instead of writing your own. They work from any folder.

## Static IP on the cable, until the next reboot

It is never kept after a reboot. It finds the wired card by itself.

- Daniel wants to run the commands himself, or to copy and paste: run `net-static --print 192.168.15.2/24` with his address. It changes nothing. Give him its output exactly, in one code block, and add nothing to it.
- He wants you to do it: run `net-static 192.168.15.2/24`.
- Undo: `net-static --undo`.

The address keeps its prefix (`/24`). Add a card and a gateway after it only if he asks for the internet through that cable.
