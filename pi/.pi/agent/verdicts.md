What to tell Daniel for each verdict of net-check, laptop-check and audio-check. The model
gets only the lines that match what the checks just said: given all of them, it mixes them.
Form: - `pattern` what to say ($1 is what the pattern caught).

- `but the router \((\S+)\) does not answer` The router $1 is the problem, or the Wi-Fi link to it. First `omarchy restart wifi`. Still nothing: switch the router off and on. The rest that fails (names, internet) only follows from this.
- `names \(DNS\) do not` The Wi-Fi and the internet are fine, only looking up names (DNS) fails. First `omarchy restart wifi`. Still nothing: `sudo systemctl restart systemd-resolved`.
- `internet beyond the router is down` No, it is not the laptop: say that first. Nothing to run on it. Switch the router off and on, and if that does not help, call the provider.
- `wants a login page` Open http://neverssl.com in the browser and sign in there.
- `no DHCP` Ask for the address to use: this network gives none by itself.
- `not connected to any network` Connect with `omarchy network wifi`, or plug the cable in.
- `nothing answers at (\S+) on` Say why it can be, all three: it is off, it is on another network, or $1 is no longer its address. Nothing to run here: look at that machine.
- `has the address (\S+), but it does not answer` It is on. Its firewall drops the traffic: look at that machine.
- `the network works now. Last failure today: (.*)` Say what failed, when, for how long and whose fault, from this line: $1 It is over: nothing to run.
- `the network works now. No failure` The network is fine, so the trouble is elsewhere. Say so.
- `memory is SHORT` That is the cause. Name the app that uses the most memory and how much, and tell him to close it, or restart it, first. `laptop-check <its name>` shows how: use the real name.
- `memory is fine .*CPU is overloaded` The CPU is the cause. Name the app that uses the most of it, and tell him to close or restart it.
- `memory is fine .*CPU is not overloaded` Say that memory is fine, with the number, and which apps use the most. Nothing needs to be closed.
- `is MUTED on this laptop. Unmute: (.*)` The microphone is muted here. The command, letter for letter: `$1`
- `is almost silent, at (\S+). Raise it: (.*)` The microphone is at $1. The command, letter for letter: `$2`
- `MUTED for one app` Unmute it in that app, or in the volume mixer.
- `sound service does not answer` `omarchy restart audio`
