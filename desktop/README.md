# Noodle for Windows

A Tauri 2 app around `core/`. The GNOME extension stays the Linux version; this folder is the Windows one (macOS later). The timer is the core, unchanged: this app only senses, stores, and opens windows.

**Status: written and type-checked, never run on Windows.** See "What has not been verified" below.

## How it fits together

```
desktop/
  ui/                 the web side, plain HTML/CSS/JS, no build step
    index.html        every window loads this; js/main.js picks the role
    noodle.css
    js/bridge.js      the only file that talks to Tauri (or to the mock)
    js/brain.js       hidden window that runs core/ (App, Surfaces) and answers place requests
    js/pill.js  popover.js  card.js  alert.js  glow.js  takeover.js  settings.js  stats.js
                      each draws its part of the picture core/surfaces.js makes; no words of their own
    js/settings-schema.js   core/settings.js for this OS (rows, normalize, engineConfig)
    js/motion.js      core/motion.js as CSS variables and Web Animations
    js/placement.js   where every window goes, Windows and macOS (pure; the brain runs it)
    core/             copied from ../core at build time (git-ignored)
  src-tauri/          the native side, Rust
    build.rs          copies ../../core into ui/core, then runs tauri-build
    src/main.rs       plugins, commands, start-up
    src/shell.rs      every window; measures the monitors and moves windows where the brain says
    src/files.rs      settings, log, state, pill position as JSON
    src/tray.rs       tray icon and menu
    src/ticker.rs     one tick a second with what the sensors see
    src/platform/     win/ (Win32 and WinRT) and other.rs (stubs)
  mock/               a fake desktop that plays the native side in a browser
    mock.js           the shared part: commands, events, clock, sensors
    win.js  mac.js    each desktop and what it measures for placement.js
  scripts/serve.mjs   static server for the mock
  scripts/check-mock.mjs  check-mock-mac.mjs   the repeatable UI checks (check-kit.mjs is shared)
  scripts/make-icon.mjs    the app icon source
```

**The brain.** A hidden webview runs the core as ES modules, exactly as the GNOME extension does in gjs. Rust sends it `tick` (`{reasons, idleMs, screens}`) every second, plus `lock`, `unlock`, `quit` and `place`. The brain sends one `state` event to every window and asks Rust for the windows it wants with the `surfaces` command. Windows send their buttons back to the brain as `action` events. So there is one copy of the timer, and the Rust side holds no Noodle logic.

**Screen lock** works as it does on GNOME, where locking disables the extension: lock stops the App and saves it, and unlock starts a fresh one, which counts a lock of 5 minutes or more as a break.

**Windows size themselves.** Each page measures itself and calls `fit`. Rust (or the mock) sends the brain `place {label, size, g}`, where `g` is the monitors (with work areas and scale), the pill's rectangle and where it was dragged, and what the alert shows. The brain answers with `put {label, rect}` from `js/placement.js`, and Rust sizes, moves and then shows the window. The brain calls `place_all` once it listens, for requests sent before that. The macOS rules (and the window levels and Spaces) are code and comments in the same file.

| Window | What | Where |
| --- | --- | --- |
| `pill` | Noodle and the minutes left. Click: popover. Drag: move (remembered) | above the taskbar corner |
| `popover` | the GNOME popover | above the pill; hides on focus loss |
| `card` | eye toast (click-through) or nudge | above the pill |
| `alert-<i>` | nag, or the pressure card | every monitor |
| `glow-<i>` | red edge for pressure, click-through | every monitor, whole screen |
| `take-<i>` | the break; hold Esc 3 s to leave | every monitor, whole screen |
| `settings`, `stats` | ordinary windows | centred |

The tray icon is the backup route: the pose as icon, minutes left as tooltip, and a menu (break now, hold 30/60, release, settings, stats, quit).

### Commands (Rust, and the same names in `mock/mock.js`)

`load`, `write_doc {name, data}`, `save_settings {settings}`, `surfaces {want}`, `fit {w, h}`, `put {label, rect}`, `place_all`, `toggle_popover`, `hide_popover`, `open_window {name}`, `drag_pill`, `set_tray {tooltip, icon}`, `sound {name}`.

### Sensors

Each one has its own `pause-on-*` setting.

| Reason | How |
| --- | --- |
| idle | `GetLastInputInfo` |
| mic, camera | `HKCU\...\CapabilityAccessManager\ConsentStore\{microphone,webcam}` and their `NonPackaged` subkeys: `LastUsedTimeStop == 0` means in use. Undocumented, isolated in `platform/win/consent.rs` |
| share | best effort, and labelled so in settings: looks for the "you are sharing" bars of Chrome/Edge, Teams and Zoom by window title |
| video | `SHQueryUserNotificationState`: busy, D3D full screen or presentation mode, ignored when our own window is in front |
| dnd | `SHQueryUserNotificationState` quiet time, or `Windows.UI.Shell.FocusSessionManager` (Windows 11 build 23504+, false elsewhere) |
| lock | `WTSRegisterSessionNotification` on a hidden window of our own |

The whole-screen grey is `MagSetFullscreenColorEffect`, opt-in (`grayscale`, off by default).

### Files

`%APPDATA%\app.noodle.breakreminder\`: `settings.json`, `log.json`, `state.json` (same shapes as on GNOME), and `place.json` (the pill position). Writes go to a `.tmp` file, then a rename.

## Build on Windows

You need Windows 10 or 11, the [Tauri prerequisites](https://v2.tauri.app/start/prerequisites/) (Microsoft C++ Build Tools with "Desktop development with C++"; WebView2 is already on Windows 10/11), Rust (`rustup`, the MSVC toolchain) and Node 20+.

```bat
cd desktop
npm ci
npx tauri dev      :: run it, with logs in the terminal
npx tauri build    :: installer in src-tauri\target\release\bundle\nsis\
```

The installer is per-user NSIS and unsigned, so SmartScreen will warn. `.github/workflows/windows.yml` builds the same installer on `windows-latest` and keeps it as the `noodle-windows-installer` artifact.

## Mock mode (any OS, no Rust)

```sh
cd desktop
npm ci                          # Playwright and the Tauri CLI
node scripts/serve.mjs          # then open one of:
#   http://127.0.0.1:5178/mock/            Windows
#   http://127.0.0.1:5178/mock/?os=mac     macOS
```

The "Desktop" switch at the top left of the control strip flips between the two and keeps the other options. Both have two fake monitors (`?monitors=1` for one) and controls to move the clock (`+20 s` ... `to due`), toggle each sensor, set idle time, lock and unlock, and seed a week of history. Each Noodle window is an iframe running the real UI code; `mock/mock.js` stands in for Rust, with `mock/win.js` or `mock/mac.js` for the desktop itself.

The Windows mock has a taskbar with the tray. The macOS mock has a menu bar on each display (Apple menu and app menus left; Noodle, battery, Wi-Fi, Spotlight, Control Centre and the clock right), a Dock on the built-in display, Notes, Photos and Safari windows, and a "macOS" control group: `notch` (also `?notch=0`) and "app full screen on 1/2" (also `?fullscreen=2`), which puts that display into Keynote's fullscreen Space with no menu bar or Dock. Clicking a display makes it the active one; clicking a window brings its app forward.

### The platform value

`ui/js/bridge.js` exports `os`, `'windows'` or `'mac'`. It comes from `window.__NOODLE__.os` (Rust injects it next to `w` and `label`) or the mock's `?os=mac`; a build that says nothing is the Windows one, so the Windows Rust needs no change. `main.js` puts it on `<html data-os>` for the CSS. What follows it:

- the brain draws the macOS menu bar item instead of the tray icon (`ui/js/menubar-item.js`) and never asks for grey;
- the glow page adds a dark wash;
- cards and the nag drop down from above, with less top margin;
- settings hide the grey switch and use macOS words (menu bar, display, Focus, log in).

### macOS: decided, and the placement rules

The full rules, levels and Spaces included, are written once at the top of `mock/mac.js`; the Rust side is to match them. In short:

- **No pill.** The menu bar item is the tray icon with a wider picture: Noodle's pose and the text (`50m`, `now`, `+4m`, `held`, `eyes 12`, `3:10`) drawn as one chip, 18 pt high at 2x, not a template image, so it reads on light and dark menu bars. `set_tray` also gets `title` (the text, for VoiceOver) and, during the posture wiggle, 14 frames marked `frame: 'wiggle'`. Left click: popover. Right click: the tray menu.
- **Popover**: under the clicked item, centred on it, top at the menu bar's bottom edge.
- **Eye toast and nudge**: on the active display, hanging under the item (right edges lined up, top at the menu bar). In a fullscreen Space: the display's top right corner.
- **Nag**: top right under the menu bar, every display. **Pressure**: dark wash plus red edge over each whole display (menu bar included), clicks pass through, card centred. No grey on macOS.
- **Takeover**: every whole display, over the menu bar and the Dock; the active display gets the message and Esc. Hold Esc 3 s, typing is teased.
- Every window joins all Spaces and may sit beside a fullscreen app, so the cards and the takeover show over another app's fullscreen Space.
- Sensors: the same five reasons. `share` stays best effort, `dnd` means a Focus is on.
- Not for the App Store for now.

### The checks

```sh
cd desktop
npx playwright install chromium   # once
node scripts/check-mock.mjs       # Windows; add --headed to watch, --verbose for Playwright's call log
node scripts/check-mock-mac.mjs   # macOS
```

The macOS script walks the menu bar item on every display, the popover under the item on either display, macOS settings words, the eye toast and nudge under the item, the nag under the menu bar, the wash and glow (and clicks passing through them to Safari), no grey, the takeover over the menu bar and the Dock, teasing and Esc, a display in a fullscreen Space (nudge, nag, wash and takeover all reach it), a chosen break, a mic hold, a lock, the posture wiggle, and one display with and without the notch. Its screenshots are `mac-*.png`.

The check compares the settings schema with the GNOME gschema, then walks every surface on two monitors and on one: pill, tray, popover, settings, stats, eye toast, nudge, nag, pressure glow and grey, takeover, teasing, Esc hold, a taken break, a mic hold, a 6-minute lock, pill drag and posture wiggle. It fails on any console error or warning, and writes screenshots to `desktop/.check-out/`.

Both checks also compare drawn text with the picture `core/surfaces.js` makes (`agrees` in `check-kit.mjs`).

The core's own tests run with gjs from the repo root: `gjs -m tests/engine.test.js` (and `stats`, `app`, `look`, `settings`, `surfaces`, `palette`, `poses`, `placement`).

### Type-checking the Rust off Windows

```sh
rustup target add x86_64-pc-windows-msvc
cd desktop/src-tauri
cargo check --target x86_64-pc-windows-msvc
```

tauri-build compiles a Windows resource file and needs `llvm-rc` for that on Linux. For a check only (nothing is linked), a stand-in `llvm-rc` on `PATH` that writes an empty file to the path after `/fo` is enough. With LLVM installed, the real one works.

## What has not been verified

Nothing here has run on Windows. `cargo check` passes for `x86_64-pc-windows-msvc`, so the code type-checks against Tauri 2.13 and windows 0.62, but its behaviour is untested. The parts most likely to need work:

- transparent, undecorated, always-on-top windows sizing and placing correctly at mixed DPI;
- placement going through the brain (`place` event, `put` command): no visible jump between a window's creation and its first `put`;
- `show()` not stealing focus for windows built with `focused(false)`, and alerts staying above the glow;
- click-through (`set_ignore_cursor_events`) for the toast and the glow;
- the takeover getting keyboard focus (Windows may refuse foreground to a background app);
- the hidden brain webview keeping its timers running (the browser args turn off throttling);
- the pill drag (`start_dragging` called after the pointer has moved);
- every sensor, above all mic/camera, quiet time vs Focus Assist, and the share guess;
- grey from the magnifier, and the autostart registry entry.
