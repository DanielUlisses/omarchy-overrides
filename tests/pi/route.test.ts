import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { adviceFor, intentOf, keysIn, otherMachine, featureFor, features } from "../../pi/.pi/agent/extensions/first-look/route.ts";
import { duration, follow, match, recipes } from "../../pi/.pi/agent/extensions/recipe/recipes.ts";
import { problems } from "../../pi/.pi/agent/extensions/answer-check/check.ts";
import { readFileSync } from "node:fs";
import { check } from "../../pi/.pi/agent/extensions/omarchy-tool/routes.ts";
import { commandsFor } from "../../pi/.pi/agent/extensions/first-look/look.ts";
const agent = fileURLToPath(new URL("../../pi/.pi/agent", import.meta.url));
let bad = 0;
const is = (what: string, got: unknown, want: unknown) => { if (JSON.stringify(got) !== JSON.stringify(want)) { bad++; console.log("WRONG", what, "| got", got, "| wanted", want); } };

for (const [q, w] of [
  ["restart voxtype", "do"], ["dictation is stuck, restart the voxtype service", "do"], ["set the theme to nord", "do"], ["please turn on the night light", "do"], ["yes", "do"], ["yes, do it", "do"], ["mute my microphone", "do"],
  ["how do I restart voxtype?", "explain"], ["which command sets the theme?", "explain"], ["give me the commands to set a static ip", "explain"], ["set a static ip 10.0.0.2/24, do not run it", "explain"], ["the top bar disappeared, how do I get it back?", "explain"], ["is my internet ok?", "explain"], ["my laptop feels slow and hot these days", "explain"],
  ["I want SUPER+F8 to open btop. Which file do I edit? Do not change anything.", "explain"], ["I need a bash script that renames photos", "script"],
  ["restart it", "unclear"], ["fix this", "unclear"], ["turn that off", "unclear"], ["do it", "do"], ["run it", "do"],
  ["write clean.sh that empties the trash", "script"], ["refactor the login page and open a pull request", "claude"],
] as const) is(q, intentOf(q), w);
for (const [q, w] of [["give the lab machine a static ip", "lab machine"], ["set a fixed ip on my printer", "printer"], ["restart the media server", "media server"], ["set a static ip on the ethernet card to reach the modem", ""], ["I can't reach the server 10.0.0.5", ""], ["configure this laptop to reach the router", ""]] as const) is(q, otherMachine(q), w);
for (const [q, w] of [["temporary, please", "reboot"], ["it does not need to stay up after a restart", "reboot"], ["until the next reboot", "reboot"], ["also after a reboot", "always"], ["it must always have it", "always"], ["set an ip", ""]] as const) is(q, duration(q), w);

const all = recipes(agent + "/recipes");
const m = (q: string) => { const x = match(q, all); return x ? [x.recipe.name, x.value, x.sure] : null; };
if (execFileSync("bash", ["-c", "ip -br link | grep -cE '^(en|eth)' || true"]).toString().trim() === "1") {
  is("sure", m("set a temporary static ip 192.168.15.2/24 on the ethernet card"), ["net-static", "192.168.15.2/24", true]);
  is("prefix guessed", m("set a temporary static ip 192.168.15.2 on the ethernet card"), ["net-static", "192.168.15.2/24", false]);
  is("time guessed", m("set a static ip 192.168.15.2/24 on the ethernet card"), ["net-static", "192.168.15.2/24", false]);
  is("only asked", m("give me the commands for a temporary static ip 192.168.15.2/24"), ["net-static", "192.168.15.2/24", false]);
  is("lasting", m("set a permanent static ip 10.0.0.9/16 on this laptop"), ["net-keep", "10.0.0.9/16", true]);
}
const was = { recipe: all[0], value: "x", commands: "x", sure: false, why: "asked", assumed: "" };
is("yes after it", follow("yes, do it", was)?.sure, true);
is("yes after a guess", follow("yes, do it", { ...was, assumed: "I assumed /24." })?.sure, false);
is("something else after it", follow("what is my ip", was), undefined);
is("bad address", m("set a temporary static ip 192.168.15.300/24"), null);
is("no address", m("set a temporary static ip"), null);
is("other machine", m("give the lab machine the static ip 192.168.1.5/24"), null);
is("no such service", m("restart the frobnicate service"), null);

const list = JSON.parse(execFileSync("omarchy", ["commands", "--all", "--json"], { maxBuffer: 8e6 }).toString()).commands;
const c = (q: string) => { const x = check(q, list, (t) => commandsFor(t, list, 3) as never); return x.wrong ? "wrong" : (x.reads ? "reads: " : "asks: ") + x.text; };
for (const [q, w] of [
  ["theme set gruvbox", "asks: omarchy theme set gruvbox"], ["omarchy font set Adwaita Mono", 'asks: omarchy font set "Adwaita Mono"'], ["font list", "reads: omarchy font list"], ["toggle nightlight --status", "reads: omarchy toggle nightlight --status"], ["toggle bar off", "asks: omarchy toggle bar off"], ["restart shell", "asks: omarchy restart shell"],
  ["toggle bar show", "wrong"], ["theme set", "wrong"], ["restart shell now", "wrong"], ["theme apply nord", "wrong"], ["toggle nightlight --warm", "wrong"], ["frob", "wrong"], ["restart shell; rm -rf x", "wrong"], ["theme set $(id)", "wrong"],
] as const) is(q, c(q), w);

const every = features(agent + "/features");
for (const [q, w] of [["I want SUPER+F8 to open btop", "keys"], ["the top bar disappeared, how do I get it back?", "shell"], ["my dock is gone", "shell"], ["Restart the audio service", "audio"], ["my headset has no sound", "audio"], ["the screen is too blue at night", "nightlight"], ["which fonts can I use", "font"], ["restart the voxtype service", "services"], ["what did we decide in the last meeting", "meetings"], ["what tickets do I have", "secretary"], ["is dev-foo up", "devboxes"], ["what is 2+2", undefined], ["is there a bar near here", undefined]] as const) is(q, featureFor(q, every)?.name, w);
const say = (v: string) => adviceFor(`$ net-check\nVERDICT: ${v}\n  more`, agent + "/verdicts.md");
is("verdict", say("the microphone (X) is MUTED on this laptop. Unmute: pactl set-source-mute @DEFAULT_SOURCE@ 0")[0]?.endsWith("`pactl set-source-mute @DEFAULT_SOURCE@ 0`"), true);
is("verdict, router", say("connected on wlan0, but the router (192.168.1.1) does not answer. Reconnect, or the router is the problem.")[0]?.includes("192.168.1.1"), true);
is("verdict, memory", [say("memory is SHORT (1 of 2 MB free); the CPU is not overloaded (load 5 on 22 cores); failed").length, say("memory is fine (1 of 2 MB free); the CPU is not overloaded (load 5 on 22 cores)")[0]?.slice(0, 19)], [1, "Say that memory is "]);
is("no verdict", adviceFor("start from the VERDICT line", agent + "/verdicts.md"), []);
const binds = [{ modmask: 64, key: "F9", description: "Meeting mode" }, { modmask: 65, key: "b", dispatcher: "exec", arg: "x" }];
is("free", keysIn("I want SUPER+F8 to open btop", binds), "SUPER + F8 is free: nothing uses it now.");
is("taken", keysIn("put it on super + f9", binds).slice(0, 38), "SUPER + F9 is in use now: Meeting mode.".slice(0, 38));
is("taken, no name", keysIn("bind SUPER SHIFT B or SUPER+SHIFT+B", binds).includes("in use now: exec x"), true);
is("no keys", keysIn("how do I add a shortcut", binds), "");
// What we tell the model has to be true on this laptop too. (<name> stands for a value.)
for (const [name, text] of [...every.map((p) => [p.name, p.text + (p.must && `\n\`${p.must}\``)]), ["verdicts", readFileSync(agent + "/verdicts.md", "utf8")], ["AGENTS", readFileSync(agent + "/AGENTS.md", "utf8")]]) for (const x of problems(text.replace(/ "?<\w+>"?/g, ""))) if (!/`(apt|dnf|yum)/.test(x)) { bad++; console.log("NOT TRUE in", name, x); }
for (const p of every) if (!p.about) { bad++; console.log("NO about LINE:", p.name); }
for (const p of every) if (p.text.length > 1300) { bad++; console.log("TOO LONG for a small context:", p.name, p.text.length); }
console.log(bad ? bad + " wrong" : "route, recipes and omarchy tool ok"); process.exit(bad ? 1 : 0);
