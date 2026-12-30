---
name: devboxes
description: Reach Daniel's dev boxes over ssh, one VM per client. Use for a client's code, "the devbox", or a host named dev-something.
---

# Devboxes

- List them: `grep '^Host dev-' ~/.ssh/config`. The name after `dev-` is the client.
- Run one command: `ssh -o ConnectTimeout=5 <box> 'bash -lc "<command>"'`. They need the network; if ssh times out, say so and stop.
- Before any work on a box, read its rules: `ssh <box> 'cat ~/AGENTS.md'`. They win over this file.
- Repos are in `~/work` on the box. Look freely: `git status`, `git log --oneline -5`, `ls`, `df -h`.
- Agents may be working there. Do not edit files, switch branches, or stop processes on a box unless Daniel asked for exactly that.
- Boxes have no screen or browser. Print URLs.
