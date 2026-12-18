// The settings window, and the stats page that lives in it.
import Adw from 'gi://Adw';
import Gdk from 'gi://Gdk';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import GObject from 'gi://GObject';
import Gtk from 'gi://Gtk';
import Pango from 'gi://Pango';
import PangoCairo from 'gi://PangoCairo';
import Rsvg from 'gi://Rsvg?version=2.0';

import {ExtensionPreferences} from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';

import {drawFigure, stage} from './core/cast.js';
import {stats as S, updates as U} from './core/copy.js';
import {rowsFor} from './core/settings.js';
import {statsHead} from './core/surfaces.js';
import {dayKey, lastDays, streak, summarize} from './core/stats.js';
import {Store} from './core/store.js';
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

export default class NoodlePrefs extends ExtensionPreferences {
    fillPreferencesWindow(window) {
        const settings = this.getSettings();
        window.set_default_size(760, 860);

        const provider = new Gtk.CssProvider();
        provider.load_from_string(CSS);
        Gtk.StyleContext.add_provider_for_display(Gdk.Display.get_default(), provider, Gtk.STYLE_PROVIDER_PRIORITY_APPLICATION);

        const stats = this._statsPage(settings, window);
        const prefs = this._settingsPage(settings);
        window.add(prefs);
        window.add(stats);
        // The top bar asks for a page by writing 'prefs-page'. Follow it while the window is open too,
        // so "Today's stats" works when Settings is already showing. Clearing it makes the next ask a change.
        // By name: set_visible_page() trips a GI type warning in gjs.
        const follow = () => {
            const want = settings.get_string('prefs-page');
            if (!want)
                return;
            window.set_visible_page_name(want === 'stats' ? 'stats' : 'settings');
            settings.set_string('prefs-page', '');
        };
        follow();
        const pageId = settings.connect('changed::prefs-page', follow);
        window.connect('close-request', () => {
            settings.disconnect(pageId);
            return false;
        });
    }

    // ---- settings

    _settingsPage(settings) {
        const page = new Adw.PreferencesPage({title: 'Settings', icon_name: 'emblem-system-symbolic', name: 'settings'});
        const made = {};
        // The rows, their order and their words come from core/settings.js.
        for (const g of rowsFor('gnome')) {
            const group = new Adw.PreferencesGroup({title: g.title, description: g.description});
            page.add(group);
            for (const r of g.rows) {
                const row = r.kind === 'intro' ? this._introRow(settings, r) : r.kind === 'spin' ? this._spin(settings, r) : this._switch(settings, r);
                group.add(row);
                made[r.key] = row;
                // a row that only makes sense while its switch is on
                if (r.dependsOn)
                    made[r.dependsOn].bind_property('active', row, 'sensitive', GObject.BindingFlags.SYNC_CREATE);
            }
            // the version that is running, for whoever reports a problem
            const version = this.metadata['version-name'];
            if (g.id === 'updates' && version)
                group.add(new Adw.ActionRow({title: U.have(version)}));
        }
        return page;
    }

    _spin(settings, r) {
        const row = new Adw.SpinRow({
            title: r.title, subtitle: r.sub,
            adjustment: new Gtk.Adjustment({lower: r.min, upper: r.max, step_increment: 1, page_increment: 5}),
        });
        settings.bind(r.key, row, 'value', Gio.SettingsBindFlags.DEFAULT);
        return row;
    }

    _switch(settings, r) {
        const row = new Adw.SwitchRow({title: r.title, subtitle: r.sub});
        settings.bind(r.key, row, 'active', Gio.SettingsBindFlags.DEFAULT);
        return row;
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

    // ---- stats

    _statsPage(settings, window) {
        const page = new Adw.PreferencesPage({title: 'Stats', icon_name: 'utilities-system-monitor-symbolic', name: 'stats'});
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
            console.warn(`Noodle: no live stats, could not watch the log: ${e.message}`);
        }
        const tick = GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, REFRESH_SEC, () => {
            refresh();
            return GLib.SOURCE_CONTINUE;
        });
        const goalId = settings.connect('changed::water-goal', soon);
        const lookId = settings.connect('changed::look', soon);

        window.connect('close-request', () => {
            monitor?.cancel();
            GLib.source_remove(tick);
            if (pending)
                GLib.source_remove(pending);
            pending = 0;
            settings.disconnect(goalId);
            settings.disconnect(lookId);
            return false;
        });
        return page;
    }

    // Noodle for a moment of core/cast.js on one of its STAGES, drawn by the rig and painted by librsvg at the
    // window's own scale: centred in the stage's slot, feet on its floor.
    _figure(key, on, look) {
        const s = stage(on, look);
        const fig = drawFigure(key, look, s.height, {frame: s.frame});
        const handle = Rsvg.Handle.new_from_data(new TextEncoder().encode(fig.svg));
        const fw = Math.round(s.height * fig.ratio);
        const area = new Gtk.DrawingArea({content_width: s.width, content_height: s.height, valign: Gtk.Align.END});
        area.set_draw_func((_a, cr, w, h) => handle.render_document(cr, new Rsvg.Rectangle({x: Math.round((w - fw) / 2), y: 0, width: fw, height: h})));
        return area;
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
        const top = statsHead({sum, sits, firstDay, streak: run, waterGoal: goal, clock});
        const head = new Gtk.Box({spacing: 22});
        // he stands beside the longest sit, his feet level with its last line
        head.append(this._figure(top.cast, 'stats', settings.get_string('look')));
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
