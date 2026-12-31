about: the remote VMs of Daniel's clients, their code and repos
when: \b(dev ?box\w*|dev-\w+|client'?s? (code|repo))\b
---
One VM per client, over ssh. They need the network: if ssh times out, say so and stop.
- List them: `grep '^Host dev-' ~/.ssh/config`. The name after `dev-` is the client.
- One command: `ssh -o ConnectTimeout=5 <box> 'bash -lc "<command>"'`.
- Before any work on a box, read its rules: `ssh <box> 'cat ~/AGENTS.md'`. They win over these.
- Repos are in `~/work` there. Look freely: `git status`, `git log --oneline -5`, `df -h`.
- Agents may be working there: do not edit files, switch branches or stop processes unless Daniel asked for exactly that.
