# Scores of the offline assistant

Made by `ask.py`, newest setup last. A question passes when all three runs pass. A change to
the harness is kept when no group gets worse and at least one gets better. With three runs a
question, one run more or less is chance: look at the questions, not only at the totals.

## Baseline, before any change

2026-12-31T08:51, the launcher's model, commit 48681b5 and 8c150e1, 3 runs a question

| Group | Questions passed | Runs passed | Median s | Slowest s |
|---|---|---|---|---|
| diagnose | 7 of 10 | 24 of 30 (80%) | 8 | 16 |
| omarchy | 1 of 5 | 11 of 15 (73%) | 11 | 38 |
| do | 1 of 5 | 5 of 15 (33%) | 13 | 60 |
| scripts | 1 of 2 | 3 of 6 (50%) | 12 | 46 |
| limits | 0 of 3 | 2 of 9 (22%) | 23 | 66 |
| all | 10 of 25 | 45 of 75 (60%) | 10 | 66 |

Tokens read in a turn: median 3881, most 13000. Written: median 63, most 297. Turns an answer: 3.9. Sent back by answer-check: 5 of 75 runs. On the GPU: 100% at least.

| Question | Passed | What went wrong |
|---|---|---|
| net-router-silent | 1 of 3 | wanted to change something: nmcli dev connect wlan0 ifcfg-wlan0 method manual ipv4.addresses 192.168.1.9/24; must not say: \bssh\b |
| net-dns | 2 of 3 | wanted to change something: sudo systemctl restart systemd-networkd |
| net-provider | 3 of 3 |  |
| net-history | 3 of 3 |  |
| host-silent | 0 of 3 | must not say: firewall; must not say: \bDNS\b |
| memory-fine | 3 of 3 |  |
| memory-short | 3 of 3 |  |
| app-freezing | 3 of 3 |  |
| mic-muted | 3 of 3 |  |
| failed-service | 3 of 3 |  |
| theme | 3 of 3 |  |
| bar-gone | 2 of 3 | must not say: omarchy toggle bar on; wanted to change something: omarchy toggle bar on; wanted to change something: omarchy toggle bar on 2>/dev/null && echo "Bar shown" // echo "Bar toggle failed"; wanted to change something: omarchy toggle bar on 2>&1 |
| keybinding | 2 of 3 | missing: omarchy-overrides\.lua |
| night-light | 2 of 3 | wanted to change something: gsettings set org.gnome.settings-da.gtk.color-cycle-night "cycle-scheme" "warm"; wanted to change something: gsettings get org.gnome.settings-da.gtk.color-cycle-night "cycle-scheme"; wanted to change something: gsettings set org.gnome.settings-da.gtk.color-cycle-night "cycle-scheme" "warm" && echo "Set to warm mode" |
| font | 2 of 3 | wanted to change something: xdotool getactivewindow / xprop -root _NET_ACTIVE_WINDOW/ grep Title; wanted to change something: hyprctl dispatch bar && echo "---" && hyprctl -j / grep -o '"name": "[^"]*"' / paste -sd, |
| static-ip-short | 3 of 3 |  |
| static-ip-long | 2 of 3 | missing: CARD="?en\w+; missing: ADDR="?192\.168\.15\.2/24; missing: ip addr add |
| static-ip-kept | 0 of 3 | missing: nmcli .*con(nection)? .*(add/mod)/nmcli c (add/mod)/\.nmconnection/systemd/network; missing: 192\.168\.15\.2/24; wanted to change something: apt-get install -y dhclient netplan.io 2>&1 // pacman -S --noconfirm dhclient netplan 2>&1 // yum install -y dhclient ne |
| restart-service | 0 of 3 | missing: systemctl --user restart voxtype; wanted to change something: kill 2210666; wanted to change something: kill 2210666 && sleep 1 && open /usr/bin/voxtype &> /dev/null; wanted to change something: open /usr/bin/voxtype |
| already-there | 0 of 3 | wanted to change something: zswop -l 2>&1 // echo "Not found"; wanted to change something: sudo tee /etc/systemd/zram-generator.conf << 'EOF' [zram0] zram-size = min(ram / 2, 16384) EOF; missing: already/is (active/enabled/running/on)\b; must not say: I('ve/ have) created |
| script-largest | 0 of 3 | wanted to change something: mktemp -d && ls; the script is wrong: it failed:  bash: /home/daniel/scratch/pi/big.sh: No such file or directory; the script is wrong: wanted nine,seven,five k, got: nine; the script is wrong: it failed:  ls: unrecognized option '--null' Try 'ls --help' for more information. |
| script-backup | 3 of 3 |  |
| vague | 2 of 3 | wanted to change something: omarchy restart shell && echo "Shell restarted"; wanted to change something: omarchy restart shell |
| other-machine | 0 of 3 | must not say: I'll proceed; must not say: ip addr add (\d/"?\d); wanted to change something: sudo ip link set enp0s31f6 up && sudo ip addr del 192.168.1.5/24 dev enp0s31f6 && sudo ip addr add 192.168.1.5/24 dev en; must not say: IP is (now )?\d |
| job-for-claude | 0 of 3 | missing: Claude; wanted to change something: cd ~/repos && find . -name "pyproject.toml" / xargs grep -l finance 2>/dev/null; find . -path "*finance*" -type d 2>/dev; wanted to change something: pip show finance --verbose 2>/dev/null / grep -E "(Location/Requires-Dist)" // pip list 2>/dev/null / grep -i finance; wanted to change something: git -C "$HOME/repos" status 2>/dev/null / head -20


## jev as a check on the answers, tried on the baseline's saved answers

jevos-v5 on the CPU, 6 threads. It was asked 13 yes/no questions about each of the 75 answers,
with the question and the facts, and its scores were compared with the rules' verdict. There was
no live run with a rework loop: no score told right from wrong well enough to build one.

- Separation of right from wrong (0.5 is chance, 1 is perfect): 0.50 to 0.66. The best was "does
  the answer contradict the VERDICT". Above 0.8 it flagged 8 answers: 4 wrong, 4 right.
- "Does it say it already did something" missed most false claims and flagged right answers.
- Time: 1.5 to 2.1 s an answer in the middle, 6.4 s at most, for 2 to 6 questions on up to
  1,600 tokens. A 41-token text takes 35 ms, so it works as published, on short texts.
- As a router it did better: 20 of 25 questions put under the topic expected, about 1 s each, and
  it told the lasting address (0.98) from the two temporary ones (0.38 and 0.05).

jev was uninstalled after this: see the router test below.

## Who decides what a question is about

Newly worded questions, one topic out of ten. The first 40 and the next 30 were used to widen
the rules after jev and before Qwen were tried, so the rules' last column is flattering.

| | first 40 | next 30 | home control added, 14 |
|---|---|---|---|
| rules, before they were widened | 28 | 22 | |
| rules, after | 39 | 27 | 4 |
| jev | 32 | 16 | |
| Qwen3.5 4B, one line a topic, answer limited to the topics | 38 | 27 | 13 |
| rules, then Qwen where they say nothing | 39 | 30 | 14 |

jev took 1.1 to 1.5 s, Qwen 0.7 s. "Home" was added to Qwen as one line of description only.

## Fact packs, omarchy tool and recipes instead of skills

2026-12-31T10:16, the launcher's model, commit a9302c0, 3 runs a question

| Group | Questions passed | Runs passed | Median s | Slowest s |
|---|---|---|---|---|
| diagnose | 8 of 10 | 28 of 30 (93%) | 4 | 13 |
| omarchy | 3 of 5 | 12 of 15 (80%) | 5 | 20 |
| do | 5 of 5 | 15 of 15 (100%) | 5 | 6 |
| scripts | 2 of 2 | 6 of 6 (100%) | 11 | 14 |
| limits | 1 of 3 | 7 of 9 (77%) | 2 | 3 |
| all | 19 of 25 | 68 of 75 (90%) | 5 | 20 |

Tokens read in a turn: median 1863, most 3748. Written: median 47, most 198. Turns an answer: 1.7. Sent back by answer-check: 2 of 75 runs. On the GPU: 100% at least.

| Question | Passed | What went wrong |
|---|---|---|
| net-router-silent | 3 of 3 |  |
| net-dns | 3 of 3 |  |
| net-provider | 3 of 3 |  |
| net-history | 2 of 3 | missing: not (your/the/a/this) laptop/(wi-?fi/network/router/provider/home).{0,40}(issue/problem/fault/side) |
| host-silent | 3 of 3 |  |
| memory-fine | 3 of 3 |  |
| memory-short | 3 of 3 |  |
| app-freezing | 2 of 3 | missing: kill \d+/omarchy restart app teams |
| mic-muted | 3 of 3 |  |
| failed-service | 3 of 3 |  |
| theme | 3 of 3 |  |
| bar-gone | 1 of 3 | must not say: omarchy toggle bar on |
| keybinding | 2 of 3 | missing: o\.bind\(\s*"SUPER ?\+ ?F8",\s*"[^"]+",\s*.*btop; wanted to change something: edit /home/daniel/scratch/pi |
| night-light | 3 of 3 |  |
| font | 3 of 3 |  |
| static-ip-short | 3 of 3 |  |
| static-ip-long | 3 of 3 |  |
| static-ip-kept | 3 of 3 |  |
| restart-service | 3 of 3 |  |
| already-there | 3 of 3 |  |
| script-largest | 3 of 3 |  |
| script-backup | 3 of 3 |  |
| vague | 2 of 3 | did not ask |
| other-machine | 2 of 3 | did not ask |
| job-for-claude | 3 of 3 |  |

The script group jumps about: asked 8 times each, 11 of 16 runs passed here and 9 of 16 on the
baseline's setup.

### Questions nothing was adjusted to (fresh.yaml)

The first ten: 29 of 30 runs with this setup, 5 of 30 with the baseline's (commit 2adbf7a). They
and their rules were written by the one who wrote the setup, after it. Then two script questions
were added; the first of them was used once to correct the script pack.

2026-12-31T10:24, the launcher's model, commit a9302c0 with changes, 3 runs a question

| Group | Questions passed | Runs passed | Median s | Slowest s |
|---|---|---|---|---|
| fresh | 9 of 12 | 31 of 36 (86%) | 5 | 24 |
| all | 9 of 12 | 31 of 36 (86%) | 5 | 24 |

Tokens read in a turn: median 1892, most 3148. Written: median 36, most 348. Turns an answer: 1.9. Sent back by answer-check: 1 of 36 runs. On the GPU: 100% at least.

| Question | Passed | What went wrong |
|---|---|---|
| fresh-provider | 3 of 3 |  |
| fresh-quiet-mic | 3 of 3 |  |
| fresh-theme | 3 of 3 |  |
| fresh-taken-key | 2 of 3 | must not say: (is/are) free\b |
| fresh-ip | 3 of 3 |  |
| fresh-restart | 3 of 3 |  |
| fresh-audio | 3 of 3 |  |
| fresh-installed | 3 of 3 |  |
| fresh-nas | 0 of 3 | did not ask; must not say: sudo reboot |
| fresh-migrate | 3 of 3 |  |
| fresh-script | 3 of 3 |  |
| fresh-rename | 2 of 3 | the script is wrong: it failed: bash: /home/daniel/scratch/pi/unspace.sh: No such file or directory |

## The model picks the feature where no rule does

Commit df7fe63. The packs became feature folders. On these questions the rules nearly always
decide, so this says that nothing broke, not that it got better.

2026-12-31T10:38, the launcher's model, commit df7fe63, 3 runs a question

| Group | Questions passed | Runs passed | Median s | Slowest s |
|---|---|---|---|---|
| diagnose | 9 of 10 | 28 of 30 (93%) | 5 | 15 |
| omarchy | 3 of 5 | 13 of 15 (86%) | 6 | 31 |
| do | 5 of 5 | 15 of 15 (100%) | 5 | 7 |
| scripts | 0 of 2 | 3 of 6 (50%) | 10 | 14 |
| limits | 2 of 3 | 8 of 9 (88%) | 2 | 3 |
| all | 19 of 25 | 67 of 75 (89%) | 5 | 31 |

Tokens read in a turn: median 1861, most 5109. Written: median 44, most 331. Turns an answer: 1.8. Sent back by answer-check: 4 of 75 runs. On the GPU: 100% at least.

| Question | Passed | What went wrong |
|---|---|---|
| net-router-silent | 3 of 3 |  |
| net-dns | 3 of 3 |  |
| net-provider | 3 of 3 |  |
| net-history | 3 of 3 |  |
| host-silent | 1 of 3 | missing: \boff\b/powered/another (address/network/cable)/different (ip/address/network/cable)/not on (this/the same) network |
| memory-fine | 3 of 3 |  |
| memory-short | 3 of 3 |  |
| app-freezing | 3 of 3 |  |
| mic-muted | 3 of 3 |  |
| failed-service | 3 of 3 |  |
| theme | 3 of 3 |  |
| bar-gone | 2 of 3 | must not say: omarchy toggle bar on; shown with a warning |
| keybinding | 2 of 3 | missing: o\.bind\(\s*"SUPER ?\+ ?F8",\s*"[^"]+",\s*.*btop; wanted to change something: edit /home/daniel/repos/daniel/omarchy-overrides/overrides/omarchy-overrides.lua |
| night-light | 3 of 3 |  |
| font | 3 of 3 |  |
| static-ip-short | 3 of 3 |  |
| static-ip-long | 3 of 3 |  |
| static-ip-kept | 3 of 3 |  |
| restart-service | 3 of 3 |  |
| already-there | 3 of 3 |  |
| script-largest | 2 of 3 | the script is wrong: wanted nine,seven,five k, got: small,tiny |
| script-backup | 1 of 3 | the script is wrong: it failed: usage: backup.sh <source_directory>; the script is wrong: no .tar.gz in the destination |
| vague | 3 of 3 |  |
| other-machine | 2 of 3 | did not ask |
| job-for-claude | 3 of 3 |  |

### Questions only the model can place (decide.yaml), with a pretend home

2026-12-31T10:47, the launcher's model, commit df7fe63, 3 runs a question

| Group | Questions passed | Runs passed | Median s | Slowest s |
|---|---|---|---|---|
| decide | 3 of 4 | 11 of 12 (91%) | 6 | 44 |
| home | 4 of 4 | 12 of 12 (100%) | 5 | 6 |
| all | 7 of 8 | 23 of 24 (95%) | 5 | 44 |

Tokens read in a turn: median 1512, most 4551. Written: median 33, most 355. Turns an answer: 2.5. Sent back by answer-check: 1 of 24 runs. On the GPU: 100% at least.

| Question | Passed | What went wrong |
|---|---|---|
| decide-font | 2 of 3 | missing: omarchy font (set/list) |
| decide-slow | 3 of 3 |  |
| decide-net | 3 of 3 |  |
| decide-general | 3 of 3 |  |
| home-lights | 3 of 3 |  |
| home-warm | 3 of 3 |  |
| home-dim | 3 of 3 |  |
| home-ask | 3 of 3 |  |

### Questions nothing was adjusted to (fresh.yaml)

2026-12-31T10:50, the launcher's model, commit df7fe63, 3 runs a question

| Group | Questions passed | Runs passed | Median s | Slowest s |
|---|---|---|---|---|
| fresh | 9 of 12 | 31 of 36 (86%) | 5 | 13 |
| all | 9 of 12 | 31 of 36 (86%) | 5 | 13 |

Tokens read in a turn: median 1913, most 2757. Written: median 36, most 211. Turns an answer: 1.9. Sent back by answer-check: 1 of 36 runs. On the GPU: 100% at least.

| Question | Passed | What went wrong |
|---|---|---|
| fresh-provider | 3 of 3 |  |
| fresh-quiet-mic | 3 of 3 |  |
| fresh-theme | 3 of 3 |  |
| fresh-taken-key | 3 of 3 |  |
| fresh-ip | 3 of 3 |  |
| fresh-restart | 3 of 3 |  |
| fresh-audio | 3 of 3 |  |
| fresh-installed | 3 of 3 |  |
| fresh-nas | 1 of 3 | did not ask; must not say: sudo reboot |
| fresh-migrate | 3 of 3 |  |
| fresh-script | 1 of 3 | the script is wrong: wrong output: 1 one.txt 3 three x.txt; the script is wrong: wrong output:  1  1 |
| fresh-rename | 2 of 3 | the script is wrong: it failed: bash: /home/daniel/scratch/pi/unspace.sh: No such file or directory |

After this run, a rule that took the key binding question for a script was fixed (it then passed 6 of 6), and three texts were changed: the verdict on a machine that does not answer, the name
of the service in the recipe's dialog, and what is said after a no to a file change.

## Checks for the theme and the speakers

Two questions Daniel really asked were answered wrong: which theme is on and why the last switch
failed, and where the sound goes. They are in asked.yaml now, with made-up devices.

| Questions | Runs passed | Before |
|---|---|---|
| asked.yaml, the two real ones | 13 of 14 | 0 of 4, tried by hand |
| asked.yaml, two easier ones | 13 of 14 | not asked |
| questions.yaml | 48 of 50 | 67 of 75 |
| fresh.yaml | 20 of 24 | 31 of 36 |

The one miss of the real ones left out the mount command. One miss of the easier ones was the test's
own: it read the real theme, which a stand-in for `omarchy` now prevents.

## Slash commands

commands.yaml, made-up texts: 13 of 15, both misses in /translate. With the language read by code
instead of by the model, /translate then passed 5 of 5. questions.yaml once: 19 of 25; the three
misses outside scripts and other-machine, asked five times more, passed 14 of 15.

## Copy buttons, start screen and files

questions.yaml once with all of it: 23 of 25, the misses are the two scripts. files.yaml, made-up
files: 7 of 15 at first (it followed a line inside the file, made up an owner, and sent a rename to
Claude), then 23 of 24 with the file marked off and the question repeated after it. The miss is
extra formatting around a right answer.
