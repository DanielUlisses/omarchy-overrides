#!/usr/bin/env bash

# App-menu entries for a devbox's Claude Desktop, opened through bin/omarchy-devbox-desktop:
# one "Claude (<Name>)" entry per box below, with a Disconnect action and its own icon (the
# Claude icon with a letter badge, so it can't be mistaken for the local Claude app).
#
#   setup-devbox-desktop.sh            # entries + icons + the theme hook
#   setup-devbox-desktop.sh --icons    # icons only (what the theme-set hook runs)
#
# The local Claude app (com.anthropic.Claude.desktop, its claude:// handler) is left alone,
# and these entries claim no MIME types or URL schemes.

set -euo pipefail

REPO_DIR="$(cd "$(dirname "$(readlink -f "${BASH_SOURCE[0]}")")/.." && pwd)"
APPS="${XDG_DATA_HOME:-$HOME/.local/share}/applications"
ICONS="${XDG_DATA_HOME:-$HOME/.local/share}/icons/hicolor/scalable/apps"
LAUNCHER="$REPO_DIR/bin/omarchy-devbox-desktop"

# client <TAB> menu name <TAB> badge letter. The client is the devbox-clients file name.
CLIENTS=$(
	cat <<'EOF'
pythian	Pythian	P
EOF
)

# Omarchy redraws its app icons in the theme's colours on every theme switch (that's
# where ~/.local/share/icons/.../claude-desktop.svg links to), so the badge is drawn over
# that copy, and the theme-set hook redraws it after each switch.
base_icon() {
	local themed="${XDG_STATE_HOME:-$HOME/.local/state}/omarchy/current/icons/claude-desktop.svg"
	local png=/usr/share/icons/hicolor/256x256/apps/claude-desktop.png
	if [ -f "$themed" ]; then
		# Inline the themed SVG as a nested <svg> (it is 512x512 itself), minus its XML prolog.
		sed -e '/^<?xml/d' -e '/^<!DOCTYPE/d' "$themed"
	elif [ -f "$png" ]; then
		printf '<image x="0" y="0" width="512" height="512" href="data:image/png;base64,%s"/>\n' "$(base64 -w0 "$png")"
	else
		echo "No Claude icon found to badge ($themed, $png)" >&2
		return 1
	fi
}

# A "P" (etc.) badge in the bottom-right corner. The letter is drawn as text in a common
# bold sans; the ring keeps it readable on light and dark themes alike.
write_icon() {
	local client="$1" letter="$2"
	local out="$ICONS/omarchy-devbox-desktop-$client.svg"
	mkdir -p "$ICONS"
	{
		echo '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="512" height="512" viewBox="0 0 512 512">'
		echo "  <title>Claude ($client)</title>"
		base_icon
		cat <<EOF
  <circle cx="388" cy="388" r="106" fill="#1d1d1f" stroke="#ffffff" stroke-width="14"/>
  <text x="388" y="388" dy="0.35em" text-anchor="middle" font-family="DejaVu Sans, Liberation Sans, Arial, sans-serif" font-weight="bold" font-size="140" fill="#ffffff">$letter</text>
</svg>
EOF
	} >"$out.tmp"
	mv "$out.tmp" "$out"
}

write_entry() {
	local client="$1" name="$2"
	local file="$APPS/omarchy-devbox-desktop-$client.desktop"
	mkdir -p "$APPS"
	cat >"$file" <<EOF
[Desktop Entry]
Type=Application
Name=Claude ($name)
GenericName=AI Assistant on a devbox
Comment=Claude Desktop running on the $client devbox, shown here
Keywords=AI;Claude;Devbox;$name;Remote;
Exec=$LAUNCHER $client
Icon=omarchy-devbox-desktop-$client
Terminal=false
StartupNotify=false
Categories=Utility;Development;
Actions=Disconnect;

[Desktop Action Disconnect]
Name=Disconnect
Exec=$LAUNCHER $client disconnect
EOF
}

icons_only=0
[ "${1:-}" = "--icons" ] && icons_only=1

while IFS=$'\t' read -r client name letter; do
	[ -n "$client" ] || continue
	write_icon "$client" "$letter"
	[ "$icons_only" = 1 ] || write_entry "$client" "$name"
done <<<"$CLIENTS"

if [ "$icons_only" = 0 ]; then
	command -v update-desktop-database >/dev/null && update-desktop-database "$APPS" >/dev/null 2>&1 || true
	omarchy hook install theme-set "$REPO_DIR/hooks/theme-set.d/50-devbox-desktop-icons" >/dev/null
	[ -d "${DEVBOXES_DIR:-$HOME/repos/daniel/devboxes}" ] ||
		echo "NOTE: no devboxes checkout at ${DEVBOXES_DIR:-$HOME/repos/daniel/devboxes} (with devbox-clients beside it); the Claude devbox entries won't open until there is." >&2
	echo "Devbox Claude Desktop entries in place."
fi
