#!/bin/bash
# theme-check and audio-check speakers, on a made-up theme log and made-up speakers.
# Changes nothing. Part of run.sh.
set -uo pipefail
cd "$(dirname "$0")" || exit 1
bad=0
tmp=$(mktemp -d) || exit 1
trap 'rm -r "${tmp:?}"' EXIT
mkdir -p "${tmp:?}/bin" "$tmp/.local/state/omarchy"
log=$tmp/.local/state/omarchy/theme-set.log

cat >"$tmp/bin/omarchy" <<'EOF'
#!/bin/bash
echo Nord
EOF
cat >"$tmp/bin/mountpoint" <<'EOF'
#!/bin/bash
exit "${MOUNTED:-1}"
EOF
cat >"$tmp/bin/pactl" <<'EOF'
#!/bin/bash
sink() { printf '{"name":"%s","description":"%s","mute":%s,"volume":{"l":{"value_percent":"%s"}},"ports":[{"availability":"%s"}]}' "$@"; }
case "$*" in
  *info) echo '{"default_source_name":"m","default_sink_name":"usb"}' ;;
  *"list sinks") echo "[$(sink usb 'USB Speaker' "${MUTE:-false}" "${VOL:-80%}" ''),$(sink lap 'Laptop Speaker' false 70% ''),$(sink hdmi TV false 50% 'not available')]" ;;
  *) echo '[]' ;;
esac
EOF
chmod +x "$tmp/bin/omarchy" "$tmp/bin/mountpoint" "$tmp/bin/pactl"

says() { # words that must be there, words that must not (or ""), variables, --, the command
  local want=$1 not=$2 vars=() got
  shift 2
  while [[ $1 != -- ]]; do vars+=("$1"); shift; done
  shift
  got=$(env HOME="$tmp" PATH="$tmp/bin:$PATH" "${vars[@]}" "../../bin/$1" "${@:2}")
  [[ $got == *"$want"* && ( -z $not || $got != *"$not"* ) ]] || { echo "$*: wanted \"$want\", not \"$not\", got: $got"; bad=1; }
}

says "is Nord. No problem" "" -- theme-check
printf 'omarchy-theme-set-splash-colors: the ESP at /boot is not mounted\nTheme retint failed: omarchy-theme-set-splash\n' >"$log"
says "still is not. Mount: sudo mount /boot" "" -- theme-check
says "It is mounted now" "sudo" MOUNTED=0 -- theme-check
printf 'x: no network\nTheme retint failed: omarchy-theme-set-vscode\n' >"$log"
says "omarchy-theme-set-vscode failed. Reason: x: no network" "mount" -- theme-check
says "goes to USB Speaker, at 80% and not muted" "TV" -- audio-check speakers
says "pactl set-default-sink lap" "set-default-sink usb" -- audio-check speakers
says "USB Speaker, which is MUTED" "" MUTE=true -- audio-check speakers
says "almost silent, at 5%" "" VOL=5% -- audio-check speakers
((bad)) && exit 1
echo "theme and speaker checks ok"
