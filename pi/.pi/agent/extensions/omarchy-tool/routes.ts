// Checks an omarchy command against the real list, its arguments too, before it is run or
// given to Daniel.

export interface Route { route: string; args?: string; summary?: string; examples?: string[]; aliases?: string[]; routes?: string[] }
export interface Checked { argv: string[]; text: string; reads: boolean; wrong: string }

/** Words as a shell would split them, or undefined when it holds more than one plain command. */
export function split(command: string): string[] | undefined {
  if (/[;&|<>`$\n]/.test(command)) return undefined;
  return [...command.matchAll(/"([^"]*)"|'([^']*)'|([^\s"']+)/g)].map((m) => m[1] ?? m[2] ?? m[3]);
}
const quoted = (w: string) => (/^[\w./:@=+,-]+$/.test(w) ? w : `"${w}"`);

export function check(command: string, all: Route[], near: (text: string) => Route[]): Checked {
  const bad = (wrong: string): Checked => ({ argv: [], text: "", reads: false, wrong });
  const words = split(command.trim().replace(/^omarchy\s+/, ""));
  if (!words?.length) return bad("Give one omarchy command, without pipes or other commands.");
  const known = new Map<string, Route>();
  for (const r of all) for (const name of [r.route, ...(r.routes ?? []), ...(r.aliases ?? [])]) known.set(name, r);
  let n = words.length;
  while (n && !known.has(["omarchy", ...words.slice(0, n)].join(" "))) n--;
  const usage = (r: Route) => `${r.route}${r.args ? " " + r.args : ""}: ${r.summary ?? ""}`;
  if (!n) {
    const group = all.filter((r) => r.route.split(" ")[1] === words[0]);
    const close = near(words.join(" ")).concat(group).slice(0, 3);
    return bad(`There is no "omarchy ${words.join(" ")}".${close.length ? ` The nearest real ones:\n${close.map((r) => "- " + usage(r)).join("\n")}` : " Nothing real is near it."}`);
  }
  const route = known.get(["omarchy", ...words.slice(0, n)].join(" "))!;
  let args = words.slice(n);
  const takes = route.args ?? "", plain = args.filter((a) => !a.startsWith("-")), help = args.some((a) => a === "--help" || a === "-h");
  const wrong = (why: string) => bad(`${why} It is used like this:\n${usage(route)}${route.examples?.length ? `\nExamples: ${route.examples.slice(0, 3).join(" ; ")}` : ""}`);
  if (!help) {
    if (!takes && args.length) return wrong(`"${route.route}" takes nothing after it.`);
    const flag = args.find((a) => a.startsWith("-") && !takes.includes(a.split("=")[0]));
    if (flag) return wrong(`"${route.route}" has no ${flag}.`);
    if (/^</.test(takes) && !plain.length) return wrong(`"${route.route}" needs a value.`);
    // One value of several words: "font set Adwaita Mono" is one name.
    if (/^<[^>]+>$/.test(takes) && plain.length > 1) args = [plain.join(" ")];
    const choices = takes.replace(/^\[([^\]]*)\].*$/, "$1").split("|").map((c) => c.trim().split(" ")[0]);
    if (plain.length && choices.length > 1 && choices.every((c) => /^[a-z][\w-]*$/.test(c)) && !choices.includes(plain[0])) return wrong(`"${route.route}" does not know "${plain[0]}".`);
  }
  const last = route.route.split(" ").at(-1)!;
  return { argv: [...route.route.split(" ").slice(1), ...args], text: [route.route, ...args.map(quoted)].join(" "), reads: help || /^(list|current|status|version|commands)$/.test(last) || args.includes("--status"), wrong: "" };
}
