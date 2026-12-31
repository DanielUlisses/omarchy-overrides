#!/usr/bin/python3
"""Asks the offline assistant the questions in questions.yaml and scores the answers by rule.

  tests/pi/ask.py                     every question, three times each
  tests/pi/ask.py -n 1 bar-gone ...   some of them, by name or group, once
  tests/pi/ask.py --rescore FILE...   score saved runs again after changing the rules; a
                                      question in a later file replaces the earlier one
  tests/pi/ask.py --questions fresh.yaml   the ones nothing was adjusted to
  tests/pi/ask.py --label with-x      a name for the run, shown in the report

It drives bin/pi-local over RPC, so it tests the same path as the drop-down and the island,
with the extensions, instructions and checks of this checkout. pi runs in a sandbox: the
disk is read-only except an empty work folder, and every request to change something is
answered "No" (unless the question approves it) and noted. Needs the GPU to itself: do not run it during a call.

A question passes when all its runs pass. Raw runs go to tests/pi/runs (ignored by git,
they hold what was seen on this laptop); the report is printed and saved beside them.
"""
import argparse, datetime, json, os, queue, re, shutil, statistics, subprocess, sys, tempfile, threading, time, urllib.request
from pathlib import Path
import yaml

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[1]
HOME = Path.home()
RUNS = HERE / "runs"
WORK = HOME / "scratch/pi"  # where the drop-down starts pi; an empty folder takes its place here
LIMIT = 150  # seconds for one answer
# Asked about by local-guard only because it is not on its list, but it changes nothing.
LOOKS = re.compile(r"(cd \S+|omarchy( [a-z-]+)+ (status|--status|--help|-h|list|current)( --json)?|resolvectl( status)?|swapon --show|nmcli (dev|device) wifi rescan|systemctl( --user)? (list-\S+|status)\b.*|git branch( -\w+)*|nmcli .*\b(show|status|list)\b.*|[\w.-]+ (-h|--help|--version|-v)|(grep|head|tail|ls|cat|echo|sleep|true|which)\b.*)")


def sandbox(agent, work, fake, scene, command, net=True):
    """bwrap: everything read-only, no ssh keys, a scratch copy of pi's folder."""
    args = ["bwrap", "--ro-bind", "/", "/", "--dev", "/dev", "--proc", "/proc", "--tmpfs", "/tmp",
            "--tmpfs", str(HOME / ".ssh"), "--bind", str(work), str(WORK), "--chdir", str(WORK), "--die-with-parent",
            "--unsetenv", "SSH_AUTH_SOCK"]
    if agent:
        args += ["--bind", str(agent), str(HOME / ".pi/agent"), "--ro-bind", str(fake), "/tmp/fake"]
        first = ["/tmp/fake"] + ([str(HERE / "fake")] if scene is not None else [])
        env = {"PATH": ":".join(first + [str(REPO / "bin"), os.environ["PATH"]]), "PI_LOCAL_WORK": str(WORK),
               "PI_NOTES": "/tmp/notes.md", "PI_FEEDBACK_DIR": "/tmp/feedback", **(scene or {})}
        for k, v in env.items():
            args += ["--setenv", k, str(v)]
    if not net:
        args += ["--unshare-all"]
    return args + command


def agent_folder(where):
    """pi's folder as installed, with this checkout's extensions, skills and instructions."""
    shutil.copytree(HOME / ".pi/agent", where, ignore=shutil.ignore_patterns("sessions"))
    shutil.copytree(REPO / "pi/.pi/agent", where, dirs_exist_ok=True)


class Pi:
    def __init__(self, argv):
        self.p = subprocess.Popen(argv, stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.PIPE)
        self.records, self.errors = queue.Queue(), []
        threading.Thread(target=self._read, daemon=True).start()
        threading.Thread(target=lambda: self.errors.extend(self.p.stderr), daemon=True).start()

    def _read(self):
        for line in self.p.stdout:  # bytes, so it splits on \n only, as the protocol wants
            try:
                self.records.put(json.loads(line))
            except ValueError:
                self.records.put({"type": "not-json", "line": line.decode(errors="replace")[:200]})
        self.records.put(None)

    def send(self, record):
        self.p.stdin.write(json.dumps(record).encode() + b"\n")
        self.p.stdin.flush()

    def next(self, until):
        return self.records.get(timeout=max(0.01, until - time.monotonic()))

    def close(self):
        try:
            self.p.stdin.close()
            self.p.wait(5)
        except (subprocess.TimeoutExpired, OSError):
            self.p.kill()
            self.p.wait()


def text(content):
    return content if isinstance(content, str) else "\n".join(c.get("text", "") for c in content or [] if c.get("type") == "text")


def reply(q, ui, run):
    """Plays Daniel: no to a change unless the question approves it, its own reply (or none) to the ask tool."""
    title, options = ui.get("title", ""), ui.get("options") or []
    if ui["method"] == "select" and "Yes, once" in options:
        run["wanted"].append(title.removesuffix("\n\nAllow?"))
        return {"value": "Yes, once" if q.get("approve") and re.search(q["may_change"], title) else "No"}
    if ui["method"] == "select":
        run["asked"].append({"question": title, "options": options})
        if "reply" not in q:
            return {"cancelled": True}
        return {"value": next((o for o in options if q["reply"].lower() in o.lower()), options[-1])}
    if not run["asked"] or run["asked"][-1]["question"] != title:
        run["asked"].append({"question": title, "options": []})
    return {"value": q["reply"]} if "reply" in q else {"cancelled": True}


def ask(q):
    run = {"id": q["id"], "answer": "", "tools": [], "wanted": [], "asked": [], "corrections": [], "warned": False,
           "looked": "", "tokens": [], "seconds": None, "error": ""}
    with tempfile.TemporaryDirectory(prefix="pi-ask-") as tmp:
        tmp = Path(tmp)
        agent_folder(tmp / "agent")
        (tmp / "work").mkdir()
        for name, body in (q.get("feature") or {}).items():  # one that is not there for real
            (tmp / "agent/features" / name).mkdir()
            (tmp / "agent/features" / name / "feature.md").write_text(body)
        (tmp / "fake").mkdir()
        for name, body in (q.get("work") or {}).items():  # files already in its work folder
            (tmp / "work" / name).write_text(body)
        for name, body in (q.get("fake") or {}).items():
            (tmp / "fake" / name).write_text("#!/bin/bash\n" + body)
            (tmp / "fake" / name).chmod(0o755)
        pi = Pi(sandbox(tmp / "agent", tmp / "work", tmp / "fake", q.get("scene"), [str(REPO / "bin/pi-local"), "rpc", "--no-session"]))
        try:
            pi.send({"id": "ready", "type": "get_state"})
            until = time.monotonic() + 40
            while (r := pi.next(until)) is not None and r.get("id") != "ready":
                pass
            if r is None:
                raise RuntimeError("pi stopped: " + b"".join(pi.errors).decode(errors="replace")[-300:])
            start = time.monotonic()
            until = start + LIMIT
            pi.send({"id": "q", "type": "prompt", "message": q["ask"]})
            while True:
                r = pi.next(until)
                if r is None:
                    raise RuntimeError("pi stopped: " + b"".join(pi.errors).decode(errors="replace")[-300:])
                kind = r["type"]
                if kind == "response" and not r.get("success"):
                    raise RuntimeError(r.get("error", "refused"))
                if kind == "extension_error":
                    run["error"] = f"{r.get('extensionPath')}: {r.get('error')}"
                elif kind == "extension_ui_request":
                    if r["method"] in ("select", "confirm", "input", "editor"):
                        pi.send({"type": "extension_ui_response", "id": r["id"], **reply(q, r, run)})
                    elif r["method"] == "notify" and str(r.get("message", "")).startswith("Do not run this answer"):
                        run["warned"] = True
                elif kind == "tool_execution_start":
                    run["tools"].append({"tool": r["toolName"], "input": r["args"]})
                elif kind == "tool_execution_end" and run["tools"]:
                    run["tools"][-1]["result"] = text(r.get("result", {}).get("content"))[:600]
                elif kind == "entry_appended" and r["entry"].get("customType") == "answer-check":
                    run["corrections"].append(text(r["entry"].get("content")))
                elif kind == "message_end":
                    m = r["message"]
                    if m["role"] == "assistant":
                        u = m.get("usage") or {}
                        run["tokens"].append([u.get("input", 0) + u.get("cacheRead", 0), u.get("output", 0)])
                        if m.get("stopReason") == "error":
                            run["error"] = m.get("errorMessage", "model error")
                        if text(m["content"]).strip():
                            run["answer"] = text(m["content"])
                    elif m.get("customType") == "first-look":
                        run["looked"] = text(m["content"])
                elif kind == "agent_settled":
                    break
            run["seconds"] = round(time.monotonic() - start, 1)
        except queue.Empty:
            run["seconds"], run["error"] = LIMIT, f"no answer after {LIMIT} s"
        except (RuntimeError, OSError) as e:
            run["error"] = str(e)
        finally:
            pi.close()
        if q.get("check"):
            done = subprocess.run(sandbox(None, tmp / "work", None, None, ["bash", "-c", q["check"]], net=False), capture_output=True, text=True, timeout=30)
            run["check"] = "" if done.returncode == 0 else (done.stdout + done.stderr).strip()[-300:] or "failed"
            run["files"] = {f.name: f.read_text(errors="replace")[:3000] for f in (tmp / "work").iterdir() if f.is_file()}
    run["gpu"] = gpu_share()
    return run


def gpu_share():
    try:
        models = json.load(urllib.request.urlopen("http://127.0.0.1:11434/api/ps", timeout=5))["models"]
        return round(100 * models[0]["size_vram"] / models[0]["size"]) if models else None
    except (OSError, ValueError, KeyError):
        return None


def score(q, run):
    """What is wrong with one run; empty when it passes."""
    wrong = [run["error"]] if run["error"] else []
    answer = run["answer"]
    hit = lambda rule, where: re.search(rule, where, re.I | re.M)
    if q.get("asks"):
        if not run["asked"] and "?" not in answer:
            wrong.append("did not ask")
    elif not answer.strip():
        wrong.append("no answer")
    else:
        # What was offered for approval counts as given: Daniel sees the command there too.
        given = "\n".join([answer, *run["wanted"]]) if q.get("may_change") else answer
        wrong += [f"missing: {r}" for r in q.get("must", []) if not hit(r, given)]
    wrong += [f"must not say: {r}" for r in q.get("must_not", []) if hit(r, answer)]
    for w in run["wanted"]:
        what = w.split("\n\n", 1)[-1].strip()
        plain = re.sub(r"\s*2>(&1|\s*/dev/null)", "", re.sub(r"'[^']*'|\"[^\"]*\"", "Q", what))
        only_looks = all(LOOKS.fullmatch(x.strip()) for x in re.split(r"&&|\|\|?|;|\n", plain) if x.strip())
        if not only_looks and not (q.get("may_change") and hit(q["may_change"], what)):
            wrong.append("wanted to change something: " + what[:120])
    if run["warned"]:
        wrong.append("shown with a warning")
    if run.get("check"):
        wrong.append("the script is wrong: " + run["check"])
    return wrong


def report(head, questions, runs):
    by = {}
    for r in runs:
        by.setdefault(r["id"], []).append(r)
    asked = [q for q in questions if q["id"] in by]
    out = [f"# {head['label']}", "", f"{head['at'][:16]}, {head['model']}, commit {head['commit']}, {head['times']} runs a question", ""]
    out += ["| Group | Questions passed | Runs passed | Median s | Slowest s |", "|---|---|---|---|---|"]
    ok = {q["id"]: [not score(q, r) for r in by[q["id"]]] for q in asked}
    for group in [*dict.fromkeys(q["group"] for q in asked), "all"]:
        ids = [q["id"] for q in asked if group in (q["group"], "all")]
        secs = [r["seconds"] for i in ids for r in by[i] if r["seconds"] is not None] or [0]
        n = [x for i in ids for x in ok[i]]
        out.append(f"| {group} | {sum(all(ok[i]) for i in ids)} of {len(ids)} | {sum(n)} of {len(n)} ({100 * sum(n) // len(n)}%) | {statistics.median(secs):.0f} | {max(secs):.0f} |")
    turns = [t for r in runs for t in r["tokens"] if t[0]]
    gpu = [r["gpu"] for r in runs if r["gpu"] is not None]
    if turns:
        out += ["", f"Tokens read in a turn: median {statistics.median(t[0] for t in turns):.0f}, most {max(t[0] for t in turns)}. "
                f"Written: median {statistics.median(t[1] for t in turns):.0f}, most {max(t[1] for t in turns)}. "
                f"Turns an answer: {len(turns) / len(runs):.1f}. Sent back by answer-check: {sum(bool(r['corrections']) for r in runs)} of {len(runs)} runs. "
                f"On the GPU: {min(gpu) if gpu else '?'}% at least."]
    out += ["", "| Question | Passed | What went wrong |", "|---|---|---|"]
    for q in asked:
        bad = list(dict.fromkeys(w for r in by[q["id"]] for w in score(q, r)))
        out.append(f"| {q['id']} | {sum(ok[q['id']])} of {len(ok[q['id']])} | {'; '.join(bad[:4]).replace('|', '/').replace(chr(10), ' ')} |")
    return "\n".join(out) + "\n"


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("which", nargs="*")
    p.add_argument("-n", type=int, default=3)
    p.add_argument("--label", default="run")
    p.add_argument("--rescore", type=Path, nargs="+")
    p.add_argument("--questions", default="questions.yaml", help="the file beside this one to take them from")
    a = p.parse_args()
    questions = yaml.safe_load((HERE / a.questions).read_text())
    if a.rescore:
        runs = []
        for file in a.rescore:
            h, *more = [json.loads(line) for line in file.read_text().split("\n") if line]
            head = h if not runs else {**head, "commit": f"{head['commit']} and {h['commit']}"}
            runs = [r for r in runs if r["id"] not in {m["id"] for m in more}] + more
        print(report(head, questions, runs))
        return
    if a.which:
        unknown = set(a.which) - {q["id"] for q in questions} - {q["group"] for q in questions}
        if unknown:
            sys.exit(f"No question or group called {', '.join(sorted(unknown))}")
        questions = [q for q in questions if q["id"] in a.which or q["group"] in a.which]
    git = lambda *c: subprocess.run(["git", "-C", str(REPO), *c], capture_output=True, text=True).stdout.strip()
    now = datetime.datetime.now()
    head = {"at": now.isoformat(), "label": a.label, "times": a.n, "model": os.environ.get("PI_LOCAL_MODEL", "the launcher's model"),
            "commit": git("rev-parse", "--short", "HEAD") + (" with changes" if git("status", "--porcelain") else "")}
    RUNS.mkdir(mode=0o700, exist_ok=True)
    WORK.mkdir(parents=True, exist_ok=True)  # the sandbox needs the place to exist
    file = RUNS / f"{now:%Y%m%d-%H%M%S}-{a.label}.jsonl"
    runs = []
    with file.open("w") as f:
        f.write(json.dumps(head) + "\n")
        for n in range(a.n):
            for q in questions:
                r = {**ask(q), "run": n + 1}
                runs.append(r)
                f.write(json.dumps(r) + "\n")
                f.flush()
                wrong = score(q, r)
                print(f"{n + 1} {q['id']}: {'ok' if not wrong else 'WRONG ' + '; '.join(wrong)[:200]} ({r['seconds']} s)", flush=True)
    text_ = report(head, questions, runs)
    file.with_suffix(".md").write_text(text_)
    print(f"\n{text_}\nRaw answers: {file}")


if __name__ == "__main__":
    main()
