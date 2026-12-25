// Fasla: a break reminder that lives in the top bar, with Noodle in it.
// This file only wires things together. The rhythm is in core/engine.js.
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Shell from 'gi://Shell';

import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {App} from './core/app.js';
import {Places} from './core/places.js';
import {engineConfig, settingsFor} from './core/settings.js';
import {Surfaces, TIMES} from './core/surfaces.js';
import {RELEASES_URL, Updates, offerFromText, releaseUrl} from './core/updates.js';
import {Indicator} from './lib/indicator.js';
import {Panels} from './lib/panel.js';
import {Pictures} from './lib/pictures.js';
import {Sensors} from './lib/sensors.js';
import {FileStorage} from './lib/storage.js';
import {Takeover} from './lib/takeover.js';
import {scale} from './lib/ui.js';
import {UpdateCheck} from './lib/updates.js';

const DBUS_PATH = '/org/gnome/Shell/Extensions/Fasla';
const DBUS_XML = `<node>
  <interface name="org.gnome.Shell.Extensions.Fasla">
    <method name="Status"><arg type="s" direction="out"/></method>
    <method name="BreakNow"/>
    <method name="Snooze"/>
    <method name="Skip"/>
    <method name="Water"/>
    <method name="Hold"><arg type="i" direction="in" name="minutes"/></method>
    <method name="Debug"><arg type="s" direction="in" name="command"/><arg type="s" direction="out"/></method>
  </interface>
</node>`;

export default class NoodleExtension extends Extension {
    enable() {
        this._settings = this.getSettings();
        // Noodle's pictures, drawn by the rig in core/noodle/ for the look the user picked
        this._pictures = new Pictures(this._settings.get_string('look'));
        this._warp = 0;
        this._idleOverride = null;
        this._zoneOverride = null;

        this._sensors = new Sensors(this._settings);
        this._storage = new FileStorage();
        this._app = new App({
            storage: this._storage,
            sense: () => {
                const reasons = this._sensors.all();
                return {quietReasons: this._sensors.reasons(reasons), reasons, idleMs: this._idleOverride ?? this._sensors.idleMs, tz: this._zone()};
            },
            clock: () => Date.now() + this._warp,
            config: this._cfg(),
            waterGoal: this._settings.get_int('water-goal'),
        });
        // What every surface shows is decided in core/surfaces.js.
        // A newer version: he only says so and shows where to get it (update: 'notice').
        this._model = new Surfaces({home: 'bar', grey: 'setting', update: 'notice'});
        this._model.settings = this._values();
        // the first run's switches
        this._model.save = values => {
            for (const [key, value] of Object.entries(values)) {
                const type = this._settings.settings_schema.get_key(key).get_value_type().dup_string();
                this._settings.set_value(key, new GLib.Variant(type, value));
            }
        };
        // The cities this computer's clock could mean, for the first run. The list is read the first time it is needed.
        this._model.loadCities = () => {
            this._model.cities = this._places()?.suggest(this._zone(), 8) ?? [];
        };
        this._app.setPrayers(this._model.settings);
        // What is known about newer versions (core/updates.js), kept in updates.json next to the log.
        // The version that runs is metadata.json's version-name; without one, nothing is ever checked.
        this._updates = new Updates(this.metadata['version-name']);
        const savedUpdates = this._storage.read('updates');
        this._updates.load(savedUpdates, this._now());
        this._savedUpdates = JSON.stringify(savedUpdates);
        this._model.updates = this._updates;
        this._updateCheck = new UpdateCheck();
        this._settingsId = this._settings.connect('changed', () => {
            this._app.setConfig(this._cfg());
            this._app.waterGoal = this._settings.get_int('water-goal');
            this._model.settings = this._values();
            this._app.setPrayers(this._model.settings);
            // a new look: every Noodle on screen is redrawn by Pictures
            this._pictures.setLook(this._settings.get_string('look'));
        });

        const app = this._app;
        // The buttons on every surface, by the names the picture gives them.
        const act = name => arg => {
            this._model.act(app, name, arg);
            this._render();
        };
        const actions = this._actions = {
            menuOpened: () => {
                this._model.menuOpened();
                this._render();
            },
            key: () => {
                this._model.key(app);
                this._render();
            },
            openStats: () => this._openPrefs('stats'),
            openSettings: () => this._openPrefs('settings'),
            openLook: () => this._openPrefs('look'),
            openPrayer: () => {
                this._model.act(app, 'openPrayer');
                this._render();
                this._openPrefs('prayer');
            },
            // the update panel. Its button opens the release page, nothing more.
            updateNow: () => {
                const version = this._updates.waiting()?.version;
                if (this._model.act(app, 'updateNow') && version)
                    this._openRelease(version);
                this._render();
            },
        };
        for (const name of ['startBreak', 'snooze', 'skip', 'hold', 'releaseHold', 'meeting', 'water', 'pause', 'resume', 'page', 'leaveBreak', 'nextStretch',
            'firstNext', 'firstWho', 'firstToggle', 'firstDone', 'firstCity', 'firstNoPrayer', 'firstEnd',
            'prayGo', 'prayLater', 'prayDismiss', 'prayPause', 'prayResume', 'prayKeep', 'updateShow', 'updateLater', 'updateSkip'])
            actions[name] = act(name);
        this._indicator = new Indicator(this._pictures, actions);
        this._panels = new Panels(this._pictures, actions, {nx: () => this._indicator?.middle ?? null, gone: () => this._indicator?.bounce()});
        // The shell can tear the panel down before disable() runs (at shutdown). A tick after
        // that must not touch the dead indicator, so forget it the moment it goes.
        this._indicator.connect('destroy', () => {
            this._indicator = null;
        });
        Main.panel.addToStatusArea(this.uuid, this._indicator, 0, 'right');

        app.connect((name, data) => this._onApp(name, data));

        this._dbus = Gio.DBusExportedObject.wrapJSObject(DBUS_XML, this);
        this._dbus.export(Gio.DBus.session, DBUS_PATH);

        // Locked in the middle of a break and back within minutes: start() reopens the break.
        app.start();
        this._tickId = GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, 1, () => {
            this._app.tick();
            this._lookForUpdate();
            return GLib.SOURCE_CONTINUE;
        });

        // The pictures he is most likely to need, drawn while the shell is idle.
        this._pictures.warm([
            ['hang', 160, {air: true}], ['due', 160, {air: true}], ['due', 160, {air: false}], ['wait', 160, {air: true}],
            ['eye', 128, {air: false}], ['fresh', 142, {air: false}],
        ]);

        // First run: he says hello once, then asks what he should watch.
        this._introId = 0;
        if (!this._settings.get_boolean('intro-shown')) {
            this._introId = GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, TIMES.introDelaySec, () => {
                this._introId = 0;
                this._intro();
                return GLib.SOURCE_REMOVE;
            });
        }
    }

    _intro() {
        if (!this._model.intro(this._app))
            return;
        this._settings.set_boolean('intro-shown', true);
        this._render();
    }

    disable() {
        // Runs when the screen locks too. The saved state lets the timer carry on after unlock,
        // and a lock of 5 minutes or more is counted as a break.
        this._app.stop();
        GLib.source_remove(this._tickId);
        this._tickId = 0;
        if (this._introId)
            GLib.source_remove(this._introId);
        this._introId = 0;
        this._dbus.unexport();
        this._dbus = null;
        // a check on its way is cancelled, and its answer never arrives
        this._updateCheck.destroy();
        this._updateCheck = null;
        this._updates = null;
        this._storage = null;
        this._settings.disconnect(this._settingsId);
        this._takeover?.destroy();
        this._takeover = null;
        this._fadingTakeover?.destroy();
        this._fadingTakeover = null;
        this._panels.destroy();
        this._panels = null;
        this._indicator?.destroy();
        this._indicator = null;
        this._sensors.destroy();
        this._sensors = null;
        this._pictures.destroy();
        this._pictures = null;
        this._app = null;
        this._model = null;
        this._settings = null;
    }

    // ---- plumbing

    // The engine's config, through the settings-to-engine map in core/settings.js.
    _cfg() {
        return engineConfig(key => this._settings.get_value(key).recursiveUnpack());
    }

    // The computer's time zone, asked again every time: people travel.
    _zone() {
        return this._zoneOverride ?? GLib.TimeZone.new_local().get_identifier();
    }

    _places() {
        try {
            const [, bytes] = GLib.file_get_contents(`${this.path}/core/data/cities.json`);
            return new Places(JSON.parse(new TextDecoder().decode(bytes)));
        } catch (e) {
            console.error(`Fasla: could not read the cities: ${e.message}`);
            return null;
        }
    }

    // The App's clock, test warp included.
    _now() {
        return Date.now() + this._warp;
    }

    // ---- updates: a notice only. Once a day one small file is read from GitHub; nothing is downloaded or run.

    _lookForUpdate() {
        if (!this._updates.checkDue(this._now(), this._settings.get_boolean('update-check')))
            return;
        // no network: not a failed check, just not now
        if (this._updateCheck.busy || !this._updateCheck.online)
            return;
        this._updateCheck.fetch(text => {
            // any failure is silent: he is a break reminder, not a network monitor
            if (text === null)
                this._updates.checkFailed(this._now());
            else
                this._updates.checked(this._now(), offerFromText(text, this._updates.running));
            this._render();
        });
    }

    // The release page of that version on GitHub, in the browser. The link is built from the checked
    // version number, never taken from the manifest.
    _openRelease(version) {
        const url = releaseUrl(version);
        if (!url?.startsWith(RELEASES_URL))
            return;
        try {
            Gio.AppInfo.launch_default_for_uri(url, global.create_app_launch_context(0, -1));
        } catch (e) {
            console.error(`Fasla: could not open the release page: ${e.message}`);
        }
    }

    // Every setting as a plain object, for the model.
    _values() {
        const out = {};
        for (const {key} of settingsFor('gnome'))
            out[key] = this._settings.get_value(key).recursiveUnpack();
        return out;
    }

    // Draws the picture core/surfaces.js makes for now, on every surface.
    _render() {
        if (!this._indicator)
            return;
        const p = this._model.picture(this._app);
        for (const name of p.sounds)
            this._sound(name);
        // what the update check remembers, saved when it changes (a check, Not now, Skip)
        const doc = JSON.stringify(this._updates.doc());
        if (doc !== this._savedUpdates) {
            this._savedUpdates = doc;
            this._storage.write('updates', this._updates.doc());
        }
        this._indicator.update(p);
        if (p.take && this._takeover?.id !== p.take.id) {
            // the break screen opens out of whatever was up
            this._indicator.menu.close();
            const from = this._panels.handOver();
            this._takeover?.destroy();
            this._takeover = new Takeover(this._pictures, this._actions, p.take, {from, home: () => this._home(), shut: () => this._indicator?.bounce()});
        } else if (!p.take) {
            this._closeTakeover();
        }
        this._panels.draw(p);
        this._takeover?.update(p.take);
    }

    // His chip, for the break screen to come out of and go back into: logical px from the primary monitor's corner.
    _home() {
        const m = Main.layoutManager.primaryMonitor, bar = Main.layoutManager.panelBox, s = scale();
        return {edge: Math.max(0, bar.y + bar.height - m.y) / s, nx: ((this._indicator?.middle ?? m.x + m.width - 100 * s) - m.x) / s};
    }

    _onApp(name, data) {
        if (name === 'update')
            this._render();
        else
            this._model.event(name, data, this._app);
    }

    // The break screen goes back into the bar. Kept until it is gone so disable() can still destroy it.
    _closeTakeover() {
        if (!this._takeover)
            return;
        this._fadingTakeover?.destroy();
        this._fadingTakeover = this._takeover;
        this._takeover = null;
        this._fadingTakeover.close();
    }

    _sound(name) {
        if (this._settings.get_boolean('sounds'))
            global.display.get_sound_player().play_from_theme(name, 'Fasla', null);
    }

    _openPrefs(page) {
        this._settings.set_string('prefs-page', page);
        // Already open: raise it (prefs.js follows prefs-page). Asking the host again leaves a
        // D-Bus call hanging that rejects, uncaught, when the shell stops.
        const open = global.display.list_all_windows().find(w =>
            w.get_title() === this.metadata.name &&
            [w.get_gtk_application_id(), w.get_wm_class()].includes('org.gnome.Shell.Extensions'));
        if (open)
            Main.activateWindow(open);
        else
            this.openPreferences();
    }

    // ---- D-Bus: `gdbus call --session -d org.gnome.Shell -o /org/gnome/Shell/Extensions/Fasla -m org.gnome.Shell.Extensions.Fasla.Status`

    Status() {
        return JSON.stringify(this._app.status());
    }

    BreakNow() {
        this._actions.startBreak();
    }

    Snooze() {
        this._actions.snooze();
    }

    Skip() {
        this._actions.skip();
    }

    Water() {
        this._actions.water();
    }

    Hold(minutes) {
        this._actions.hold(minutes);
    }

    // Test hooks, off unless the `debug` setting is on.
    Debug(command) {
        if (!this._settings.get_boolean('debug'))
            return 'debug is off';
        const [cmd, ...args] = command.trim().split(/\s+/);
        switch (cmd) {
        case 'warp': {
            // Move the clock forward in steps, so every level in between gets its turn.
            let left = Number(args[0]) * 1000;
            const step = Number(args[1] ?? 20) * 1000;
            while (left > 0) {
                const d = Math.min(step, left);
                this._warp += d;
                left -= d;
                this._app.step();
            }
            this._app.refresh();
            break;
        }
        case 'at': // `at 2026-12-17T14:38:50`: the clock jumps there, as after a sleep or a change of the clock
            this._warp = new Date(args[0]).getTime() - Date.now();
            this._app.tick();
            break;
        case 'zone': // `zone Asia/Dubai`: as if the computer had moved there
            this._zoneOverride = args[0] === 'real' ? null : args[0];
            this._app.tick();
            break;
        case 'idle':
            this._idleOverride = args[0] === 'real' ? null : Number(args[0]);
            break;
        case 'quiet':
            this._sensors.forced = args[0] === 'real' ? null : args[0] === 'none' ? [] : args[0].split(',');
            break;
        case 'reset': {
            this._takeover?.destroy();
            this._takeover = null;
            this._model.reset();
            this._app.reset();
            break;
        }
        case 'overview':
            Main.overview[args[0] === 'show' ? 'show' : 'hide']();
            break;
        case 'menu':
            this._indicator.menu[args[0] === 'close' ? 'close' : 'open']();
            break;
        case 'eye':
            this._model.event('eye', {seconds: this._app.engine.cfg.eyeSec}, this._app);
            this._render();
            break;
        case 'drawn': {
            // what the model says and what is on the screen, as JSON in a file, for tests/acceptance.sh
            this._render();
            const p = this._model.picture(this._app);
            const json = JSON.stringify({bar: p.bar, menu: p.menu, panel: p.panel, hang: p.hang, dim: p.dim, take: p.take,
                texts: {panels: this._panels.texts(), take: this._takeover?.texts() ?? null, ...this._indicator.texts()}});
            GLib.file_set_contents(args.join(' '), json);
            break;
        }
        case 'clear': // a note on the screen goes
            this._model.clearNote();
            this._render();
            break;
        case 'act': // `act page today`: as if the button with that action was clicked
            this._actions[args[0]]?.(args[1]);
            break;
        case 'awake': // as if the mouse moved on the break screen
            this._takeover?._awake();
            break;
        case 'monitor': // the break screen's main part goes to that monitor
            this._takeover?.moveTo(Number(args[0]));
            break;
        case 'intro':
            this._intro();
            break;
        case 'pause':
            this._actions.pause();
            break;
        case 'resume':
            this._actions.resume();
            break;
        case 'hold':
            this._actions.hold(Number(args[0] ?? 30));
            break;
        case 'prefs':
            this._openPrefs(args[0] ?? 'settings');
            break;
        case 'update':
            // `update 0.9.0 some notes`: as if a check had found that version (a | starts a new note). `update check`: look now.
            if (args[0] === 'check') {
                this._updates.lastCheck = 0;
                this._updates.startedAt = 0;
                this._lookForUpdate();
            } else {
                this._updates.checked(this._now(), {version: args[0], notes: args.slice(1).join(' ').replaceAll('|', '\n')});
                this._render();
            }
            break;
        case 'posture':
            this._model.event('posture', {}, this._app);
            this._render();
            break;
        case 'leave':
            this._actions.leaveBreak();
            break;
        case 'keys':
            for (let i = 0; i < Number(args[0]); i++)
                this._takeover?._onKey({get_key_symbol: () => 97}, true);
            break;
        case 'shot': {
            const stream = Gio.File.new_for_path(args.join(' ')).replace(null, false, Gio.FileCreateFlags.NONE, null);
            new Shell.Screenshot().screenshot(false, stream, (o, res) => {
                try {
                    o.screenshot_finish(res);
                } catch (e) {
                    console.error(`Fasla: screenshot failed: ${e.message}`);
                }
                stream.close(null);
            });
            break;
        }
        default:
            return `unknown command: ${cmd}`;
        }
        return 'ok';
    }
}
