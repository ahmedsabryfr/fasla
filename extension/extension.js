// Noodle: a break reminder that lives in the top bar.
// This file only wires things together. The rhythm is in core/engine.js.
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Shell from 'gi://Shell';

import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {App} from './core/app.js';
import {engineConfig, settingsFor} from './core/settings.js';
import {Surfaces, TIMES} from './core/surfaces.js';
import {Cards} from './lib/cards.js';
import {Indicator} from './lib/indicator.js';
import {Pictures} from './lib/pictures.js';
import {Sensors} from './lib/sensors.js';
import {FileStorage} from './lib/storage.js';
import {Takeover} from './lib/takeover.js';

const DBUS_PATH = '/org/gnome/Shell/Extensions/Noodle';
const DBUS_XML = `<node>
  <interface name="org.gnome.Shell.Extensions.Noodle">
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

        this._sensors = new Sensors(this._settings);
        this._app = new App({
            storage: new FileStorage(),
            sense: () => ({quietReasons: this._sensors.reasons(), idleMs: this._idleOverride ?? this._sensors.idleMs}),
            clock: () => Date.now() + this._warp,
            config: this._cfg(),
            waterGoal: this._settings.get_int('water-goal'),
        });
        // What every surface shows is decided in core/surfaces.js. GNOME greys the windows itself.
        this._model = new Surfaces({home: 'bar', grey: 'always'});
        this._model.settings = this._values();
        this._settingsId = this._settings.connect('changed', () => {
            this._app.setConfig(this._cfg());
            this._app.waterGoal = this._settings.get_int('water-goal');
            this._model.settings = this._values();
            // a new look: every Noodle on screen is redrawn by Pictures
            this._pictures.setLook(this._settings.get_string('look'));
        });

        const app = this._app;
        // The buttons on every surface. The model runs the action and answers it with a one-liner.
        const act = name => arg => {
            this._model.act(app, name, arg);
            this._render();
        };
        const actions = {
            startBreak: act('startBreak'),
            snooze: act('snooze'),
            skip: act('skip'),
            hold: act('hold'),
            releaseHold: act('releaseHold'),
            pause: act('pause'),
            resume: act('resume'),
            leaveBreak: act('leaveBreak'),
            water: act('water'),
            key: () => {
                this._model.key(app);
                this._render();
            },
            sound: name => this._sound(name),
            openStats: () => this._openPrefs('stats'),
            openSettings: () => this._openPrefs('settings'),
        };
        this._actions = actions;
        this._cards = new Cards(this._pictures, actions);
        this._indicator = new Indicator(this._pictures, actions);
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
            return GLib.SOURCE_CONTINUE;
        });

        // The pictures the menu and the cards are most likely to need, drawn while the shell is idle.
        this._pictures.warm([
            ['fresh', 104], ['lean', 104], ['slump', 104], ['headsUp', 104], ['due', 104],
            ['due', 160], ['late', 150], ['eye', 86], ['done', 86],
        ]);

        // First run: he says hello once, pointing at himself.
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
        this._settings.disconnect(this._settingsId);
        this._takeover?.destroy();
        this._takeover = null;
        this._fadingTakeover?.destroy();
        this._fadingTakeover = null;
        this._cards.destroy();
        this._cards = null;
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
        return engineConfig(key => {
            const v = this._settings.get_value(key);
            return v.get_type_string() === 'b' ? v.get_boolean() : v.get_int32();
        });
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
        const p = this._model.picture(this._app, {screens: Main.layoutManager.monitors.length});
        for (const name of p.sounds)
            this._sound(name);
        this._indicator.update(p);
        this._cards.draw(p, this._indicator);
        if (p.takeover && this._takeover?.id !== p.takeover.id) {
            this._takeover?.destroy();
            this._takeover = new Takeover(this._pictures, this._actions, p.takeover);
        } else if (!p.takeover) {
            this._closeTakeover();
        }
        this._takeover?.update(p.takeover);
    }

    _onApp(name, data) {
        if (name === 'update')
            this._render();
        else
            this._model.event(name, data, this._app);
    }

    // Fades the break screen out. Kept until it is gone so disable() can still destroy it.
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
            global.display.get_sound_player().play_from_theme(name, 'Noodle', null);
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

    // ---- D-Bus: `gdbus call --session -d org.gnome.Shell -o /org/gnome/Shell/Extensions/Noodle -m org.gnome.Shell.Extensions.Noodle.Status`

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
            // what the model says and what the cards show, as JSON in a file, for tests/acceptance.sh
            const p = this._model.picture(this._app, {screens: Main.layoutManager.monitors.length});
            this._render();
            const json = JSON.stringify({card: p.card, alert: p.alert, bar: p.bar, texts: this._cards.texts(), bartext: this._indicator._text.text});
            GLib.file_set_contents(args.join(' '), json);
            break;
        }
        case 'untoast':
            this._model.clearToast();
            this._render();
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
                    console.error(`Noodle: screenshot failed: ${e.message}`);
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
