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
