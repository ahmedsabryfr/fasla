// The settings window: what he watches and how far he goes on one short page, "Make him yours", and all history.
import Adw from 'gi://Adw';
import Gdk from 'gi://Gdk';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Gtk from 'gi://Gtk';
import Pango from 'gi://Pango';
import PangoCairo from 'gi://PangoCairo';
import Rsvg from 'gi://Rsvg?version=2.0';

import {ExtensionPreferences} from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';

import {STAGES, choose, chosen, drawFigure, lookRows, stage} from './core/cast.js';
import {look as L, prayer as P, stats as S, updates as U} from './core/copy.js';
import {svgIcon} from './core/icons.js';
import {PALETTE} from './core/palette.js';
import {Places, placeOf} from './core/places.js';
import {GROUPS, PAGES, STRICTNESS, rowsFor, settingsFor, strictnessOf} from './core/settings.js';
import {prayerToday, statsHead} from './core/surfaces.js';
import {dayKey, lastDays, streak, summarize} from './core/stats.js';
import {Store} from './core/store.js';
import {whoOf, words} from './core/who.js';
import {FileStorage} from './lib/storage.js';

const CSS = `
.noodle-stats { background: linear-gradient(160deg, #3a1a30, #1d0f1a); border-radius: 22px; padding: 26px; color: #fff2e0; font-family: Nunito, "Ubuntu Sans", sans-serif; }
.noodle-kicker { font-family: Fredoka, "Ubuntu Sans", sans-serif; font-weight: 500; font-variation-settings: "wght" 500; font-size: 12px; letter-spacing: 1.4px; color: #d4b3bf; }
.noodle-huge { font-family: Fredoka, "Ubuntu Sans", sans-serif; font-weight: 600; font-variation-settings: "wght" 600; font-size: 64px; color: #ffc95c; }
.noodle-when { font-weight: 700; font-size: 14px; color: #fff2e0; }
.noodle-quip { font-weight: 600; font-size: 15px; color: #d4b3bf; }
.noodle-tile { background: rgba(18, 6, 14, .42); border-radius: 18px; padding: 14px 16px; }
.noodle-tile-big { font-family: Fredoka, "Ubuntu Sans", sans-serif; font-weight: 600; font-variation-settings: "wght" 600; font-size: 24px; color: #ffc95c; }
.noodle-tile-cap { font-weight: 700; font-size: 12.5px; color: #d4b3bf; }
.noodle-section { font-family: Fredoka, "Ubuntu Sans", sans-serif; font-weight: 600; font-variation-settings: "wght" 600; font-size: 17px; color: #fff2e0; }
.noodle-legend { font-weight: 700; font-size: 12px; color: #d4b3bf; }
.noodle-empty { font-weight: 600; font-size: 14px; color: #d4b3bf; padding: 18px 0; }
.noodle-dot { min-width: 10px; min-height: 10px; border-radius: 99px; }
.noodle-dot.sit { min-width: 18px; min-height: 8px; background: rgba(255, 201, 92, .55); }
.noodle-dot.taken { background: #7ef0c4; }
.noodle-dot.snoozed { background: #f09a3d; }
.noodle-dot.skipped { background: #ff6f61; }
.noodle-card { background: linear-gradient(160deg, #3a1a30, #1d0f1a); border-radius: 18px; padding: 18px 22px; color: #fff2e0; font-family: Nunito, "Ubuntu Sans", sans-serif; }
.noodle-dressing { padding: 30px; }
.noodle-say { font-weight: 600; font-size: 15px; color: #d4b3bf; }
.noodle-chip { font-family: Fredoka, "Ubuntu Sans", sans-serif; font-weight: 600; font-variation-settings: "wght" 600; font-size: 15px; min-height: 22px; padding: 7px 16px; border-radius: 99px; color: #fff2e0; background: rgba(255, 242, 224, .1); }
.noodle-chip:hover { background: rgba(255, 242, 224, .18); }
.noodle-chip:checked { background: #ffc95c; color: #3b1609; }
.noodle-dot.eye { min-width: 7px; min-height: 7px; background: #8fd6ff; }
`;

const C = {
    pasta: [1, 0.788, 0.361], mint: [0.494, 0.941, 0.769], tomato: [1, 0.435, 0.38], sky: [0.56, 0.84, 1],
    amber: [0.94, 0.6, 0.24], dim: [0.61, 0.48, 0.54], track: [0.07, 0.025, 0.055], cream: [1, 0.95, 0.88],
    plum: [0.16, 0.08, 0.14],
};

// Live refresh: the log changes under us, and the open stretch grows while the window sits there.
const REFRESH_SEC = 60;

function clock(ts) {
    const d = new Date(ts);
    return `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`;
}

// Today's sitting stretches, the running one included, so the hero and the timeline agree.
function sitsOf(day, open) {
    const sits = day.events.filter(e => e.type === 'sit');
    if (open)
        sits.push({type: 'sit', start: open.start, end: open.now, open: true});
    return sits;
}

// Noodle in a window that does not move: a moment of core/cast.js on one of its STAGES, drawn by the rig and painted by
// librsvg at the window's own scale, centred in the stage's slot with his feet on its floor.
function figure(on, key, look) {
    const area = new Gtk.DrawingArea({valign: Gtk.Align.END});
    let s, fw, handle, turn = 1;
    const him = {
        area, key: null,
        set(k, l) {
            if (k === him.key && l === him.look)
                return;
            him.key = k;
            him.look = l;
            s = stage(on, l);
            const fig = drawFigure(k, l, s.height, {frame: s.frame});
            handle = Rsvg.Handle.new_from_data(new TextEncoder().encode(fig.svg));
            fw = Math.round(s.height * fig.ratio);
            area.content_width = STAGES[on].maxWidth; // the same room for every look, so nothing moves over
            area.content_height = s.height;
            area.queue_draw();
        },
        // A turn on his heel: thin in the middle, where change() dresses him. With animations off it changes at once.
        spin(change) {
            let changed = false;
            him.anim?.skip();
            him.anim = new Adw.TimedAnimation({
                widget: area, value_from: 0, value_to: 1, duration: 360, easing: Adw.Easing.LINEAR,
                target: Adw.CallbackAnimationTarget.new(v => {
                    if (v >= .5 && !changed) {
                        changed = true;
                        change();
                    }
                    turn = Math.max(.06, Math.abs(Math.cos(Math.PI * v)));
                    area.queue_draw();
                }),
            });
            him.anim.play();
        },
    };
    area.set_draw_func((_a, cr, w, h) => {
        cr.translate(w / 2, 0);
        cr.scale(turn, 1);
        handle.render_document(cr, new Rsvg.Rectangle({x: -Math.round(fw / 2), y: h - s.height, width: fw, height: s.height}));
        cr.$dispose();
    });
    him.set(key, look);
    return him;
}

// One of a few: a line of buttons where one is down. pick(value) is called for a click, never for set().
function choices(list, name, pick, cls = 'noodle-chip') {
    const box = new Gtk.FlowBox({
        selection_mode: Gtk.SelectionMode.NONE, column_spacing: 6, row_spacing: 6, max_children_per_line: 3, min_children_per_line: 1,
        halign: Gtk.Align.START,
    });
    box.update_property([Gtk.AccessibleProperty.LABEL], [name]);
    const buttons = {};
    let first = null, quiet = false;
    for (const [value, label] of list) {
        const b = buttons[value] = new Gtk.ToggleButton({label, css_classes: [cls]});
        if (first)
            b.group = first;
        first ??= b;
        b.connect('toggled', () => {
            if (b.active && !quiet)
                pick(value);
        });
        box.append(b);
        b.get_parent().focusable = false;
    }
    return {box, set(value) {
        quiet = true;
        if (buttons[value])
            buttons[value].active = true;
        quiet = false;
    }};
}

export default class NoodlePrefs extends ExtensionPreferences {
    fillPreferencesWindow(window) {
        const settings = this.getSettings();
        this._window = window;
        window.set_default_size(760, 760);

        const provider = new Gtk.CssProvider();
        provider.load_from_string(CSS);
        Gtk.StyleContext.add_provider_for_display(Gdk.Display.get_default(), provider, Gtk.STYLE_PROVIDER_PRIORITY_APPLICATION);

        // what the pages listen to on the settings, let go when the window closes
        const ids = [];
        this._on = (key, f) => ids.push(settings.connect(`changed::${key}`, f));
        // Titles that name whoever is here ({he}, {him}, {name}) follow when the other one is picked.
        const named = [];
        this._who = () => whoOf(settings.get_string('look'));
        this._named = (object, title) => {
            named.push([object, title]);
            object.title = words(title, this._who());
            return object;
        };
        let was = this._who();
        this._on('look', () => {
            if (this._who() === was)
                return;
            was = this._who();
            for (const [object, title] of named)
                object.title = words(title, was);
        });
        window.add(this._settingsPage(settings, window));
        window.add(this._lookPage(settings));
        window.add(this._statsPage(settings, window));
        // The menu in the bar asks for a page by writing 'prefs-page'. Follow it while the window is open too, so
        // "Make him yours" works when Settings is already showing. Clearing it makes the next ask a change.
        // By name: set_visible_page() trips a GI type warning in gjs.
        const follow = () => {
            const want = settings.get_string('prefs-page');
            if (!want)
                return;
            window.pop_subpage();
            window.set_visible_page_name(['stats', 'look'].includes(want) ? want : 'settings');
            if (want in PAGES)
                window.push_subpage(this._subPage(settings, want, PAGES[want]));
            // nothing to set there before there is a city
            if (want === 'prayer' && !placeOf(settings.get_string('prayer-place')))
                window.push_subpage(this._cityPage(settings, rowsFor('gnome').flatMap(g => g.rows).find(r => r.kind === 'city')));
            settings.set_string('prefs-page', '');
        };
        follow();
        this._on('prefs-page', follow);
        window.connect('close-request', () => {
            for (const id of ids)
                settings.disconnect(id);
            return false;
        });
    }

    // ---- settings: one short page, and two more one level down. Groups, rows and words come from core/settings.js

    _settingsPage(settings, window) {
        const page = new Adw.PreferencesPage({title: 'Settings', icon_name: 'emblem-system-symbolic', name: 'settings'});
        const values = () => Object.fromEntries(settingsFor('gnome').map(s => [s.key, settings.get_value(s.key).recursiveUnpack()]));
        const groups = rowsFor('gnome').filter(g => g.page === 'main');
        for (const g of groups) {
            const group = this._named(new Adw.PreferencesGroup(), GROUPS.find(x => x.id === g.id).title);
            page.add(group);
            for (const r of g.rows)
                group.add(r.kind === 'choice' ? this._strictness(settings, values) : this._watch(settings, r, values));
        }
        const more = new Adw.PreferencesGroup();
        page.add(more);
        for (const [id, title] of Object.entries(PAGES)) {
            const row = new Adw.ActionRow({title, activatable: true});
            row.add_suffix(new Gtk.Image({icon_name: 'go-next-symbolic'}));
            row.connect('activated', () => window.push_subpage(this._subPage(settings, id, title)));
            more.add(row);
        }
        return page;
    }

    // A thing he watches: its drawing, a switch, and how often under it.
    _watch(settings, r, values) {
        const row = this._switch(settings, r);
        const size = 26, handle = Rsvg.Handle.new_from_data(new TextEncoder().encode(svgIcon(r.icon, PALETTE[{'move-enabled': 'pasta', 'prayer-enabled': 'lilac'}[r.key] ?? 'sky'], size)));
        const area = new Gtk.DrawingArea({content_width: size, content_height: size, valign: Gtk.Align.CENTER});
        area.set_draw_func((_a, cr, w, h) => {
            handle.render_document(cr, new Rsvg.Rectangle({x: 0, y: 0, width: w, height: h}));
            cr.$dispose();
        });
        row.add_prefix(area);
        const say = () => {
            row.subtitle = r.tile(values());
        };
        say();
        for (const key of ['move-every-min', 'eye-every-min', 'water-goal', 'prayer-place'])
            this._on(key, say);
        return row;
    }

    // Three levels, and Noodle shows what each one means.
    _strictness(settings, values) {
        const now = () => STRICTNESS.find(s => s.id === strictnessOf(key => values()[key] ?? null));
        const card = new Gtk.Box({spacing: 20, css_classes: ['noodle-card']});
        const col = new Gtk.Box({orientation: Gtk.Orientation.VERTICAL, spacing: 14, hexpand: true, valign: Gtk.Align.CENTER});
        const levels = choices(STRICTNESS.map(s => [s.id, s.label]), words(GROUPS.find(g => g.id === 'ignore').title, this._who()), id => settings.set_string('strictness', id));
        const say = new Gtk.Label({css_classes: ['noodle-say'], xalign: 0, wrap: true});
        const him = figure('strict', now().cast, settings.get_string('look'));
        col.append(levels.box);
        col.append(say);
        card.append(col);
        card.append(him.area);
        const show = () => {
            levels.set(now().id);
            say.label = now().say(values());
            him.set(now().cast, settings.get_string('look'));
        };
        show();
        for (const key of ['strictness', 'takeover-enabled', 'takeover-after-min', 'look'])
            this._on(key, show);
        return card;
    }

    _subPage(settings, id, title) {
        const page = new Adw.PreferencesPage();
        for (const g of rowsFor('gnome', this._who()).filter(x => x.page === id)) {
            const group = new Adw.PreferencesGroup({title: g.title === title ? '' : g.title, description: g.description ?? ''});
            page.add(group);
            for (const r of g.rows) {
                const row = r.kind === 'intro' ? this._introRow(settings, r) : r.kind === 'spin' ? this._spin(settings, r) : r.kind === 'pick' ? this._pick(settings, r) : r.kind === 'city' ? this._cityRow(settings, r) : this._switch(settings, r);
                group.add(row);
                // a row that only makes sense while its switch is on
                if (r.dependsOn)
                    settings.bind(r.dependsOn, row, 'sensitive', Gio.SettingsBindFlags.GET);
            }
            if (g.id === 'prayer')
                this._todayRow(settings, group);
            // the version that is running, for whoever reports a problem
            const version = this.metadata['version-name'];
            if (g.id === 'updates' && version)
                group.add(new Adw.ActionRow({title: U.have(version)}));
        }
        const view = new Adw.ToolbarView({content: page});
        view.add_top_bar(new Adw.HeaderBar());
        return new Adw.NavigationPage({title, child: view});
    }

    _spin(settings, r) {
        const row = new Adw.SpinRow({
            title: r.title, subtitle: r.sub ?? '',
            adjustment: new Gtk.Adjustment({lower: r.min, upper: r.max, step_increment: 1, page_increment: 5}),
        });
        settings.bind(r.key, row, 'value', Gio.SettingsBindFlags.NO_SENSITIVITY);
        return row;
    }

    _switch(settings, r) {
        const row = new Adw.SwitchRow({title: r.title, subtitle: r.sub ?? ''});
        settings.bind(r.key, row, 'active', Gio.SettingsBindFlags.NO_SENSITIVITY);
        return row;
    }

    // One of a few, by name.
    _pick(settings, r) {
        const row = new Adw.ComboRow({title: r.title, subtitle: r.sub ?? '', model: Gtk.StringList.new(r.options.map(o => o[1]))});
        const show = () => {
            row.selected = Math.max(0, r.options.findIndex(o => o[0] === settings.get_string(r.key)));
        };
        show();
        row.connect('notify::selected', () => {
            const value = r.options[row.selected]?.[0];
            if (value !== undefined && value !== settings.get_string(r.key))
                settings.set_string(r.key, value);
        });
        this._on(r.key, show);
        if (r.only === 'high') {
            const see = () => {
                row.visible = !!this._today(settings)?.high;
            };
            see();
            this._on('prayer-place', see);
        }
        return row;
    }

    // ---- prayer times: the city, and what today looks like with the settings as they are

    _today(settings) {
        const v = Object.fromEntries(settingsFor('gnome').filter(s => s.key.startsWith('prayer-')).map(s => [s.key, settings.get_value(s.key).recursiveUnpack()]));
        return prayerToday(v, Date.now());
    }

    _todayRow(settings, group) {
        const row = new Adw.ActionRow({subtitle_lines: 0});
        const show = () => {
            const t = this._today(settings);
            row.visible = !!t;
            row.title = GLib.markup_escape_text(t?.title ?? '', -1);
            row.subtitle = GLib.markup_escape_text(t ? `${t.times.map(x => `${x.name} ${x.clock}`).join('   ')}\n${t.method}` : '', -1);
        };
        show();
        group.add(row);
        for (const s of settingsFor('gnome').filter(x => x.key.startsWith('prayer-')))
            this._on(s.key, show);
    }

    _cities() {
        if (!this._places) {
            const [, bytes] = GLib.file_get_contents(`${this.path}/core/data/cities.json`);
            this._places = new Places(JSON.parse(new TextDecoder().decode(bytes)));
        }
        return this._places;
    }

    _cityRow(settings, r) {
        const row = new Adw.ActionRow({title: r.title, activatable: true});
        const show = () => {
            const p = placeOf(settings.get_string(r.key));
            row.subtitle = GLib.markup_escape_text(p ? [p.name, this._cities().country(p)].filter(Boolean).join(', ') : P.noCity, -1);
        };
        show();
        this._on(r.key, show);
        row.add_suffix(new Gtk.Image({icon_name: 'go-next-symbolic'}));
        row.connect('activated', () => this._window.push_subpage(this._cityPage(settings, r)));
        return row;
    }

    // The biggest cities on this computer's clock, and a search through all of them.
    _cityPage(settings, r) {
        const page = new Adw.PreferencesPage(), top = new Adw.PreferencesGroup(), found = new Adw.PreferencesGroup();
        const entry = new Gtk.SearchEntry({placeholder_text: P.search});
        top.add(entry);
        page.add(top);
        page.add(found);
        let rows = [];
        const show = () => {
            for (const x of rows)
                found.remove(x);
            const text = entry.text.trim(), places = this._cities();
            const list = text ? places.search(text) : places.suggest(GLib.TimeZone.new_local().get_identifier(), 6);
            found.title = text ? '' : list.length ? P.near : '';
            found.description = text && !list.length ? P.none : '';
            rows = list.map(p => {
                const row = new Adw.ActionRow({title: GLib.markup_escape_text(p.ar ? `${p.name} · ${p.ar}` : p.name, -1), subtitle: GLib.markup_escape_text(places.country(p), -1), activatable: true});
                row.connect('activated', () => {
                    settings.set_string(r.key, JSON.stringify(p));
                    this._window.pop_subpage();
                });
                found.add(row);
                return row;
            });
        };
        show();
        entry.connect('search-changed', show);
        page.add(new Adw.PreferencesGroup({description: P.source}));
        const view = new Adw.ToolbarView({content: page});
        view.add_top_bar(new Adw.HeaderBar());
        return new Adw.NavigationPage({title: r.title, child: view});
    }

    // "Meet Noodle again". A plain ActionRow, not Adw.ButtonRow, because ButtonRow has no subtitle to explain the timing.
    _introRow(settings, r) {
        const row = new Adw.ActionRow({title: r.title, subtitle: r.sub});
        const hello = new Gtk.Button({label: r.button, valign: Gtk.Align.CENTER});
        hello.connect('clicked', () => settings.set_boolean(r.key, false));
        // greyed out while the introduction is already queued
        settings.bind(r.key, hello, 'sensitive', Gio.SettingsBindFlags.GET);
        row.add_suffix(hello);
        row.set_activatable_widget(hello);
        return row;
    }

    // ---- make him yours: he stands on his own stage and turns on his heel into whatever you pick

    _lookPage(settings) {
        const page = this._named(new Adw.PreferencesPage({icon_name: 'preferences-desktop-appearance-symbolic', name: 'look'}), L.title);
        const group = new Adw.PreferencesGroup();
        page.add(group);
        const look = () => settings.get_string('look');
        const card = new Gtk.Box({spacing: 26, css_classes: ['noodle-card', 'noodle-dressing']});
        const him = figure('look', 'watch', look());
        him.area.hexpand = true;
        card.append(him.area);
        const rows = new Gtk.Box({orientation: Gtk.Orientation.VERTICAL, spacing: 8, valign: Gtk.Align.CENTER, hexpand: true});
        card.append(rows);
        // the rows depend on who it is: Noona keeps her own hair
        let sets = [], who = null;
        const show = () => {
            if (who !== whoOf(look())) {
                who = whoOf(look());
                let child;
                while ((child = rows.get_first_child()))
                    rows.remove(child);
                sets = lookRows(look()).map(([field, list]) => {
                    const [title, names] = L[field];
                    const row = choices(list.map(v => [v, names[v]]), title, v => settings.set_string('look', JSON.stringify(choose(look(), field, v))));
                    rows.append(new Gtk.Label({label: title, css_classes: ['noodle-kicker'], xalign: 0, margin_top: 8}));
                    rows.append(row.box);
                    return () => row.set(chosen(look(), field));
                });
            }
            sets.forEach(f => f());
        };
        show();
        this._on('look', () => {
            // not while the click that changed it is still being handled: its button may be about to go
            GLib.idle_add(GLib.PRIORITY_DEFAULT, () => {
                show();
                return GLib.SOURCE_REMOVE;
            });
            him.spin(() => him.set(him.key === 'watch' ? 'intro' : 'watch', look()));
        });
        group.add(card);
        return page;
    }

    // ---- all history

    _statsPage(settings, window) {
        const page = new Adw.PreferencesPage({title: 'All history', icon_name: 'x-office-calendar-symbolic', name: 'stats'});
        const group = new Adw.PreferencesGroup();
        page.add(group);

        const storage = new FileStorage();
        const store = new Store(storage);
        const root = new Gtk.Box({orientation: Gtk.Orientation.VERTICAL, spacing: 18, css_classes: ['noodle-stats']});
        group.add(root);

        const refresh = () => {
            store.reload();
            let child;
            while ((child = root.get_first_child()))
                root.remove(child);
            this._fillStats(root, store, settings);
        };
        refresh();

        // Rebuild when the log is rewritten (water from the top bar, a break ending) and once a
        // minute for the open stretch and the now marker. Debounced: one save can fire several events.
        let pending = 0;
        const soon = () => {
            if (pending)
                return;
            pending = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 300, () => {
                pending = 0;
                refresh();
                return GLib.SOURCE_REMOVE;
            });
        };
        let monitor = null;
        try {
            monitor = Gio.File.new_for_path(storage._path('log')).monitor_file(Gio.FileMonitorFlags.WATCH_MOVES, null);
            monitor.connect('changed', soon);
        } catch (e) {
            console.warn(`Fasla: no live stats, could not watch the log: ${e.message}`);
        }
        const tick = GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, REFRESH_SEC, () => {
            refresh();
            return GLib.SOURCE_CONTINUE;
        });
        this._on('water-goal', soon);
        this._on('look', soon);

        window.connect('close-request', () => {
            monitor?.cancel();
            GLib.source_remove(tick);
            if (pending)
                GLib.source_remove(pending);
            pending = 0;
            return false;
        });
        return page;
    }

    _fillStats(root, store, settings) {
        const now = Date.now();
        const state = store.loadState();
        // the stretch still running, if the saved timer state is fresh and not paused
        const fresh = state && state.mode === 'work' && now - state.savedAt < 120000;
        const paused = (state?.pausedUntil ?? 0) > now;
        const open = fresh && !paused ? {start: state.sitStart, now} : null;
        const firstDay = Object.keys(store.days).length === 0;
        const today = store.days[dayKey(now)] ?? {events: [], water: 0};
        const sum = summarize(today, open);
        const days = lastDays(store.days, now, 7);
        const run = streak(store.days, dayKey(now));
        const goal = settings.get_int('water-goal');

        const lbl = (text, cls, props = {}) => new Gtk.Label({label: text, css_classes: [cls], xalign: 0, wrap: true, ...props});

        // headline and tiles, as core/surfaces.js has them
        const sits = sitsOf(today, open);
        const top = statsHead({sum, sits, firstDay, streak: run, waterGoal: goal, clock, who: this._who()});
        const head = new Gtk.Box({spacing: 22});
        // he stands beside the longest sit, his feet level with its last line
        head.append(figure('stats', top.cast, settings.get_string('look')).area);
        const hcol = new Gtk.Box({orientation: Gtk.Orientation.VERTICAL, spacing: 4, valign: Gtk.Align.END, hexpand: true, margin_bottom: 14});
        hcol.append(lbl(top.kicker, 'noodle-kicker'));
        hcol.append(lbl(top.big, 'noodle-huge'));
        if (top.when)
            hcol.append(lbl(top.when, 'noodle-when'));
        hcol.append(lbl(top.quip, 'noodle-quip'));
        head.append(hcol);
        root.append(head);

        // tiles: one short line per caption so the four line up
        const tiles = new Gtk.Box({spacing: 10, homogeneous: true});
        for (const {big, cap} of top.tiles) {
            const t = new Gtk.Box({orientation: Gtk.Orientation.VERTICAL, spacing: 2, css_classes: ['noodle-tile']});
            t.append(lbl(big, 'noodle-tile-big', {wrap: false, ellipsize: Pango.EllipsizeMode.END}));
            t.append(lbl(cap, 'noodle-tile-cap', {wrap: false, ellipsize: Pango.EllipsizeMode.END}));
            tiles.append(t);
        }
        root.append(tiles);

        // today
        root.append(lbl(S.today, 'noodle-section'));
        const timeline = new Gtk.DrawingArea({content_height: 96, hexpand: true});
        timeline.set_draw_func((_a, cr, w, h) => this._drawTimeline(cr, w, h, today, open, now));
        root.append(timeline);
        root.append(this._legend());

        // the week
        root.append(lbl(S.week, 'noodle-section'));
        if (days.every(d => d.total === 0)) {
            root.append(lbl(S.emptyWeek, 'noodle-empty'));
            return;
        }
        const week = new Gtk.DrawingArea({content_height: 170, hexpand: true});
        week.set_draw_func((_a, cr, w, h) => this._drawWeek(cr, w, h, days));
        root.append(week);
        root.append(lbl(S.weekNote, 'noodle-legend'));
    }

    // dots and short words, the same colours as the timeline
    _legend() {
        const box = new Gtk.Box({spacing: 16, halign: Gtk.Align.START});
        for (const [cls, word] of S.legend) {
            const item = new Gtk.Box({spacing: 6});
            item.append(new Gtk.Box({css_classes: ['noodle-dot', cls], valign: Gtk.Align.CENTER}));
            item.append(new Gtk.Label({label: word, css_classes: ['noodle-legend']}));
            box.append(item);
        }
        return box;
    }

    _text(cr, str, x, y, {size = 11, color = C.dim, align = 'left', weight = 600, family = 'Nunito'} = {}) {
        const layout = this._layout(cr, str, size, weight, family);
        const [w] = layout.get_pixel_size();
        cr.setSourceRGB(...color);
        cr.moveTo(align === 'center' ? x - w / 2 : align === 'right' ? x - w : x, y);
        PangoCairo.show_layout(cr, layout);
    }

    _layout(cr, str, size, weight = 600, family = 'Nunito') {
        const layout = PangoCairo.create_layout(cr);
        const desc = Pango.FontDescription.from_string(`${family} ${size}`);
        desc.set_weight(weight);
        layout.set_font_description(desc);
        layout.set_text(str, -1);
        return layout;
    }

    _pill(cr, x, y, w, h) {
        const r = Math.min(h / 2, w / 2);
        cr.newSubPath();
        cr.arc(x + r, y + r, r, Math.PI / 2, Math.PI * 1.5);
        cr.arc(x + w - r, y + r, r, Math.PI * 1.5, Math.PI / 2);
        cr.closePath();
    }

    _roundRect(cr, x, y, w, h, r) {
        r = Math.min(r, w / 2, h / 2);
        cr.newSubPath();
        cr.arc(x + w - r, y + r, r, -Math.PI / 2, 0);
        cr.arc(x + w - r, y + h - r, r, 0, Math.PI / 2);
        cr.arc(x + r, y + h - r, r, Math.PI / 2, Math.PI);
        cr.arc(x + r, y + r, r, Math.PI, Math.PI * 1.5);
        cr.closePath();
    }

    _drawTimeline(cr, w, h, day, open, now) {
        const sits = sitsOf(day, open);
        const times = [...sits.map(s => s.start), ...day.events.map(e => e.t).filter(Boolean)];
        const startDay = new Date(now);
        startDay.setHours(0, 0, 0, 0);
        const first = Math.max(startDay.getTime(), Math.min(...times, now - 3600000));
        const t0 = Math.floor(first / 3600000) * 3600000;
        // a little room after now so the marker and its label sit inside the track
        const t1 = Math.max(Math.ceil((now + 1800000) / 3600000) * 3600000, t0 + 4 * 3600000);
        const x = t => 4 + (w - 8) * (t - t0) / (t1 - t0);
        const top = 26, bh = 26, mid = top + bh / 2, nx = x(now);

        // the past is a solid track, the rest of the day a dotted line
        this._pill(cr, 4, top, nx - 4, bh);
        cr.setSourceRGBA(...C.track, 0.7);
        cr.fill();
        cr.save();
        cr.setSourceRGBA(...C.dim, 0.6);
        cr.setLineWidth(2);
        cr.setDash([2, 6], 0);
        cr.moveTo(nx + 8, mid);
        cr.lineTo(w - 4, mid);
        cr.stroke();
        cr.restore();

        const longest = Math.max(0, ...sits.map(s => s.end - s.start));
        for (const s of sits) {
            const a = x(Math.max(s.start, t0)), b = x(s.end);
            if (b - a < 2)
                continue;
            this._pill(cr, a, top, b - a, bh);
            cr.setSourceRGBA(...C.pasta, s.end - s.start === longest ? 1 : 0.55);
            cr.fill();
        }
        for (const e of day.events) {
            if (e.type === 'eye') {
                cr.arc(x(e.t), top - 9, 3, 0, Math.PI * 2);
                cr.setSourceRGB(...C.sky);
                cr.fill();
            } else if (e.type === 'move') {
                const col = e.result === 'skipped' ? C.tomato : e.snoozes > 0 ? C.amber : C.mint;
                cr.arc(x(e.t), mid, 9, 0, Math.PI * 2);
                cr.setSourceRGB(...C.plum);
                cr.fill();
                cr.arc(x(e.t), mid, 6.5, 0, Math.PI * 2);
                cr.setSourceRGB(...col);
                cr.fill();
            }
        }

        // now: a thin line through the track and a small cream tag with the time
        cr.setSourceRGB(...C.cream);
        cr.setLineWidth(1.5);
        cr.moveTo(nx, top - 12);
        cr.lineTo(nx, top + bh + 6);
        cr.stroke();
        const tag = this._layout(cr, clock(now), 9, 800);
        const [tw, th] = tag.get_pixel_size();
        const pw = tw + 12, ph = th + 4, labelY = top + bh + 10;
        const px = Math.min(Math.max(nx - pw / 2, 0), w - pw);
        this._pill(cr, px, labelY - 2, pw, ph);
        cr.fill();
        cr.setSourceRGB(...C.plum);
        cr.moveTo(px + 6, labelY);
        PangoCairo.show_layout(cr, tag);

        // hour labels, thinned out on a long day and kept clear of the now tag
        const perHour = (w - 8) * 3600000 / (t1 - t0);
        const step = perHour >= 44 ? 1 : perHour >= 22 ? 2 : 3;
        for (let t = t0; t <= t1; t += 3600000 * step) {
            const lx = x(t);
            const align = t === t0 ? 'left' : t + 3600000 * step > t1 ? 'right' : 'center';
            const from = align === 'left' ? lx : align === 'right' ? lx - 30 : lx - 15;
            if (from < px + pw + 6 && from + 30 > px - 6)
                continue;
            this._text(cr, `${new Date(t).getHours()}:00`, lx, labelY, {align, size: 9});
        }
    }

    _drawWeek(cr, w, h, days) {
        const n = days.length, gap = 14, bw = (w - gap * (n - 1)) / n, top = 8, bh = h - 58;
        days.forEach((d, i) => {
            const x = i * (bw + gap);
            this._roundRect(cr, x, top, bw, bh, 18);
            cr.setSourceRGBA(...C.track, 0.7);
            cr.fill();
            if (d.pct !== null) {
                const fh = Math.max(10, bh * d.pct);
                cr.save();
                this._roundRect(cr, x, top, bw, bh, 18);
                cr.clip();
                cr.rectangle(x, top + bh - fh, bw, fh);
                cr.setSourceRGB(...(d.pct >= 0.8 ? C.mint : C.tomato));
                cr.fill();
                cr.restore();
            }
            const today = i === n - 1;
            this._text(cr, today ? S.todayName : S.dayNames[d.date.getDay()], x + bw / 2, top + bh + 8, {align: 'center', size: 10, color: today ? C.cream : C.dim, weight: 700});
            this._text(cr, d.total ? `${d.taken} of ${d.total}` : today ? S.notYet : S.noData, x + bw / 2, top + bh + 26, {align: 'center', size: 8.5});
        });
        const y = top + bh * 0.2;
        cr.setSourceRGBA(...C.cream, 0.5);
        cr.setLineWidth(1.5);
        cr.setDash([5, 5], 0);
        cr.moveTo(0, y);
        cr.lineTo(w, y);
        cr.stroke();
    }
}
