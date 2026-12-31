when: \b(script|\w+\.sh)\b
- Write it with the write tool in this folder, by its plain name: `name.sh`. No other folder.
- In this order: `#!/bin/bash`, `set -euo pipefail`, `[[ $# -eq 1 ]] || { echo "usage: ..." >&2; exit 1; }` with the right number, each argument in a variable with a name (`src=$1`), a check that what it needs is there, then the work. No features he did not ask for.
- Quote every variable: names have spaces, also in the middle of a line that `awk` or `for` cuts up. The last part of a path: `$(basename "$src")`. A whole path is never part of a file name.
- Files under a directory means in its subfolders too: `find`, not `ls`. For each file: `while IFS= read -r -d '' f; do ...; done < <(find "$src" -type f -print0)`.
- Plain options you are sure of. Results go exactly where he said.
- It is checked when you save it. Then answer in two lines: what it does and how to run it.
