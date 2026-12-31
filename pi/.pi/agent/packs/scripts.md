when: \b(script|\w+\.sh)\b
- Write it with the write tool in this folder, by its plain name: `name.sh`. No other folder.
- The shortest script that does the task, starting with `#!/bin/bash` and `set -euo pipefail`. Quote every variable: names have spaces.
- Files under a directory means in its subfolders too: `find`, not `ls`.
- Use only options you know. Not sure: `<command> --help` first.
- Put results exactly where he said, no new folders. An error goes to stderr and exits with 1.
- It is checked when you save it. Then answer in two lines: what it does and how to run it.
- Sizes and dates of files: `find ... -printf '%s %p\n'`, never the output of `ls` or `du`.
