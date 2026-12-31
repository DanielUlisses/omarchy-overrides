// "@" in the prompt finds files and folders in Daniel's own folders, not only in the empty one
// pi starts in: "@fatura" anywhere in a name, "@bank 2026" is typed as "@bank/2026", "@~/Doc" and
// "@/etc/" walk through folders. What is in them reaches the model in first-look.

import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { basename, dirname } from "node:path";
import { everything, inside, search, short } from "./files.ts";

export default function (pi: ExtensionAPI) {
  pi.on("session_start", async (_event, ctx) => {
    if (ctx.mode !== "tui") return;
    void everything(); // so the first "@" does not wait
    ctx.ui.addAutocompleteProvider((current) => ({
      triggerCharacters: ["@"],
      async getSuggestions(lines, line, col, options) {
        const typed = (lines[line] ?? "").slice(0, col).match(/(?:^|[\s(])(@"?)([^\s"]*|(?<=")[^"]*)$/);
        if (!typed) return current.getSuggestions(lines, line, col, options);
        const what = typed[2], found = /^(~$|~?\/)/.test(what) ? inside(what) : search(await everything(), what);
        if (options.signal.aborted || !found.length) return null;
        return {
          prefix: typed[1] + what,
          items: found.map((p) => {
            const path = short(p), end = p.endsWith("/") ? "/" : "";
            return { value: /\s/.test(path) ? `@"${path}"` : "@" + path, label: basename(p) + end, description: short(dirname(p)) };
          }),
        };
      },
      applyCompletion: (lines, line, col, item, prefix) => current.applyCompletion(lines, line, col, item, prefix),
      shouldTriggerFileCompletion: (lines, line, col) => current.shouldTriggerFileCompletion?.(lines, line, col) ?? true,
    }));
  });
}
