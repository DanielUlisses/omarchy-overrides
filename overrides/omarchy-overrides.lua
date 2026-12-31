-- Monitor configuration
-- Desk layout (fixed workspaces per monitor) lives at the bottom of this file + bin/omarchy-context.

hl.env("GDK_SCALE", "1")
hl.env("GDK_DPI_SCALE", "1.25")

-- Hybrid GPU: every output (eDP-1, DP-5, DP-6) is wired to the Intel iGPU and Chrome
-- renders there (renderD129). Omarchy's nvidia.lua still points VA-API and GLX at the
-- GTX 1650, so video decoded on NVIDIA is handed to Intel as dmabufs, which shows up as
-- flickering pages with <video> and dropped inbound meeting video. Keep it all on Intel.
hl.env("LIBVA_DRIVER_NAME", "iHD")
hl.env("__GLX_VENDOR_LIBRARY_NAME", "mesa")

-- Monitors and workspace-to-monitor rules are owned by hyprmoncfg, not this file.
-- Its generated ~/.config/hypr/hyprmoncfg-monitors.lua is dofile'd at the very end of
-- ~/.config/hypr/hyprland.lua, i.e. after this file, so anything declared here loses.
-- Edit the layout in the hyprmoncfg panel / TUI, or in ~/.config/hyprmoncfg/profiles/.
--
-- The layout the rest of this file assumes, kept in the "Home" and "Work" profiles.
-- Connector names swap between machines (and docks), so the profiles pin workspaces by
-- monitor *description*; the roles are what matter:
--   main (landscape, middle)  1 herdr   2 VS Code + Zed   3-4 free, for sharing in a call
--   left (portrait)           5 Zen     6 Lanvera VM      7 BSS VM      8 F5 (Pythian) VM
--                             11 Lanvera.tech VM (no SUPER+<n> key; SUPER+F4)
--   laptop (right)            9 meetings (Chrome, Meet, Zoom)   10 free
-- Chat apps (Slack, both Teams) own no workspace: each sits on its own special workspace
-- and is only toggled in to reply. See bin/omarchy-context.
--
-- Fallback if hyprmoncfg is ever removed (`hyprmoncfg unmanage`): uncomment the block
-- below and fix the connector names for that machine.
--
-- for i = 1, 4 do hl.workspace_rule({ workspace = tostring(i), monitor = "DP-5", default = i == 1 }) end
-- for i = 5, 8 do hl.workspace_rule({ workspace = tostring(i), monitor = "DP-6", default = i == 5 }) end
-- hl.workspace_rule({ workspace = "9", monitor = "eDP-1", default = true })
-- hl.workspace_rule({ workspace = "10", monitor = "eDP-1" })

-- General hygiene against apps popping to front uninvited. Not what Meeting mode
-- (SUPER+F9) is for -- that one is about silencing notifications.
hl.config({ misc = { focus_on_activate = false } })

-- Omarchy's default (looknfeel.lua) warps the cursor to the newly focused window on
-- every workspace change. That fights keyboard-driven jumps to another monitor (SUPER+F<n>
-- to a cloud PC on the left monitor, SUPER+<n> anywhere), yanking the mouse off whatever
-- monitor it was actually sitting on each time. warp_on_change_workspace=0 only kills
-- the "move to last focused window" warp though -- Hyprland separately re-centers the
-- cursor onto a monitor whenever it becomes active, and that one is gated by no_warps
-- instead. Both have to be off.
hl.config({ cursor = { warp_on_change_workspace = 0, no_warps = true } })

-- Drop shift:both_capslock_cancel from Omarchy's default kb_options
-- ("compose:caps,shift:both_capslock_cancel", default/hypr/input.lua). That option gives
-- both Shift keys a second-level Caps_Lock keysym so the pair toggles Caps Lock and a
-- single Shift cancels it. The AVD web client (Lanvera/BSS cloud PCs, SUPER+SHIFT+L)
-- mishandles the resulting Left Shift events: it forwards the press but never the release,
-- so Shift stays physically held on the remote Windows host -- visible on the remote's
-- on-screen keyboard -- until the local window loses focus and the client's blur handler
-- releases every key. Right Shift is unaffected, which is why this reads as a stuck
-- Left Shift rather than a dead keyboard.
--
-- Verified 2026-09-22 that nothing local is at fault before landing this: no Hyprland bind
-- is keyed on Shift_L (246 binds), the keymap compiles symmetrically for <LFSH>/<RTSH>,
-- it reproduces with omarchy-fcitx5.service stopped, a plain page in the same Chrome
-- profile logs matched keydown/keyup for both Shift keys, and it reproduces windowed and
-- in browser fullscreen alike. Keep Compose on Caps Lock; only the shift half goes.
-- Cost of dropping it: both-Shift no longer toggles Caps Lock.
hl.config({
	input = {
		kb_options = "compose:caps",
	},
})

-- Omarchy's default SUPER+scroll (mouse_down/mouse_up) binds use "e+1"/"e-1", which
-- cycles the single global, ID-sorted list of every currently open workspace -- not
-- the workspaces on whichever monitor the mouse is over. The left monitor's 5..8 sit in
-- that list right next to the main monitor's 1..4 and the laptop's 9..10, so scrolling
-- past the left monitor's last open workspace (e.g. past the F5 VM on 8) walks straight
-- onto the laptop instead of wrapping. "m+1"/"m-1" is the monitor-scoped
-- equivalent: it only cycles workspaces on the currently focused monitor, so with
-- follow_mouse (default) it stays on whichever monitor the cursor is actually over.
hl.unbind("SUPER + mouse_down")
hl.unbind("SUPER + mouse_up")
o.bind("SUPER + mouse_down", "Scroll active workspace forward", hl.dsp.focus({ workspace = "m+1" }))
o.bind("SUPER + mouse_up", "Scroll active workspace backward", hl.dsp.focus({ workspace = "m-1" }))

-- Prevent Ghostty windows from stealing focus on activate
hl.window_rule({
	match = { class = "com.mitchellh.ghostty" },
	suppress_event = "activatefocus activate",
	focus_on_activate = false,
})

-- oma-cast on SUPER+SPACE instead of Omarchy's app launcher (SUPER+ALT+SPACE still opens
-- Omarchy's apps menu). Only once installations/install-oma-cast.sh has linked the plugin,
-- which waits for Omarchy 4.5: binding a global shortcut nothing registered would leave
-- SUPER+SPACE dead. hl.dsp.global reaches the plugin directly, no process per keypress.
do
	local manifest = os.getenv("HOME") .. "/.config/omarchy/plugins/typecraft.oma-cast/manifest.json"
	local file = io.open(manifest, "r")
	if file then
		file:close()
		hl.unbind("SUPER + SPACE")
		o.bind("SUPER + SPACE", "oma-cast launcher", hl.dsp.global("oma-cast:toggle"))
	end
end

--------------------------------------------------------------------------------
-- Keyboard model, shared with the Mac (macos/aerospace.toml)
--------------------------------------------------------------------------------
-- On the MX Keys the key printed "cmd" sends ALT here and Command on the Mac, and the key
-- printed "opt" sends SUPER here and Option on the Mac. Same physical key, same job:
--   cmd + letter             app shortcuts, Mac style (copy, save, new tab...): see
--                            "Mac-style app keys" at the end of this file
--   cmd + TAB / cmd + 1..9   next window / tab N (Omarchy and the apps already do this)
--   ctrl + LEFT/RIGHT        previous/next workspace on this monitor, like macOS Spaces
--   opt (SUPER) + letter     open an app
--   SUPER + SHIFT + letter   window and tiling (full screen, float, scratchpad, close...)
--   SUPER + arrows / 1..9    focus / workspaces, unchanged
-- This inverts Omarchy's defaults, which put apps on SUPER+SHIFT and window actions on
-- SUPER. A focused cloud PC still gets every chord except the escaped ones further down.
local context = "/home/daniel/repos/daniel/omarchy-overrides/bin/omarchy-context"

-- SUPER+A was bound twice (Omarchy's Select all and Island Chat both fired); cmd+A selects
-- all now. SUPER+C/V/X (Omarchy's universal clipboard) stay while cmd+C/V/X take over.
for _, key in ipairs({ "A", "F", "G", "J", "L", "M", "O", "P", "Q", "S", "T", "W" }) do
	hl.unbind("SUPER + " .. key)
end
for _, key in ipairs({ "A", "B", "C", "D", "E", "F", "G", "M", "N", "O", "P", "Q", "S", "T", "W", "Y", "SLASH" }) do
	hl.unbind("SUPER + SHIFT + " .. key)
end
hl.unbind("SUPER + SHIFT + ALT + A")

-- Window and tiling: Omarchy's SUPER + letter actions, one SHIFT up.
o.bind("SUPER + SHIFT + F", "Full screen", hl.dsp.window.fullscreen({ mode = "fullscreen" }))
o.bind("SUPER + SHIFT + T", "Toggle window floating/tiling", hl.dsp.window.float({ action = "toggle" }))
o.bind("SUPER + SHIFT + S", "Toggle scratchpad", hl.dsp.workspace.toggle_special("scratchpad"))
o.bind(
	"SUPER + SHIFT + ALT + S",
	"Move window to scratchpad",
	hl.dsp.window.move({ workspace = "special:scratchpad", follow = false })
)
o.bind("SUPER + SHIFT + G", "Toggle window grouping", hl.dsp.group.toggle())
o.bind("SUPER + SHIFT + J", "Toggle window split", hl.dsp.layout("togglesplit"))
o.bind("SUPER + SHIFT + L", "Cycle workspace layout", "omarchy-hyprland-workspace-layout-toggle")
o.bind("SUPER + SHIFT + M", "Minimize window to the dock", "omarchy-hyprland-window-minimize")
o.bind("SUPER + SHIFT + O", "Pop window out (float & pin)", "omarchy-hyprland-window-pop")
o.bind("SUPER + SHIFT + P", "Pseudo window", hl.dsp.window.pseudo())
o.bind("SUPER + SHIFT + Q", "Close window", hl.dsp.window.close())
o.bind("SUPER + SHIFT + W", "Close window", hl.dsp.window.close())

-- Apps on SUPER + letter. Zen is the work browser (one space + container per client).
-- Chrome stays the system default: links from chat and calendar open there, on the laptop
-- (see the rules below).
o.bind("SUPER + B", "Zen", context .. " zen")
o.bind("SUPER + E", "Editor", { omarchy = "editor" })
o.bind("SUPER + ALT + E", "Email", "omarchy shell shell toggle omamail '{}'")
o.bind("SUPER + F", "File manager", { omarchy = "nautilus" })
o.bind("SUPER + O", "Obsidian", { launch = "obsidian", focus = "^obsidian$" })
o.bind("SUPER + Q", "Calculator", "omacalc")
o.bind("SUPER + T", "Activity", { tui = "btop" })
if o.cmd_present("lazydocker") then
	o.bind("SUPER + D", "Docker", { tui = "omarchy-launch-docker-tui" })
end
o.bind("SUPER + BACKSLASH", "Passwords", "uwsm app -- 1password --quick-access")
o.bind("SUPER + SHIFT + BACKSLASH", "1Password", "uwsm app -- 1password")

-- Web apps focus their open window instead of opening a second one. Chrome names an --app
-- window chrome-<host>__<path>-<profile>; omarchy-launch-or-focus matches the pattern between
-- \b's, and "_" is a word character, so the pattern stops before the TLD ("chrome-youtube").
-- The launcher passes its arguments through as they are (it used to eval them), so quote
-- once for the shell only: extra quotes end up in the URL and Chrome opens a new tab.
local function webapp(key, name, url, profile)
	local pattern = "chrome-" .. url:match("^https?://([^/]+)"):match("^(.*)%.[^.]+$")
	o.bind(
		key,
		name,
		string.format([[omarchy-launch-or-focus-webapp "%s" "%s" "--profile-directory=%s"]], pattern, url, profile)
	)
end

webapp("SUPER + Y", "YouTube", "https://youtube.com/", "Default")
webapp("SUPER + M", "Meet", "https://meet.google.com/", "Profile 1")
webapp("SUPER + W", "WhatsApp", "https://web.whatsapp.com/", "Default")
webapp("SUPER + SHIFT + ALT + A", "ChatGPT", "https://chatgpt.com", "Default")
webapp(
	"SUPER + G",
	"Gemini Enterprise",
	"https://vertexaisearch.cloud.google.com/home/cid/a72e70f2-3125-4270-916e-2c345f90d694",
	"Profile 1"
)
webapp("SUPER + H", "Devbox HUB", "https://tk-hub.tailecb529.ts.net/", "Default")
webapp(
	"SUPER + J",
	"Tempo",
	"https://pythian.atlassian.net/jira/apps/fa75e928-007a-4af4-9530-76503bcd4cba/ea7fda46-2015-4367-bd93-992fbf0c58ca/my-work/week?type=LIST",
	"Profile 1"
)

-- Claude: the local app on SUPER+C, the one on the Pythian devbox on SUPER+SHIFT+C.
-- SUPER+C was Omarchy's universal copy; cmd+C (ALT+C, "Mac-style app keys" below) already
-- copies everywhere. SUPER+SHIFT+C was Omarchy's HEY calendar (regions/global.lua).
-- The local app is com.anthropic.Claude. The devbox one is an xpra window: class "Xpra"
-- (xpra hardcodes it), title "<chat> — Claude on <hostname>". So neither key can catch the other's
-- window, and bin/omarchy-devbox-desktop focuses by that title (see its header).
hl.unbind("SUPER + C")
hl.unbind("SUPER + SHIFT + C")
o.bind("SUPER + C", "Claude", { focus = "com.anthropic.Claude", launch = "claude-desktop" })
o.bind(
	"SUPER + SHIFT + C",
	"Claude (Pythian)",
	"uwsm-app -- /home/daniel/repos/daniel/omarchy-overrides/bin/omarchy-devbox-desktop pythian"
)
-- Third option: claude.ai as a web app in the Pythian Chrome profile (Profile 1). Its
-- window is chrome-claude.ai__-Profile_1, so it can't catch either app above.
webapp("SUPER + SHIFT + ALT + C", "Claude (Pythian web)", "https://claude.ai/", "Profile 1")

-- Dynamic Island assistant (bin: the plugin's island-ctl). Bound here rather than with
-- `island-ctl keybinds --install`, which writes an untracked block into bindings.lua.
-- Agent home sits on SUPER+ALT+H since SUPER+SHIFT became the window layer.
local island = "/home/daniel/.local/bin/island-ctl"
o.bind("SUPER + A", "Island Chat", island .. " chat")
o.bind("SUPER + ALT + H", "Island agent home", island .. " home")
o.bind("SUPER + ALT + U", "Island usage", island .. " usage")
o.bind("SUPER + ALT + C", "Island calendar", island .. " calendar")
o.bind("SUPER + ALT + M", "Island meetings (transcripts)", island .. " meetings")
o.bind("SUPER + ALT + Y", "Allow the waiting agent request", island .. " approve")
o.bind("SUPER + ALT + N", "Deny the waiting agent request", island .. " deny")
o.bind("SUPER + ALT + J", "Jump to the agent that needs you", island .. " jump")
o.bind("SUPER + ALT + P", "Pin the island workspace", island .. " pin")

--------------------------------------------------------------------------------
-- Desk layout: fixed workspaces, one job each
--------------------------------------------------------------------------------
-- See the layout at the top of this file. Clients are split inside the apps (Zen spaces
-- + containers, herdr workspaces per devbox), not across workspaces.

-- Placement. `silent` so an app starting in the background never yanks focus.
-- Match on class ONLY: adding a `title` to the match table stops the workspace
-- assignment firing at map time (verified on Hyprland 0.56.2).
local function place(class, workspace)
	o.window("^(" .. class .. ")$", { workspace = workspace .. " silent" })
end

-- Main monitor
place("org.omarchy.herdr", 1) -- the herdr terminal, opened by hand
place("code|com\\.microsoft\\.VSCode", 2) -- VS Code sets com.microsoft.VSCode on Wayland; older builds "code"
place("dev.zed.Zed", 2)
-- Devbox HUB web app (SUPER+H). Chrome names --app windows chrome-<host>__-<profile>
-- itself; --class is ignored when the launch is handed to an already-running Chrome.
place("chrome-tk-hub\\.tailecb529\\.ts\\.net__.*", 3)

-- Left monitor
place("zen", 5)
-- Cloud PCs: native FreeRDP via bin/omarchy-cloudpc, which forces SDL_APP_ID=cloudpc-<client>
-- so each one gets its own stable app_id. Named for the sub-client: F5 is Pythian's.
place("cloudpc-lanvera", 6)
place("cloudpc-bss", 7)
place("cloudpc-f5", 8)
place("cloudpc-lanvera-tech", 11) -- second Lanvera tenant (lanvera.tech)

-- Laptop: meetings. Chrome is the system default browser, so meeting links (Zoom, Meet)
-- from chat or calendar open here. Plain Chrome windows are all `google-chrome` now that
-- nothing passes --class any more. The Meet and Zoom web apps get their own
-- `chrome-<host>__...` app_id; the other web apps (WhatsApp, ChatGPT...) stay unruled.
place("google-chrome", 9)
place("chrome-meet\\.google\\.com__.*", 9)
place("chrome-.*zoom\\.us__.*", 9)
place("chromium", 10)

-- Chat apps: each on its own special workspace, shown only to reply (bin/omarchy-context
-- chat). A Teams call or Slack huddle runs where its app is; toggling it away keeps the
-- call going.
place("slack", "special:slack")
place("teams-for-linux", "special:teams") -- default Teams instance == Lanvera (Pythian is on Slack)
place("teams-personal", "special:teams-bss") -- BSS Teams; class/data-dir keep the old "personal" name on purpose

-- Every cloud PC's Entra login is the same class with the same title, and it maps
-- wherever the pointer is, so with two connects in flight you cannot tell which login
-- belongs to which host. bin/omarchy-cloudpc parks each one on its client's workspace by
-- matching the window's pid back to its own sdl-freerdp3. Float it so it stays a dialog
-- on top of that workspace instead of tiling into it and shrinking the session window.
o.window("^(freerdp-webview-aad-helper)$", {
	float = true,
	center = true,
	size = { 900, 760 },
})

o.window("^(omawrite)$", {
	float = true,
	center = true,
	size = { 700, 550 },
})

-- Secretary drop-down (bin/omarchy-secretary): the daily assistant on its own special
-- workspace, floating across the top like the Windows Win+Ctrl+S one. SUPER+S was
-- Omarchy's scratchpad, now on SUPER+SHIFT+S.
o.window("^(secretary)$", {
	workspace = "special:secretary silent",
	float = true,
	size = { "(monitor_w*0.9)", "(monitor_h*0.6)" },
	move = { "(monitor_w*0.05)", "(monitor_h*0.03)" },
})
o.bind("SUPER + S", "Secretary", "/home/daniel/repos/daniel/omarchy-overrides/bin/omarchy-secretary")

-- Offline assistant drop-down (bin/omarchy-pi): pi on a local Ollama model, on its own
-- special workspace, placed like the secretary.
o.window("^(pi-local)$", {
	workspace = "special:pi silent",
	float = true,
	size = { "(monitor_w*0.9)", "(monitor_h*0.6)" },
	move = { "(monitor_w*0.05)", "(monitor_h*0.03)" },
})
o.bind("SUPER + P", "Offline assistant", "/home/daniel/repos/daniel/omarchy-overrides/bin/omarchy-pi")

-- Music drop-down (bin/omarchy-music): cliamp on its own special workspace, floating and
-- centered, so it plays hidden and comes back on the same key. Replaces Omarchy's
-- SUPER+SHIFT+ALT+M "Music TUI", which launched or focused cliamp on a normal workspace;
-- that key stays unbound and the drop-down lives on SUPER+CTRL+M (was NextEvent).
o.window("^(cliamp)$", {
	workspace = "special:music silent",
	float = true,
	center = true,
	size = { "(monitor_w*0.6)", "(monitor_h*0.6)" },
})
hl.unbind("SUPER + SHIFT + ALT + M")
o.bind("SUPER + CTRL + M", "Music", "/home/daniel/repos/daniel/omarchy-overrides/bin/omarchy-music")

-- Always running: chat lands hidden on its special workspace.
o.launch_on_start("slack --enable-features=UseOzonePlatform --ozone-platform=wayland")
o.launch_on_start("teams-for-linux")
o.launch_on_start("teams-for-linux --class=teams-personal --user-data-dir=/home/daniel/.config/teams-personal")

-- A focused cloud PC asks for keyboard-shortcut inhibition, so without dont_inhibit these
-- keys go to Windows instead (SUPER+F1 opened the remote browser's help). Only these
-- binds escape; every other SUPER chord still reaches the VM.
local escape = { dont_inhibit = true }
o.bind("SUPER + F1", "Lanvera Cloud PC", context .. " vm lanvera", escape)
o.bind("SUPER + F2", "BSS Cloud PC", context .. " vm bss", escape)
o.bind("SUPER + F3", "F5 (Pythian) Cloud PC", context .. " vm f5", escape)
o.bind("SUPER + F4", "Lanvera.tech Cloud PC", context .. " vm lanvera-tech", escape)
o.bind("SUPER + SHIFT + F1", "Cycle left monitor", context .. " cycle", escape)
-- Chat on SUPER+ALT + the home row: S Slack (Pythian), A Lanvera Teams, D BSS Teams.
-- SUPER+ALT+S was Omarchy's "Move window to scratchpad"; SUPER+S (toggle scratchpad) stays.
hl.unbind("SUPER + ALT + S")
o.bind("SUPER + ALT + S", "Slack", context .. " chat slack", escape)
o.bind("SUPER + ALT + A", "Teams (Lanvera)", context .. " chat teams", escape)
o.bind("SUPER + ALT + D", "Teams (BSS)", context .. " chat teams-bss", escape)
o.bind("SUPER + F9", "Meeting mode", context .. " meeting", escape)
o.bind("SUPER + N", "Quick notes", context .. " notes")

-- Mouse side buttons: in Zen they cycle spaces (Zen's own CTRL+ALT+Left/Right). A bound
-- button is swallowed for every app, so elsewhere they are re-sent as ALT+Left/Right,
-- which is back/forward in Chrome, VS Code and Zed. Terminals get nothing: ALT+arrows
-- there are word motions or herdr keys, not navigation.
-- Down/up split as in Omarchy's bindings/clipboard.lua (send_shortcut can leave keys stuck).
local function send_once(mods, key)
	hl.dispatch(hl.dsp.send_key_state({ mods = mods, key = key, state = "down" }))
	hl.timer(function()
		hl.dispatch(hl.dsp.send_key_state({ mods = mods, key = key, state = "up" }))
	end, { timeout = 50, type = "oneshot" })
end

local function is_terminal(window)
	for _, tag in ipairs(window.tags or {}) do
		if tag:gsub("%*$", "") == "terminal" then
			return true
		end
	end
	return false
end

local function side_button(key)
	return function()
		local window = hl.get_active_window()
		if not window then
			return
		elseif window.class == "zen" then
			send_once("CTRL ALT", key)
		elseif not is_terminal(window) then
			send_once("ALT", key)
		end
	end
end

o.bind("mouse:275", "Back / previous Zen space", side_button("Left"))
o.bind("mouse:276", "Forward / next Zen space", side_button("Right"))

--------------------------------------------------------------------------------
-- Mac-style app keys on the key printed "cmd" (ALT here, Command on the Mac)
--------------------------------------------------------------------------------
-- Each ALT chord is re-sent as the Ctrl chord the focused app understands, the way
-- Omarchy's universal clipboard does it for SUPER. Terminals get the Ctrl+Shift form where
-- they have one, and the ALT chord itself where they do not, so Ctrl+Z, Ctrl+S, Ctrl+R...
-- keep meaning suspend, XOFF and history search there. herdr runs inside a terminal window,
-- so its window keeps tab/window keys to itself: Ctrl+Shift+T/W/N would act on the
-- terminal around herdr instead of on herdr.
-- Only the ALT letters listed here are taken; every other ALT chord (ALT+1..9 tab N,
-- ALT+arrows, herdr's ALT keys, readline's ALT+B/F/D) still reaches the app untouched.
local PASS = false

-- { key after ALT, description, app chord, terminal chord, herdr chord (defaults to terminal) }
local mac_keys = {
	{ "C", "Copy", { "CTRL", "C" }, { "CTRL SHIFT", "C" } },
	{ "V", "Paste", { "CTRL", "V" }, { "CTRL SHIFT", "V" } },
	{ "X", "Cut", { "CTRL", "X" }, PASS },
	{ "A", "Select all", { "CTRL", "A" }, { "CTRL SHIFT", "A" } },
	{ "Z", "Undo", { "CTRL", "Z" }, PASS },
	{ "SHIFT + Z", "Redo", { "CTRL SHIFT", "Z" }, PASS },
	{ "S", "Save", { "CTRL", "S" }, PASS },
	{ "F", "Find", { "CTRL", "F" }, PASS },
	{ "G", "Find next", { "CTRL", "G" }, PASS },
	{ "T", "New tab", { "CTRL", "T" }, { "CTRL SHIFT", "T" }, PASS },
	{ "SHIFT + T", "Reopen closed tab", { "CTRL SHIFT", "T" }, PASS },
	{ "W", "Close tab", { "CTRL", "W" }, { "CTRL SHIFT", "W" }, PASS },
	{ "N", "New window", { "CTRL", "N" }, { "CTRL SHIFT", "N" }, PASS },
	{ "L", "Address bar", { "CTRL", "L" }, PASS },
	{ "R", "Reload", { "CTRL", "R" }, PASS },
	{ "O", "Open file", { "CTRL", "O" }, PASS },
	{ "P", "Print / quick open", { "CTRL", "P" }, PASS },
	{ "SHIFT + P", "Command palette", { "CTRL SHIFT", "P" }, PASS },
	{ "slash", "Toggle comment", { "CTRL", "slash" }, PASS },
	{ "comma", "Settings", { "CTRL", "comma" }, PASS },
	{ "equal", "Zoom in", { "CTRL", "equal" }, { "CTRL", "equal" } },
	{ "minus", "Zoom out", { "CTRL", "minus" }, { "CTRL", "minus" } },
	{ "0", "Reset zoom", { "CTRL", "0" }, { "CTRL", "0" } },
	{ "bracketleft", "Back", { "ALT", "Left" }, PASS },
	{ "bracketright", "Forward", { "ALT", "Right" }, PASS },
}

local function mac_key(spec)
	local trigger, description, app, terminal, herdr = spec[1], spec[2], spec[3], spec[4], spec[5]
	if herdr == nil then
		herdr = terminal
	end
	local mods, key = "ALT", trigger
	if trigger:match("^SHIFT %+ ") then
		mods, key = "ALT SHIFT", trigger:sub(9)
	end

	o.bind("ALT + " .. trigger, description, function()
		local window = hl.get_active_window()
		local chord = app
		if window and window.class == "org.omarchy.herdr" then
			chord = herdr
		elseif window and is_terminal(window) then
			chord = terminal
		end
		if chord then
			send_once(chord[1], chord[2])
		else
			send_once(mods, key)
		end
	end)
end

for _, spec in ipairs(mac_keys) do
	mac_key(spec)
end

-- cmd+Q closes the window everywhere, as on the Mac.
o.bind("ALT + Q", "Close window", hl.dsp.window.close())

-- cmd+SPACE opens the launcher, like Spotlight. It was Omarchy's dictation toggle, which
-- keeps SUPER+CTRL+X and push-to-talk on F9 (bindings.lua).
hl.unbind("ALT + SPACE")
do
	local manifest = os.getenv("HOME") .. "/.config/omarchy/plugins/typecraft.oma-cast/manifest.json"
	local file = io.open(manifest, "r")
	if file then
		file:close()
		o.bind("ALT + SPACE", "oma-cast launcher", hl.dsp.global("oma-cast:toggle"))
	else
		o.bind("ALT + SPACE", "Omarchy menu", { menu = "root" })
	end
end

-- Lock on the Mac's ⌃⌘Q keys (ctrl = CTRL, cmd = ALT here). Screenshots stay on the MX Keys
-- screenshot key, which works on both machines.
o.bind("CTRL + ALT + Q", "Lock system", "omarchy-system-lock")

-- Print copies the screenshot to the clipboard without saving a file. Omarchy's default does
-- both; SUPER+CTRL+ALT+C still does, for when a file is wanted.
hl.unbind("PRINT")
o.bind("PRINT", "Screenshot to clipboard", "omarchy-capture-screenshot smart copy")

-- ctrl+LEFT/RIGHT walk the workspaces of the focused monitor, like macOS Spaces. Word
-- jumps in apps and shells lose these keys; Ctrl+Shift+arrows (select by word) and herdr's
-- Ctrl+Alt+arrows are different chords and keep working.
o.bind("CTRL + LEFT", "Previous workspace on this monitor", hl.dsp.focus({ workspace = "m-1" }))
o.bind("CTRL + RIGHT", "Next workspace on this monitor", hl.dsp.focus({ workspace = "m+1" }))

-- Undocked (laptop only) every workspace collapses onto the laptop panel; SUPER+1..0
-- and the F-keys still work, there is just one screen to show them on.
