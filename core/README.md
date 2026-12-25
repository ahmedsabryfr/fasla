# Fasla core

Everything about Fasla that is the same on every desktop lives here. The GNOME extension in `extension/` is the first app built on it. A macOS, Windows or KDE app is a second folder next to it that imports this one.

The core is plain JavaScript modules with no dependencies and no imports from any platform. It runs unchanged in gjs, Node, a browser, a webview, and JavaScriptCore. It never reads a clock, a file or a sensor itself. The platform hands those in.

## What is in here

| File | What it does |
| --- | --- |
| `app.js` | The object a platform talks to. Wraps the three files below. |
| `engine.js` | The break rhythm as a state machine: work, heads-up, due, late, last call, break screen, break. Also the eye breaks, the posture wiggle and the glass of water, and how far the ladder goes at each `strictness` (Gentle stops at the second card, Strict has no snooze and no early exit). |
| `store.js` | The log of each day and the saved timer state. |
| `stats.js` | Turns a day's log into numbers: breaks taken, longest sit, streak, and `hills()`, the day as the Today page draws it. |
| `copy.js` | Every line Noodle says: the panels (`due`, `owed`, `late`, `final`, `warning`, `taken`, `away`, `eye`, `hello`, `watch`), their buttons, the bar and menu (`bar`, `head`, `menu`), the Today page, the break screen (`stage`, `stretches`, `walk`, `tease`), the history window (`stats`), "Make him yours" (`look`) and the updates. A title that is a list has its last part in colour. |
| `look.js` | What the chip shows for a view (`barState`: the moment, the tone, the line that fills, the few letters) and the big letters at the top of the menu (`headline`). The minutes show only in the last ten (`NUMBER_MIN`), or always with the `bar-number` setting. |
| `cast.js` | Who Noodle plays: one table from each app moment (every `cast` in the picture) to the rig's pose, face, tray icon and, for the desktop, the act that moves him. `drawActor()` and `actorBox()` draw him where he moves (panel, menu, break screen): every moment has the same frame, so he can turn from one into the next. `drawFigure()` with `STAGES` and `stage(name, look)` is for windows that stand still (settings, history), `drawTray()` for the bar. `LOOK_ROWS` and `choose()` are the "Make him yours" page; `normalizeLook()` reads the `look` setting. |
| `who.js` | Which of the two is here, and the words that follow: copy is written with `{name}`, `{he}`, `{his}` and so on, and `words(value, who)` fills them in. |
| `cast-boxes.js` | How far each pose reaches, for him, for her and in prayer clothes, so whole figures are trimmed at the sides. Generated: `gjs -m tools/make_cast_boxes.js`. |
| `noodle/` | The character rig (a copy of `design/f-character-25d/noodle/`, where it is edited; `tools/sync_rig.sh` copies it over). Plain ES modules, no DOM: both apps import it. `characters.js` holds Noodle and his sister Noona with their prayer clothes; the `who` of the stored look says which one is here. `poses/prayer.js` has the four standing poses of the prayer surfaces. |
| `acting/` | His moving acts (panic, tapping his watch, the stretches), copied from `design/` by the same script. The desktop app plays them. GNOME draws still pictures and does not load this. |
| `panels.js` | The one panel at every size it takes: how big it is for each kind, where the words start, how tall he is, the light, and whether it hangs from his home or stands in the middle. Also the menu's rows and the break screen's layout. |
| `moves.js` | How the panel and he move, as pure functions of time: Peek, Pour, Hold, Grow, Turn, Open, Tuck. Both apps call these on every frame of a move and set what comes back. |
| `icons.js` | The few line drawings (eye, glass, moon and so on) as SVG. |
| `settings.js` | Every setting once: key, type, default, range, which engine setting it feeds, which platforms have it, its row and its words. The GNOME gschema is generated from it (`gjs -m tools/make_gschema.js`); both settings windows draw `rowsFor(platform)`, the `main` groups on the first page and `PAGES` one level down. `STRICTNESS` is the one choice of how far he goes. `engineConfig()` turns stored values into the engine's config. |
| `surfaces.js` | The presentation model. `new Surfaces(caps)` takes what a platform can do (`home`: where Noodle lives, `bar`, `pill` or `menubar`; `grey`: `setting` or `never`; `update`: `install` or `notice`) and `picture(app)` returns everything on screen, see "The picture" below. How long a panel stays, the eye countdown, the teasing and the wiggle run on the App's clock. |
| `updates.js` | Is there a newer version, and may he say so now. Strict `X.Y.Z` versions, the manifest (`latest.json` of the latest GitHub release) read as untrusted text, one check a day, the calm-moment rule, "not now" and "skip this version". No I/O: the platform fetches (GNOME: `extension/lib/updates.js`; desktop: Tauri's updater in `src-tauri/src/updates.rs`), sets `surfaces.updates = new Updates(runningVersion)` and keeps `updates.doc()` as a third document, `updates`. The panel (`kind: 'update'`), the row in the menu and `bar.dot` come from `surfaces.js`; `caps.update` is `install` or `notice`. |
| `motion.js` | Durations and easings: `MOVES` for the panel's moves in a lively and a calm gear, `MOTION` for the rest (breathing, blinking, the dim room, the wiggle). Easings in `MOTION` are Clutter mode names; `CSS_EASE` maps them for the web. |
| `prayer.js` | Prayer times for a place and a day, worked out offline with the vendored adhan-js: the methods and which country uses which, the high-latitude rules, a mosque's minutes, and every prayer's beginning and end around now. All days and clocks are the city's own. |
| `places.js` | The city list: `suggest(timeZone)` for the first run, `search(text)` in English or Arabic, and `placeOf()`, which reads the `prayer-place` setting. |
| `prayers.js` | When to say something about a prayer, how far to go and when to stop: the heads-up, the card that stays, every screen after 10 minutes and the whole screen after 20, the shared screen, "In 10 minutes", the last call, going and coming back, the pause. It also tells the engine when a break has to wait. Its numbers are `PRAYER_TIMES`. |
| `wave.js` | The small wave in the chip while the screen is shared, then the prayer's name. |
| `data/cities.json` | 14,653 cities from [GeoNames](https://www.geonames.org/) (CC BY 4.0), written by `tools/make_cities.py`. Read only when someone chooses a city. |
| `vendor/` | [adhan-js](https://github.com/batoulapps/adhan-js) 4.4.6 (MIT, `LICENSE-adhan`), unchanged. |
| `palette.js` | The named colours the three stylesheets share, and `CHIP`, the chip's colours for each tone. `tests/palette.test.js` checks they agree. |
| `assets/` | The old Noodle's poses as SVG, and `manifest.json`. No app draws them any more; they go with `tools/make_assets.py` in step 6 of the integration plan. |
| `fonts/` | Fredoka, Nunito and, for Arabic, Baloo Bhaijaan 2. All under the OFL. |

## What a platform has to supply

Three things, passed to `new App({...})`.

**storage** keeps small JSON documents, named `log`, `state` and `prayer` (the last two days' answers, so a restart does not ask twice; nothing older is kept).

```js
storage.read(name)        // the saved object, or null if there is none or it is broken
storage.write(name, data) // data is a plain object, save it however you like
```

**sense** is a function the core calls on every tick.

```js
sense() // => {quietReasons: ['mic'], idleMs: 4200, reasons: ['mic', 'dnd'], tz: 'Africa/Cairo'}
```

`idleMs` is how long since the last key press or mouse move. `quietReasons` lists why now is a bad time for a break, using these names: `mic`, `camera`, `share`, `video`, `dnd`. Report the ones your platform can detect and leave the rest out. An empty list is fine, Noodle then never holds a break on his own.

`reasons` is the same list before the user's "pause on" settings are applied. Prayer cards need it: they come during calls and Do Not Disturb, and wait only while the screen is shared. `tz` is the computer's time zone now, read afresh each time, so a trip is noticed.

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
| `eye` | `{seconds}` | Show the eye break. |
| `posture` | none | A small posture reminder. He wiggles in the bar. |
| `water` | none | He asks for a glass. `view().waterAsk` stays true for five minutes; the chip says so and nothing else happens. |
| `break-start` | `{forced, early, owed, lateMin}` | Open the full-screen break. |
| `fold` | none | A call started during a forced break. Close the break screen, the break is owed for later. |
| `break-end` | `{result}` | `taken`, `skipped` or `cancelled`. Close the break screen. |
| `welcome-back` | none | The user came back from an absence long enough to count as a break. Also fires from `start()` when the saved state shows a lock or shutdown of 5 minutes or more. |
| `log` | the log entry | Already saved by the core. You can ignore it. |

## Actions

`startBreak()`, `snooze()`, `skip()`, `hold(minutes)`, `releaseHold()`, `leaveBreak()`, `water(delta = 1)`, `pause(minutes = null)`, `resume()`. Each one fires `update` when it is done. `view().canSnooze`, `view().canHold` and `view().canPause` say whether the buttons should be live.

`pause()` with no argument is "done for today": nothing counts or fires until 4 in the morning (`endOfDay()` in `app.js`), then a fresh cycle starts. The sitting so far is logged and nothing is owed. `resume()` ends it early, and starting a break ends it too. A pause survives a lock or restart. While paused, `view().paused` is true and `view().pausedUntil` says until when; he sleeps in the bar.

## What to draw

`app.view()` is the timer right now: `mode`, `level`, `leftMs`, `overdueMs`, `held`, `quietReasons`, `snoozesLeft`, `progress`, `paused`, `pausedUntil`, `canPause` and the rest. The full list is `view()` at the bottom of `engine.js`.

`app.day()` is today's numbers: `taken`, `skipped`, `water`, `waterGoal`, `streak` and more from `summarize()` in `stats.js`.

`app.status()` is both as one plain object, for a command line or an IPC call.

## The platform contract

A platform draws; the core decides. In practice:

- **Settings**: store the keys `settingsFor(platform)` lists, draw `rowsFor(platform)`, pass `engineConfig(...)` to the App and the values to `surfaces.settings`.
- **What is on screen**: forward every App event except `update` to `surfaces.event(name, data, app)`. On `update`, call `surfaces.picture(app)` and draw it. Buttons call `surfaces.act(app, name, arg)`; key presses on the break screen call `surfaces.key(app)`. If the platform can store settings, set `surfaces.save = changes => ...`, which the first hello uses.
- **Prayer times**: call `app.setPrayers(settings)` at the start and whenever a setting changes, set `surfaces.loadCities` to a function that fills `surfaces.cities` from `data/cities.json`, and open the settings on the prayer page when an action is `openPrayer` (on the city search while there is no city).
- **Words** come only from the picture or from `copy.js`. A platform string that differs by OS is a capability in `caps`, not an OS check.
- **Shape and motion** come from `panels.js` and `moves.js`: a platform sets sizes and places, it does not invent them. With animations off (`reduced`) nothing moves, it only fades. Colours come from `palette.js`, Noodle himself from `cast.js` (the moment in the picture, drawn by the rig with the stored `look`).

## The picture

There is one stage: Noodle lives in the bar, and everything he shows comes out of the bar and goes back into it.

| Field | What it is |
| --- | --- |
| `bar` | The chip: `cast`, `tone`, `line` (how full the hour is, 0 to 1, or null), `text`, `dot`, `click` (`water` when a click counts a glass instead of opening the menu), `wiggle`, `wave` (a new number starts the small wave), `spoken` for screen readers, `tooltip`. |
| `menu` | What a click opens: `big` and `line`, the `rows` ahead with the nearest first, one `go` button, up to two `quick` ones, the `foot`. `page` is `main`, `today` (the hills and the week) or `prayer` (today's times, the city and the pause). |
| `panel` | The one panel, or null. `kind` picks its shape in `panels.js`. The same `id` is the same panel; a new `id` with the same `stage` is that panel growing or turning to other words; a new `stage` pours out afresh. `every`: on every screen. `middle`: it stands in the middle. `fuse`: the line that drains. |
| `hang` | He himself, looking out of the bar before a break, or hanging there (`stay`) after an ignored card. |
| `dim` | The room is dim and warm at its edges (the last call). |
| `grey` | Take the colour out of the windows. Only if the user asked for it. |
| `take` | The break screen: `clock`, the `step` he is doing, the `dock` of buttons, `esc`, `tease`. With `prayer` it is the last step of a prayer card: `light` is `lilac`, there is no ring, and the buttons are there from the start. |
| `sounds` | Play these now, by freedesktop name. |

## Adding a platform

1. Make a folder next to `extension/` and get `core/` into it. The GNOME extension uses a symlink, `extension/core`, and `install.sh` copies the real folder.
2. Write the storage and the sense function. `extension/lib/storage.js` and `extension/lib/sensors.js` are the GNOME versions, about 140 lines together.
3. Add the platform's name to `PLATFORMS` in `settings.js`, mark the keys it has (`on`) and any words of its own (`sub`).
4. Pick its `caps` for `Surfaces` and draw the picture: an icon in a bar or tray, the panel, the menu, the full-screen break. `extension/lib/` and `desktop/ui/js/` are two working versions to read.
5. Do not change how the timer behaves from inside a platform. If Fasla should act differently, change the core and its tests so every platform gets it.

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
gjs -m tests/moves.test.js       # the panel's moves start and end where they should
gjs -m tests/updates.test.js     # versions, the manifest, when to check, when the update panel may show
gjs -m tests/palette.test.js     # the three stylesheets agree
gjs -m tests/poses.test.js       # assets/manifest.json matches the SVGs
gjs -m tests/placement.test.js   # where the desktop app's windows go
gjs -m tests/cast.test.js        # every moment has a figure; the look; the rig copy matches the design folder
gjs -m tests/prayer.test.js      # prayer times against published timetables, and the city list
gjs -m tests/prayers.test.js     # the prayer reminders through a day: the ladder, calls, sleep, trips, clock changes
gjs -m tests/characters.test.js  # Noodle and Noona, their clothes, nothing they did not choose
```
