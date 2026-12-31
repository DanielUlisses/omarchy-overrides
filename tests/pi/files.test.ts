// Finding files for "@" and turning them into text, on made-up files. Runs no model.
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
const home = mkdtempSync(join(tmpdir(), "pi-files-"));
process.env.HOME = home;
const { cells, cut, everything, inside, named, read, search } = await import("../../pi/.pi/agent/extensions/files/files.ts");
const { aboutFile, changes } = await import("../../pi/.pi/agent/extensions/first-look/prompts.ts");
let n = 0;
const is = (what: string, got: unknown, want: unknown) => { if (JSON.stringify(got) !== JSON.stringify(want)) { n++; console.log("WRONG", what, "| wanted", want, "| got", got); } };
const put = (path: string, text: string | Buffer) => { mkdirSync(join(home, path, ".."), { recursive: true }); writeFileSync(join(home, path), text); return join(home, path); };

// finding
put("Documents/Bank March 2026.txt", "balance 12"); put("Documents/bank/notes.md", "# x"); put("repos/club/roof-quote.md", "950"); put("repos/club/node_modules/roof/index.js", ""); put("todo.txt", "milk"); put(".secret", "x");
const all = await everything(home), names = (typed: string) => search(all, typed).map((p) => p.replace(home, "~"));
is("a name", names("roof")[0], "~/repos/club/roof-quote.md"); is("not in node_modules", names("roof").length, 1);
is("words in any order", names("2026/bank")[0], "~/Documents/Bank March 2026.txt"); is("a folder", names("bank")[0], "~/Documents/bank/");
is("home itself", names("todo"), ["~/todo.txt"]); is("hidden stays hidden", names("secret"), []); is("nothing", names("zzz"), []);
is("walk", inside("~/Doc").map((p) => p.replace(home, "~")), ["~/Documents/"]); is("walk in", inside("~/Documents/").map((p) => p.replace(home, "~")), ["~/Documents/bank/", "~/Documents/Bank March 2026.txt"]); is("no such", inside("/nope/x"), []);

// naming
is("named", named('see @~/todo.txt, and @"~/Documents/Bank March 2026.txt"? mail me@x.y @nope (@~/Documents/bank/)').map((f) => [f.mark, f.path.replace(home, "~")]),
  [["@~/todo.txt", "~/todo.txt"], ['@"~/Documents/Bank March 2026.txt"', "~/Documents/Bank March 2026.txt"], ["@~/Documents/bank/", "~/Documents/bank"]]);
for (const [q, w] of [["rename it to x", true], ["please fix the typo in it", true], ["read it and update the date", true], ["what does it say about the change?", false], ["summarize it", false], ["is it open?", false], ["what do I need to change?", false], ["it", false]] as const) is(q, changes(q), w);

for (const [q, known, w] of [["is wifi included?", true, true], ["how do we end it?", false, true], ["is my internet ok?", true, false], ["is the wifi working?", true, false], ["what is on this laptop?", false, false]] as const) is(q, aboutFile(q, known), w);

// reading
const zip = (path: string, files: Record<string, string>) => { const f = put(path, ""); execFileSync("python3", ["-I", "-c", "import sys,json,zipfile\nz=zipfile.ZipFile(sys.argv[1],'w')\nfor k,v in json.loads(sys.argv[2]).items(): z.writestr(k,v)\nz.close()", f, JSON.stringify(files)]); return f; };
const t = async (f: string) => { const r = await read(f); return r.error ? "ERROR " + r.error : r.text; };
is("text", await t(join(home, "todo.txt")), "milk");
is("word", await t(zip("a.docx", { "word/document.xml": "<w:p><w:r><w:t>Rent &amp; roof</w:t></w:r></w:p><w:p><w:r><w:t>due</w:t><w:tab/><w:t>May</w:t></w:r></w:p>" })), "Rent & roof\ndue\tMay");
is("excel", await t(zip("a.xlsx", { "xl/workbook.xml": '<sheets><sheet name="Costs" sheetId="1"/></sheets>', "xl/sharedStrings.xml": "<sst><si><t>Item</t></si><si><r><t>Ro</t></r><r><t>of</t></r></si></sst>", "xl/worksheets/sheet1.xml": '<row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1"/><c r="C1" t="inlineStr"><is><t>EUR</t></is></c></row><row r="2"><c r="A2" t="s"><v>1</v></c><c r="C2"><v>950</v></c></row>' })), "[sheet Costs]\nItem |  | EUR\nRoof |  | 950");
is("slides in order", await t(zip("a.pptx", { "ppt/slides/slide10.xml": "<a:p><a:t>ten</a:t></a:p>", "ppt/slides/slide2.xml": "<a:p><a:t>two</a:t></a:p>" })), "[slide 1]\ntwo\n\n[slide 2]\nten");
is("web page", await t(put("a.html", "<style>p{}</style><p>Hi</p><p>you &lt;3</p>")), "Hi\nyou <3");
is("pdf", await t(put("a.pdf", "%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 300 200]/Contents 4 0 R/Resources<</Font<</F 5 0 R>>>>>>endobj\n4 0 obj<</Length 41>>stream\nBT /F 12 Tf 20 100 Td (The roof is) Tj ET\nendstream endobj\n5 0 obj<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>endobj\ntrailer<</Root 1 0 R>>\n")), "[page 1]\nThe roof is");
is("broken pdf", (await t(put("b.pdf", "x"))).startsWith("ERROR it could not be opened"), true);
is("picture", await t(put("a.png", Buffer.from([1, 0, 2]))), "ERROR it is a picture, and this model only reads text");
is("empty, gone", [await t(put("e.txt", "")), await t(join(home, "gone"))], ["ERROR it is empty", "ERROR it could not be read (ENOENT)"]);
is("folder", /^A folder with 2 entries, newest first:\n\d{4}-\d\d-\d\d  .*bank/i.test(await t(join(home, "Documents"))), true);
is("cells past the end", cells('<row><c r="ZZZ1"><v>1</v></c></row>', []), "");

// too long
const long = Array.from({ length: 400 }, (_, i) => `Clause ${i}. ${"Nothing of note is said here. ".repeat(6)}${i === 333 ? "Termination needs ninety days notice." : ""}`).join("\n");
const c = cut(long, "what does it say about termination?", 9000);
is("fits", c.text.length <= 9400 && c.kept < 0.2, true); is("the part asked about", c.text.includes("ninety days"), true); is("the start too", c.text.startsWith("Clause 0."), true); is("marks gaps", c.text.includes("[...]"), true);
is("short stays", cut("abc", "x", 10), { text: "abc", kept: 1 }); is("one long line", cut("y".repeat(5000), "", 2600).text.length <= 2700, true);
console.log(n ? n + " wrong" : "files ok"); process.exit(n ? 1 : 0);
