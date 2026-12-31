// The / commands made of text, and what is handed over to Claude. Sends nothing: "claude" is a stand-in.
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
const agent = fileURLToPath(new URL("../../pi/.pi/agent", import.meta.url));
const tmp = mkdtempSync(join(tmpdir(), "pi-prompts-"));
process.env.PI_CLAUDE_REQUESTS = join(tmp, "requests"); process.env.PI_CLAUDE_DIR = tmp;
const { fill, revises } = await import("../../pi/.pi/agent/extensions/first-look/prompts.ts");
const { features } = await import("../../pi/.pi/agent/extensions/first-look/route.ts");
const s = await import("../../pi/.pi/agent/extensions/claude/send.ts");
let n = 0;
const is = (what: string, got: unknown, want: unknown) => { if (JSON.stringify(got) !== JSON.stringify(want)) { n++; console.log("WRONG", what, "| wanted", want, "| got", got); } };

const names = features(agent + "/features").map((f) => f.name);
for (const f of readdirSync(agent + "/prompts")) {
  const got = fill("/" + f.replace(".md", ""), agent + "/prompts");
  is(f + " works on something real", got && (got.shows ? statSync(fileURLToPath(new URL(`../../bin/${got.shows}`, import.meta.url))).isFile() : got.uses === "text" || names.includes(got.uses)), true);
  is(f + " is filled in", /\$\{|\$@/.test(got?.text ?? "$@"), false);
  is(f + " is described", /^description: \S/m.test(readFileSync(`${agent}/prompts/${f}`, "utf8")), true);
}
const p = agent + "/prompts";
is("lines are kept", fill("/summarize one\n\n  two's \"x\" $& $1", p)?.text.endsWith("Text:\none\n\n  two's \"x\" $& $1"), true);
is("language", [fill("/translate to portuguese: Hi\nyou", p), fill("/translate to French", p)].map((x) => [/below to (.*?)\. Keep/.exec(x!.text)?.[1], x!.text.split("Text:\n")[1]]), [["Brazilian Portuguese", "Hi\nyou"], ["French", "your last answer above"]]);
is("nothing given", fill("/summarize", p)?.text.endsWith("your last answer above"), true);
is("too long", fill("/summarize " + "x".repeat(40000), p)?.cut, 8000);
for (const q of ["/feedback wrong", "/new", "summarize this", "/../x", "/home/daniel/x is a file"]) is(q, fill(q, p), undefined);
for (const [q, w] of [["make it shorter", true], ["in Portuguese", true], ["add that we meet on Friday", true], ["is my internet ok?", false], ["restart voxtype", false], ["make the laptop faster", false]] as const) is(q, revises(q), w);

for (const [q, w] of [["forward this to claude to draft an email", "draft an email"], ["send it to Claude: draft an email", "draft an email"], ["ask claude to check this", "check this"], ["please hand this over to claude", "Take this over."], ["what is claude?", ""], ["how do I send this to claude", ""], ["give me the commands", ""]] as const) is(q, s.wanted(q), w);
const pack = s.packed("draft an email", "my secret notes", "the summary");
is("the answer goes along", pack.includes("the summary"), true); is("his text does not, unasked", pack.includes("secret notes"), false);
is("his text goes when named", s.packed("check it against my notes", "secret notes", "x").includes("secret notes"), true);
is("title", s.title(pack), "draft an email");

// tickets-list on made-up lists: only his own, one client when named
mkdirSync(join(tmp, "sec/clients"), { recursive: true });
writeFileSync(join(tmp, "sec/clients/acme.cache.json"), JSON.stringify({ refreshed_at: "2026-03-03T10:00:00Z", items: [{ key: "AC-2", status: "To Do", summary: "Fix\nthe roof", mine: true }, { key: "AC-1", status: "Done", summary: "Not his", mine: false }] }));
writeFileSync(join(tmp, "sec/clients/bolt.cache.json"), JSON.stringify({ items: [] }));
const list = (...args: string[]) => { try { return execFileSync(fileURLToPath(new URL("../../bin/tickets-list", import.meta.url)), args, { env: { ...process.env, SECRETARY_DIR: join(tmp, "sec"), TZ: "UTC" } }).toString(); } catch (e) { return String((e as { stdout: Buffer }).stdout); } };
is("tickets", list("Acme"), "## acme: 1 open, as of 2026-03-03 10:00\n- AC-2 [To Do] Fix the roof\nFresher: /refresh in the secretary (SUPER + S).\n");
is("no such client", list("nope"), 'No list for "nope". Known: acme bolt\n'); is("all", (list().match(/^## /gm) ?? []).length, 2);

is("no last one", s.last(), undefined); s.remember("ab12cd34", false); is("last one", [s.last()?.id, s.last()?.told], ["ab12cd34", false]);
const file = s.keep(pack);
is("private", [statSync(file).mode & 0o777, statSync(s.DIR).mode & 0o777], [0o600, 0o700]);
is("waits", s.waiting().map((x) => x.text), [pack]);
s.sent(file); is("sent", [s.waiting().length, readdirSync(join(s.DIR, "sent")).length], [0, 1]);

mkdirSync(join(tmp, "bin"));
const claude = (body: string) => { writeFileSync(join(tmp, "bin/claude"), "#!/bin/bash\n" + body); chmodSync(join(tmp, "bin/claude"), 0o755); };
process.env.PATH = join(tmp, "bin") + ":" + process.env.PATH;
claude(`printf '%s\\n' "$@" >'${tmp}/args'; echo 'backgrounded · ab12cd34 · pi'`);
is("starts", await s.start(pack), { id: "ab12cd34", error: "" });
is("asks before changes, whole text", readFileSync(tmp + "/args", "utf8"), `--bg\n--name\npi: draft an email\n--permission-mode\nmanual\n--\n${pack}\n`);
claude("echo 'Workspace not trusted.' >&2; exit 1"); is("says why not", await s.start(pack), { id: "", error: "Workspace not trusted." });
for (const [status, state, w] of [["busy", "running", "busy"], ["idle", "done", "done"], ["waiting", "blocked", "waiting"]]) { claude(`echo '[{"id":"ab12cd34","status":"${status}","state":"${state}"}]'`); is(status, await s.state("ab12cd34"), w); }
is("gone", await s.state("ffffffff"), "");
const server = createServer().listen(0, "127.0.0.1"); await new Promise((r) => server.once("listening", r));
const port = (server.address() as { port: number }).port;
process.env.PI_CLAUDE_HOST = `127.0.0.1:${port}`; is("online", await s.online(), true);
await new Promise((r) => server.close(r)); is("offline", await s.online(), false);
console.log(n ? n + " wrong" : "slash commands and handing over ok"); process.exit(n ? 1 : 0);
