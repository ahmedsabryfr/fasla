# Fasla for Windows and macOS

A Tauri 2 app around `core/`. The GNOME extension stays the Linux version; this folder is the Windows and the macOS one. The timer is the core, unchanged: this app only senses, stores, and opens windows.

**Status: written and type-checked, never run on Windows or on a Mac.** See "What has not been verified" below.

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
    js/panel.js       the one panel: plays core/moves.js on the shapes in core/panels.js
    js/actor.js       Noodle where he moves, still or playing an act from core/acting/
    js/icons.js       core/icons.js as elements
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
    src/platform/     win/ (Win32 and WinRT), mac/ (AppKit, CoreAudio, CoreMediaIO, IOKit) and other.rs (stubs)
    tauri.macos.conf.json  Info.plist   the macOS bundle: app and dmg, macOS 12+, no Dock icon
  mock/               a fake desktop that plays the native side in a browser
    mock.js           the shared part: commands, events, clock, sensors
    win.js  mac.js    each desktop and what it measures for placement.js
  scripts/serve.mjs   static server for the mock
  scripts/check-mock.mjs  check-mock-mac.mjs   the repeatable UI checks (check-kit.mjs and check-prayer.mjs are shared)
  scripts/make-icon.mjs    the app icon source
```

**The brain.** A hidden webview runs the core as ES modules, exactly as the GNOME extension does in gjs. Rust sends it `tick` (`{reasons, idleMs, screens}`) every second, plus `lock`, `unlock`, `quit` and `place`. The brain sends one `state` event to every window and asks Rust for the windows it wants with the `surfaces` command. Windows send their buttons back to the brain as `action` events. So there is one copy of the timer, and the Rust side holds no Noodle logic.

**Screen lock** works as it does on GNOME, where locking disables the extension: lock stops the App and saves it, and unlock starts a fresh one, which counts a lock of 5 minutes or more as a break.

**Windows size themselves.** Each page measures itself and calls `fit`. Rust (or the mock) sends the brain `place {label, size, g}`, where `g` is the monitors (with work areas and scale), the pill's rectangle and where it was dragged, and which panel is up. The brain answers with `put {label, rect}` from `js/placement.js`, and Rust sizes, moves and then shows the window. The brain calls `place_all` once it listens, for requests sent before that. The macOS rules (and the window levels and Spaces) are code and comments in the same file.

| Window | What | Where |
| --- | --- | --- |
| `pill` | his face, the line that fills through the hour, a few letters when they matter. Click: the menu (or it counts the glass he asked for). Drag: move (remembered) | above the taskbar corner |
| `popover` | the menu, with the Today page in it | on the pill; hides on focus loss |
| `card` | the panel at his home: a break is due, eyes, hello, a new version. Also he himself, looking out or hanging there. Click-through when it has no buttons | on the pill |
| `alert-<i>` | the panel on every screen: you ignored it, the last call, the ten seconds before the break | every monitor |
| `glow-<i>` | the room at the last call, dim and warm at its edges, and the panel while it crosses the screen; click-through | every monitor, whole screen |
| `take-<i>` | the break; hold Esc 3 s to leave. A click on another monitor's brings the main one there | every monitor, whole screen |
| `settings`, `stats` | ordinary windows. Settings has the "Make him yours" tab; `stats` is "All history" | centred |

A panel's window is opened once, at the panel's final size plus the room it needs to move in. The panel pours, grows and turns inside it, so no window is ever resized while something moves. Where one window hands over to another (home to the middle of the screen, or into the break screen), the later one starts from the rectangle the earlier one ended on.

The tray icon is the backup route: his face as icon, what is next as tooltip, and a menu (stand up now, hold 30/60, release, settings, all history, quit).

### Commands (Rust, and the same names in `mock/mock.js`)

`load`, `write_doc {name, data}`, `save_settings {settings}`, `surfaces {want}`, `fit {w, h}`, `put {label, rect}`, `place_all`, `toggle_popover`, `hide_popover`, `open_window {name}`, `drag_pill`, `set_tray {tooltip, icon, title}`, `sound {name}`, `update_check`, `update_install`.

### Updates

`src/updates.rs` uses Tauri's updater plugin from Rust only; no window may call the plugin itself (the capability stays `core:default`). The brain decides when with `core/updates.js`: a minute after start and then once a day it calls `update_check`, which answers `{version, notes}` or null; a failure is silent. The panel, the row in the menu and the pill's dot come from the picture. "Update now" calls `update_install`: it checks again, downloads (sending `update-progress {done, total}`), verifies the signature and installs. On Windows the plugin then starts the NSIS installer (passive, with `/R`, so the installer starts the new version) and exits the app; on macOS it swaps the `.app` and `update_install` restarts the app. An error comes back to the brain, which says so in the same panel and carries on. What is remembered (last check, skipped version, the offer) is `updates.json` next to the other documents; `load` also returns the running `version`. The endpoint, public key and install mode are `plugins.updater` in `tauri.conf.json`. In the mock, the "Update" controls offer a pretend 9.9.9 and can make the install fail.

### Sensors

Each one has its own `pause-on-*` setting.

Windows:

| Reason | How |
| --- | --- |
| idle | `GetLastInputInfo` |
| mic, camera | `HKCU\...\CapabilityAccessManager\ConsentStore\{microphone,webcam}` and their `NonPackaged` subkeys: `LastUsedTimeStop == 0` means in use. Undocumented, isolated in `platform/win/consent.rs` |
| share | best effort, and labelled so in settings: looks for the "you are sharing" bars of Chrome/Edge, Teams and Zoom by window title |
| video | `SHQueryUserNotificationState`: busy, D3D full screen or presentation mode, ignored when our own window is in front |
| dnd | `SHQueryUserNotificationState` quiet time, or `Windows.UI.Shell.FocusSessionManager` (Windows 11 build 23504+, false elsewhere) |
| lock | `WTSRegisterSessionNotification` on a hidden window of our own |

The whole-screen grey is `MagSetFullscreenColorEffect`, opt-in (`grayscale`, off by default).

macOS (`src/platform/mac/`). None of these asks for a permission, so the user sees no prompt for them:

| Reason | How | Limits |
| --- | --- | --- |
| idle | `CGEventSourceSecondsSinceLastEventType`, HID state, any input | needs no Input Monitoring permission |
| mic | macOS 14+: CoreAudio's process list, any process but ours with `kAudioProcessPropertyIsRunningInput`. Before 14: any input device with `kAudioDevicePropertyDeviceIsRunningSomewhere` | before 14 the flag is per device, so music on a headset that has a mic (AirPods) also reads as the mic. Something that listens all the time (a dictation or voice-control helper) reads as the mic |
| camera | CoreMediaIO, any device with `kCMIODevicePropertyDeviceIsRunningSomewhere` | virtual cameras (OBS) count once something opens them |
| video | IOKit `IOPMCopyAssertionsByProcess`: any process but ours holding `PreventUserIdleDisplaySleep` | players, browsers playing a video, Keynote and video calls hold it; so do keep-awake tools (`caffeinate -d`, Amphetamine), which then read as video too |
| share | best effort: the `screensharingd` process is running (Apple's Screen Sharing and Remote Management start it for a session) | Zoom, Meet, Teams and other apps are not seen: macOS says who is capturing the screen only with the Screen Recording permission, which we do not ask for. The daemon may stay a little after a session ends |
| dnd | best effort: `~/Library/DoNotDisturb/DB/Assertions.json` has a record, i.e. a Focus was turned on by hand | a Focus from a schedule, an app or a place is not seen; the file is undocumented and may move; if macOS refuses the read, Focus reads as off. The public API (`INFocusStatusCenter`) needs a permission prompt and an entitlement |
| lock | the `com.apple.screenIsLocked` and `screenIsUnlocked` distributed notifications, plus NSWorkspace sleep, wake and user switch. Waking counts as unlocked only if `CGSessionCopyCurrentDictionary` says the lock screen is not up | |

No grey on macOS (`set_grayscale` does nothing). `sound` plays the system sounds Glass (`complete`) and Funk (`dialog-warning`).

Windows on macOS (`src/platform/mac/window.rs`, `desk.rs`): every Fasla window but settings and stats joins all Spaces and may sit beside a fullscreen app (`canJoinAllSpaces | fullScreenAuxiliary | stationary | ignoresCycle`). Levels: glow 25, popover, card and alert 101, takeover 1000 (over the menu bar and the Dock). Cards and alerts show with `orderFrontRegardless`, so the user's app keeps focus, and take the first click (`acceptFirstMouse`). They are Tauri's ordinary NSWindows, not non-activating panels, so a click on a panel makes Fasla the active app; when the panel, the menu or the break goes and no settings or stats window is open, Fasla calls `deactivate` and focus goes back to the app before it. The brain's webview opts out of WebKit's background throttling (macOS 14+), and the app opts out of App Nap.

`place` sends what `mock/mac.js` measures, in points: every `NSScreen` with its visible frame, its menu bar height (what the visible frame leaves at the top, else the notch's safe area or the status bar's thickness), `fs` when another app's window covers the whole display at the normal level (from `CGWindowListCopyWindowInfo`, which gives owner, level and bounds without the Screen Recording permission), the active display (the frontmost app's front window, else the pointer), the display whose item was clicked (the pointer at the last left click on the item), and the item on every display (from the status item's window frame, at the same distance from the right edge on each display). `put` then sizes and moves in points.

The menu bar item is the tray icon: `set_tray` gets the chip at 2x, shown 18 pt high and not as a template, `title` becomes the item's accessibility label (the words are already in the picture, so it is not shown as text), and the tooltip stays the tooltip. The 14 wiggle frames are 14 `set_tray` calls.

### Files

`%APPDATA%\app.fasla.breakreminder\` on Windows, `~/Library/Application Support/app.fasla.breakreminder/` on macOS: `settings.json`, `log.json`, `state.json`, `prayer.json` (same shapes as on GNOME), and on Windows `place.json` (the pill position). Writes go to a `.tmp` file, then a rename.

## Build on Windows

You need Windows 10 or 11, the [Tauri prerequisites](https://v2.tauri.app/start/prerequisites/) (Microsoft C++ Build Tools with "Desktop development with C++"; WebView2 is already on Windows 10/11), Rust (`rustup`, the MSVC toolchain) and Node 20+.

```bat
cd desktop
npm ci
npx tauri dev      :: run it, with logs in the terminal
npx tauri build    :: installer in src-tauri\target\release\bundle\nsis\
```

The installer is per-user NSIS and unsigned, so SmartScreen will warn: "More info", then "Run anyway". `.github/workflows/windows.yml` builds the same installer on `windows-latest` and keeps it as the `fasla-windows-installer` artifact.

## Releases and updates

The version is set in one go by `tools/set-version.sh X.Y.Z` (`tauri.conf.json`, `Cargo.toml`, `Cargo.lock`, `package.json`, `package-lock.json` and the extension's `metadata.json`). The steps for a release are in the main [README](../README.md#releases).

The updater reads `plugins.updater` in `tauri.conf.json`: the public key, and one address, `releases/latest/download/latest.json` on GitHub. An ordinary build makes no update files and needs no key. Only the release workflow adds `--config ../tools/tauri-release.conf.json`, which turns on `bundle.createUpdaterArtifacts`; that build needs the private key in `TAURI_SIGNING_PRIVATE_KEY` (the key or a path to it) and its password in `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`. It writes a `.sig` next to the Windows installer, and `Fasla.app.tar.gz` with its `.sig` on macOS. `tools/make-latest-json.sh` turns the signatures into `latest.json`.

## Build on macOS

You need macOS 12 or later, the Xcode Command Line Tools (`xcode-select --install`), Rust (`rustup`) and Node 20+.

```sh
cd desktop
npm ci
npx tauri dev      # run it, with logs in the terminal
npx tauri build    # Fasla.app and a .dmg in src-tauri/target/release/bundle/{macos,dmg}/
# both kinds of Mac in one app:
rustup target add aarch64-apple-darwin x86_64-apple-darwin
npx tauri build --target universal-apple-darwin
```

`tauri.macos.conf.json` adds the `app` and `dmg` bundles, macOS 12 as the minimum, and ad-hoc signing (`signingIdentity: "-"`); `Info.plist` adds `LSUIElement`, so there is no Dock icon and no app menu (the app also sets the accessory activation policy, which covers `tauri dev`). Not for the App Store, not notarised. A Mac that downloaded the app will refuse to open it the first time: Control-click it and choose Open (macOS 15: System Settings, Privacy & Security, Open Anyway), or `xattr -dr com.apple.quarantine /Applications/Fasla.app`. Move it to Applications before the first run, so the login item points at the right place.

Start at login uses the autostart plugin's LaunchAgent (`~/Library/LaunchAgents/Fasla.plist`). macOS 13+ shows a "Background Items Added" notice the first time; that is a notice, not a question.

`.github/workflows/macos.yml` builds the universal app on `macos-latest` and keeps the `.dmg` and a zipped `.app` as the `fasla-macos` artifact.

### Permission prompts

None are expected. No sensor needs a permission (see the table), the app does not record audio, video or the screen, and it reads window owners and bounds but never window titles. If a prompt does appear on a real Mac, that is a finding: note which one and when.

### First run on a real Mac: what to check

1. It starts with no Dock icon, and the chip shows in the menu bar at the right height (18 pt, sharp, colours kept on a light and a dark menu bar), with VoiceOver reading its words.
2. Left click opens the menu, joined to the menu bar with Noodle under the item, on the display you clicked; clicking elsewhere hides it and gives focus back. Right click opens the menu.
3. With the clock moved to an eye break or a due break: the panel hangs from the menu bar on the active display with Noodle under the item, does not take focus from the app you type in, and its buttons work with one click.
4. Ignore it: he stays hanging, then the bigger panel is on every display. At the last call the room dims and its edges are warm on each whole display, menu bar included, the panel stands in the middle, and clicks beside it pass through to the app below.
5. The break opens out of that panel and covers every display, the menu bar and the Dock; the active display gets the buttons, Esc held 3 s leaves, and focus goes back to your app afterwards.
6. Put an app in full screen (green button) on one display: the panels, the dim room and the break still show over it.
7. Notch Macs: the menu and the panels start below the taller menu bar.
8. Sensors, one by one with their settings on: idle (hands off), mic (a voice memo; on macOS 13 and older try music on AirPods too), camera (Photo Booth), video (a full-screen YouTube video, then `caffeinate -d`), dnd (turn on Do Not Disturb by hand, then by schedule), share (Screen Sharing from another Mac).
9. Lock the screen (Ctrl-Cmd-Q) for 5+ minutes, unlock: it counts as a break. Sleep and wake with and without a password.
10. Leave it in the background for an hour with every window hidden: the minutes in the menu bar keep counting down on time.
11. Turn start at login on, log out and in.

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

`ui/js/bridge.js` exports `os`, `'windows'` or `'mac'`. It comes from `window.__NOODLE__.os` (the macOS build of `shell.rs` injects `'mac'` next to `w` and `label`) or the mock's `?os=mac`; a build that says nothing is the Windows one, so the Windows Rust injects nothing. `main.js` puts it on `<html data-os>` for the CSS. What follows it:

- the brain draws the macOS menu bar item instead of the tray icon (`ui/js/menubar-item.js`) and never asks for grey;
- panels hang from the menu bar instead of standing on the pill, and he drops in head first instead of climbing up;
- a click always opens the menu, so the glass of water is counted there;
- settings hide the grey switch and use macOS words (menu bar, display, Focus, log in).

### macOS: decided, and the placement rules

The full rules, levels and Spaces included, are written once at the top of `mock/mac.js` and in `ui/js/placement.js`; `src/platform/mac/` and the macOS branches of `shell.rs` and `tray.rs` follow them. In short:

- **No pill.** The menu bar item is the tray icon with a wider picture: Noodle's face, the line and the text (`8m`, `now`, `4m late`, `12`, `3:10`) drawn as one chip, 18 pt high at 2x, not a template image, so it reads on light and dark menu bars. `set_tray` also gets `title` (the text, for VoiceOver) and, during the posture wiggle, 14 frames marked `frame: 'wiggle'`. Left click: the menu. Right click: the tray menu.
- **The menu and the panels** hang from the menu bar, their top at its bottom edge, so that Noodle, who stands at their right, is under the item (`spot()` in `placement.js`). A panel is on the active display. In a fullscreen Space there is no menu bar: it hangs from the top edge of the display, where his item was.
- **You ignored it**: the same on every display. **The last call**: every whole display dims, menu bar included, with warm edges; clicks pass through; the panel stands in the middle of each. No grey on macOS.
- **The break**: every whole display, over the menu bar and the Dock; the active display gets the buttons and Esc. Hold Esc 3 s, typing is teased.
- Every window joins all Spaces and may sit beside a fullscreen app, so the panels and the break show over another app's fullscreen Space.
- Sensors: the same five reasons. `share` stays best effort, `dnd` means a Focus is on.
- Not for the App Store for now.

### The checks

```sh
cd desktop
npx playwright install chromium   # once
node scripts/check-mock.mjs       # Windows; add --headed to watch, --verbose for Playwright's call log
node scripts/check-mock-mac.mjs   # macOS
```

The macOS script walks the menu bar item on every display, the menu under the item on either display, macOS settings words, eyes and a due break under the item, the bigger panel on both displays, the last call (and clicks passing through it to Safari), no grey, the break over the menu bar and the Dock, teasing and Esc, a display in a fullscreen Space, a chosen break, a mic hold, a lock, the posture wiggle, and one display with and without the notch. Its screenshots are `mac-*.png`.

The check compares the settings schema with the GNOME gschema, then walks every surface on two monitors and on one: pill, tray, the menu and its Today page, settings, "Make him yours", all history, hello, eyes, a due break, him hanging there, the bigger panel, the last call and grey, the ten seconds, the break, teasing, Esc hold, a taken break, water, an update, a mic hold, a 6-minute lock, pill drag and posture wiggle. Run one script at a time: both at once starve the machine and give false failures. It fails on any console error or warning, and writes screenshots to `desktop/.check-out/`.

Both run in a time zone where it is ten in the morning, because the checks move the clock on by more than three hours and "Done today" ends at four in the morning. `--hour 1` starts them at another hour.

Both checks also compare drawn text with the picture `core/surfaces.js` makes (`agrees` in `check-kit.mjs`).

The core's own tests run with gjs from the repo root: `gjs -m tests/engine.test.js` (the whole list is in the main [README](../README.md#tests)).

### Type-checking the Rust off Windows and off a Mac

```sh
rustup target add x86_64-pc-windows-msvc aarch64-apple-darwin x86_64-apple-darwin
cd desktop/src-tauri
cargo check --target x86_64-pc-windows-msvc
CC_aarch64_apple_darwin=fake-cc AR_aarch64_apple_darwin=fake-ar cargo check --target aarch64-apple-darwin
CC_x86_64_apple_darwin=fake-cc AR_x86_64_apple_darwin=fake-ar cargo check --target x86_64-apple-darwin
```

tauri-build compiles a Windows resource file and needs `llvm-rc` for that on Linux. For a check only (nothing is linked), a stand-in `llvm-rc` on `PATH` that writes an empty file to the path after `/fo` is enough. With LLVM installed, the real one works.

For the Apple targets, `objc2-exception-helper` compiles one Objective-C file with the target's C compiler, which needs the macOS SDK. Again nothing is linked, so stand-ins do: a `fake-cc` that writes an empty file to the path after `-o`, and a `fake-ar` that writes `!<arch>` and a newline to the `.a` it is given.

A plain Linux `cargo check` needs the GTK and WebKitGTK development packages (`libwebkit2gtk-4.1-dev` and friends). Without them, `PKG_CONFIG` pointing at a stand-in that answers `99.0` to `--modversion` and nothing to anything else gets a check through.

## What has not been verified

Nothing here has run on Windows or on a Mac. `cargo check` passes for `x86_64-pc-windows-msvc`, `aarch64-apple-darwin` and `x86_64-apple-darwin` (and Linux), so the code type-checks against Tauri 2.13, windows 0.62 and objc2 0.6 with objc2-app-kit 0.3, but its behaviour is untested. Nothing was linked for macOS either, so a missing framework would only show at the first real build.

On Windows, the parts most likely to need work:

- transparent, undecorated, always-on-top windows sizing and placing correctly at mixed DPI;
- placement going through the brain (`place` event, `put` command): no visible jump between a window's creation and its first `put`;
- `show()` not stealing focus for windows built with `focused(false)`, and alerts staying above the glow;
- click-through (`set_ignore_cursor_events`) for panels without buttons and for the glow;
- the handovers between windows (home to the middle, panel into the break screen): one window should appear exactly where the other leaves, with no blink;
- the takeover getting keyboard focus (Windows may refuse foreground to a background app);
- the hidden brain webview keeping its timers running (the browser args turn off throttling);
- the pill drag (`start_dragging` called after the pointer has moved);
- every sensor, above all mic/camera, quiet time vs Focus Assist, and the share guess;
- grey from the magnifier, and the autostart registry entry.

On macOS, most likely first:

- the menu bar item's picture: its size (Tauri's tray scales icons to at most 22 pt, so the chip is handed to tray-icon at scale 2 to get 18 pt) and the item's frame, which the menu and panels hang from;
- a click on a panel making Fasla active (they are NSWindows, not non-activating panels) and `deactivate` handing focus back afterwards;
- windows showing over another app's fullscreen Space (collection behaviour on Tauri's windows of an accessory app), and the `fs` guess from window bounds;
- the takeover getting key focus at the screen saver level, and covering the menu bar and the Dock;
- the hidden brain's timers on macOS 12 and 13, where WebKit's throttling cannot be turned off;
- every sensor, above all dnd (the Focus file) and share, which are guesses; mic before macOS 14;
- no Edit menu in an accessory app, so Cmd-C and Cmd-V may not work in the settings window;
- the `.dmg` step on CI, and the LaunchAgent path when the app is not in Applications.
