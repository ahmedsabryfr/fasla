# Noodle core

Everything about Noodle that is the same on every desktop lives here. The GNOME extension in `extension/` is the first app built on it. A macOS, Windows or KDE app is a second folder next to it that imports this one.

The core is plain JavaScript modules with no dependencies and no imports from any platform. It runs unchanged in gjs, Node, a browser, a webview, and JavaScriptCore. It never reads a clock, a file or a sensor itself. The platform hands those in.

## What is in here

| File | What it does |
| --- | --- |
| `app.js` | The object a platform talks to. Wraps the three files below. |
| `engine.js` | The break rhythm as a state machine: work, heads-up, nudge, nag, pressure, takeover, break. |
| `store.js` | The log of each day and the saved timer state. |
| `stats.js` | Turns a day's log into numbers: breaks taken, longest sit, streak. |
| `copy.js` | Every line Noodle says, including the small print on the cards (`cards`), the one-liners after an action (`said`) and the first hello (`intro`), the bar and popover words (`bar`, `pop`), the takeover and the stats page. |
| `look.js` | What the bar shows for a view: the moment (`cast`), mood, minutes left, and the popover's headline. `surfaces.js` builds on it. (`pose` is the old picture's name, kept until `assets/` goes.) |
| `cast.js` | Who Noodle plays: one table from each app moment (`bar.cast`, `card.cast`, `alert.cast`, `takeover.cast`, the stats `cast`) to the rig's pose, face, tray icon and framing (whole body from 140 px, head and chest below). `STAGES` and `stage(name, look)` say where he stands on each surface (popover, nudge, nag, pressure, toast, stats): his height, framing and a slot wide enough for every moment shown there, so both apps lay him out the same. `drawFigure()` and `drawTray()` return the SVG; `normalizeLook()` reads the `look` setting. |
| `cast-boxes.js` | How far each pose reaches, so whole figures are trimmed at the sides. Generated: `gjs -m tools/make_cast_boxes.js`. |
| `noodle/` | The character rig (a copy of `design/f-character-25d/noodle/`, where it is edited; `tools/sync_rig.sh` copies it over). Plain ES modules, no DOM: both apps import it. |
| `settings.js` | Every setting once: key, type, default, range, which engine setting it feeds, which platforms have it, its row and its words. The GNOME gschema is generated from it (`gjs -m tools/make_gschema.js`); both settings UIs draw `rowsFor(platform)`; `engineConfig()` turns stored values into the engine's config. |
| `surfaces.js` | The presentation model. `new Surfaces(caps)` takes what a platform can do (`home`: where Noodle lives, `bar`, `pill` or `menubar`; `grey`: `always`, `setting` or `never`) and `picture(app)` returns everything on screen: bar, popover rows and footer, card (nudge or toast), alert, glow, grey, takeover, and the sounds to play. Toasts, the nudge's 20 s, the eye countdown and the wiggle run on the App's clock. |
| `updates.js` | Is there a newer version, and may he say so now. Strict `X.Y.Z` versions, the manifest (`latest.json` of the latest GitHub release) read as untrusted text, one check a day, the calm-moment rule, "not now" and "skip this version". No I/O: the platform fetches (GNOME: `extension/lib/updates.js`; desktop: Tauri's updater in `src-tauri/src/updates.rs`), sets `surfaces.updates = new Updates(runningVersion)` and keeps `updates.doc()` as a third document, `updates`. The card (`kind: 'update'`), the popover row and `bar.dot` come from `surfaces.js`; `caps.update` is `install` or `notice`. |
| `motion.js` | Durations, easings, entrance offsets and the wiggle's steps. Easings are Clutter mode names; `CSS_EASE` maps them for the web. |
| `palette.js` | The named colours the three stylesheets share. `tests/palette.test.js` checks they agree. |
| `assets/` | The old Noodle's poses as SVG, and `manifest.json`. No app draws them any more; they go with `tools/make_assets.py` in step 6 of the integration plan. |
| `fonts/` | Fredoka and Nunito, both under the OFL. |

## What a platform has to supply

Three things, passed to `new App({...})`.

**storage** keeps two small JSON documents, named `log` and `state`.

```js
storage.read(name)        // the saved object, or null if there is none or it is broken
storage.write(name, data) // data is a plain object, save it however you like
```

**sense** is a function the core calls on every tick.

```js
sense() // => {quietReasons: ['mic'], idleMs: 4200}
```

`idleMs` is how long since the last key press or mouse move. `quietReasons` lists why now is a bad time for a break, using these names: `mic`, `camera`, `share`, `video`, `dnd`. Report the ones your platform can detect and leave the rest out. An empty list is fine, Noodle then never holds a break on his own.

**clock** returns the time in milliseconds. It defaults to `Date.now()`. Pass your own to test with a clock you control.

## Running it

```js
import {App} from './core/app.js';

const app = new App({storage, sense, config: {moveEveryMin: 50}, waterGoal: 8});
app.connect((name, data) => { /* draw, see the events below */ });
app.start();                          // after connect, so you hear a restored break
setInterval(() => app.tick(), 1000);
// on quit, and before the screen locks if your app stops then:
app.stop();
```

`config` takes the names in `DEFAULTS` at the top of `engine.js`; `engineConfig(get)` in `settings.js` builds it from stored settings. Call `app.setConfig(config)` when the user changes a setting. Where settings are stored is the platform's job; which ones exist, their defaults and their words are `settings.js`.

## Events

`connect(fn)` calls `fn(name, data)` for each of these.

| Event | Data | What to do |
| --- | --- | --- |
| `update` | none | Redraw from `app.view()` and `app.day()`. Fires after every tick and every action. |
| `level` | `{level, from}` | The escalation level changed. Values are in `Level` in `engine.js`. |
| `eye` | `{seconds}` | Show the 20-second eye break. |
| `posture` | none | A small posture reminder. GNOME wiggles the top bar icon. |
| `break-start` | `{forced, early, owed, lateMin}` | Open the full-screen break. |
| `fold` | none | A call started during a forced break. Close the break screen, the break is owed for later. |
| `break-end` | `{result}` | `taken`, `skipped` or `cancelled`. Close the break screen. |
| `welcome-back` | none | The user came back from an absence long enough to count as a break. Also fires from `start()` when the saved state shows a lock or shutdown of 5 minutes or more. |
| `log` | the log entry | Already saved by the core. You can ignore it. |

## Actions

`startBreak()`, `snooze()`, `skip()`, `hold(minutes)`, `releaseHold()`, `leaveBreak()`, `water(delta = 1)`, `pause(minutes = null)`, `resume()`. Each one fires `update` when it is done. `view().canSnooze`, `view().canHold` and `view().canPause` say whether the buttons should be live.

`pause()` with no argument is "done for today": nothing counts or fires until 4 in the morning (`endOfDay()` in `app.js`), then a fresh cycle starts. The sitting so far is logged and nothing is owed. `resume()` ends it early, and starting a break ends it too. A pause survives a lock or restart. While paused, `view().paused` is true and `view().pausedUntil` says until when; `look.js` shows the held pose with the text `off`.

## What to draw

`app.view()` is the timer right now: `mode`, `level`, `leftMs`, `overdueMs`, `held`, `quietReasons`, `snoozesLeft`, `progress`, `paused`, `pausedUntil`, `canPause` and the rest. The full list is `view()` at the bottom of `engine.js`.

`app.day()` is today's numbers: `taken`, `skipped`, `water`, `waterGoal`, `streak` and more from `summarize()` in `stats.js`.

`app.status()` is both as one plain object, for a command line or an IPC call.

## The platform contract

A platform draws; the core decides. In practice:

- **Settings**: store the keys `settingsFor(platform)` lists, draw `rowsFor(platform)`, pass `engineConfig(...)` to the App and the values to `surfaces.settings`.
- **What is on screen**: forward every App event except `update` to `surfaces.event(name, data, app)`. On `update`, call `surfaces.picture(app, {screens})` and draw it. Buttons call `surfaces.act(app, name, arg)`; key presses on the takeover call `surfaces.key(app)`. Draw ids: a new `card.id`, `alert.id` or `takeover.id` means a new one, so animate it in.
- **Words** come only from the picture or from `copy.js`. A platform string that differs by OS is a capability in `caps`, not an OS check.
- **Motion** comes from `motion.js`, colours from `palette.js`, Noodle himself from `cast.js` (the moment in the picture, drawn by the rig with the stored `look`).

## Adding a platform

1. Make a folder next to `extension/` and get `core/` into it. The GNOME extension uses a symlink, `extension/core`, and `install.sh` copies the real folder.
2. Write the storage and the sense function. `extension/lib/storage.js` and `extension/lib/sensors.js` are the GNOME versions, about 140 lines together.
3. Add the platform's name to `PLATFORMS` in `settings.js`, mark the keys it has (`on`) and any words of its own (`sub`).
4. Pick its `caps` for `Surfaces` and draw the picture: an icon in a bar or tray, the cards, the full-screen break. `extension/lib/` and `desktop/ui/js/` are two working versions to read.
5. Do not change how the timer behaves from inside a platform. If Noodle should act differently, change the core and its tests so every platform gets it.

A platform written in a language that cannot run JavaScript would have to port the engine. The tests in `tests/engine.test.js` describe the behaviour a port has to match.

## Tests

The core tests need only gjs, no desktop.

```sh
gjs -m tests/engine.test.js
gjs -m tests/stats.test.js
gjs -m tests/app.test.js
gjs -m tests/look.test.js
gjs -m tests/settings.test.js    # also: the gschema is not stale
gjs -m tests/surfaces.test.js    # what every surface shows, scenario by scenario
gjs -m tests/updates.test.js     # versions, the manifest, when to check, when the update card may show
gjs -m tests/palette.test.js     # the three stylesheets agree
gjs -m tests/poses.test.js       # assets/manifest.json matches the SVGs
gjs -m tests/placement.test.js   # where the desktop app's windows go
gjs -m tests/cast.test.js        # every moment has a figure; the look; the rig copy matches the design folder
```
