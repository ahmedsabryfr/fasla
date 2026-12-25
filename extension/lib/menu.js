// The menu that hangs from the chip: what is next, one button, and the Today and prayer pages behind a turn. It is the same panel
// as the others (lib/sheet.js) inside the shell's own popup menu, which brings the grab, Esc and the arrow keys.
// It opens fast and he does not flip: a thing done often should not perform.
// Every word and row comes from the menu in the core/surfaces.js picture, its places from core/panels.js.
import Clutter from 'gi://Clutter';
import St from 'gi://St';

import * as PopupMenu from 'resource:///org/gnome/shell/ui/popupMenu.js';

import {MOVES} from '../core/motion.js';
import * as M from '../core/moves.js';
import {PALETTE as C} from '../core/palette.js';
import {MENU, PANEL, PANELS, menuLayout} from '../core/panels.js';
import {Figure} from './noodle.js';
import {Frames} from './panel.js';
import {Sheet} from './sheet.js';
import {animate, button, hbox, icon, label, pill, px, rgb, scale, text, vbox, wordsOn} from './ui.js';

const S = PANELS.menu, F = PANEL.fillet;
const STAY = ['page', 'water', 'prayPause', 'prayResume'];
const HILL_W = 332, HILL_H = 88, HILLS = 112;

export class Menu {
    // Where along its width the menu hangs from the chip: he stands under it.
    static ALIGN = (F + S.w - PANEL.noodleX) / (S.w + 2 * F);

    constructor(menu, pictures, actions, middle) {
        this._menu = menu;
        this._pics = pictures;
        this._actions = actions;
        this._middle = middle;
        menu.actor.add_style_class_name('noodle-menu');
        menu.box.add_style_class_name('noodle-menu-box');
        const item = new PopupMenu.PopupBaseMenuItem({reactive: false, can_focus: false, style_class: 'noodle-menu-item'});
        this.root = new St.Widget({clip_to_allocation: false});
        item.add_child(this.root);
        menu.addMenuItem(item);
        this.sheet = new Sheet(this.root);
        this.page = new St.Widget();
        this.sheet.inner.add_child(this.page);
        this.actor = new Figure(pictures, this.root);
        this.actor.size(S.fig);
        this.frames = new Frames(this.root, () => this._frame());
        this.root.set_size(px(S.w + 2 * F), px(MENU.prayer));

        // it draws its own way in: the shell's would scale and fade the whole of it
        const open = menu.open.bind(menu);
        menu.open = () => open(0);
        menu.connect('open-state-changed', (_m, on) => {
            if (on)
                this._opened();
            else
                this._closed();
        });
    }

    update(m) {
        this._m = m;
        if (this._menu.isOpen)
            this._draw();
    }

    _opened() {
        this._actions.menuOpened();
        this.openT = Date.now();
        this.pageT = 0;
        this._page = 'main';
        this._shape = this._was = null;
        this._draw();
        this.frames.start();
    }

    _closed() {
        this.frames.stop();
        this.actor.rest(false);
    }

    // Close first, then do it. The page switch, the glass and the prayer pause stay in the menu.
    _run(name, arg) {
        if (!STAY.includes(name))
            this._menu.close(animate() ? 1 : 0);
        this._actions[name](arg);
    }

    _draw() {
        const m = this._m;
        if (!m)
            return;
        const key = JSON.stringify(m);
        if (key !== this._built) {
            this._built = key;
            if (m.page !== this._page) {
                this._was = this._cast;
                this._page = m.page;
                this.pageT = Date.now();
                this._side = m.page === 'main' ? -1 : 1;
            }
            this._build(m);
        }
        const h = menuLayout(m).h;
        if (this._shape?.to !== h)
            this._shape = {from: this._shape ? this._height() : h, to: h, t0: this._shape ? Date.now() : 0};
        this.actor.rest(false);
        this.frames.start();
    }

    _height() {
        const s = this._shape;
        return M.mix(s.from, s.to, animate() ? M.at(Date.now() - s.t0, 0, 260, 'inOut') : 1);
    }

    // ---- the two pages

    _build(m) {
        // whoever is on a button with the keyboard stays on it
        const focus = global.stage.key_focus, id = focus && this.page.contains(focus) ? focus.name : null;
        this.page.destroy_all_children();
        const l = menuLayout(m), today = m.today;
        const head = today ?? m.prayer ?? m;
        const top = vbox('');
        top.set_position(px(24), px(MENU.head - 6));
        top.add_child(text(head.big, 'noodle-menu-big', 214));
        top.add_child(text(head.line, 'noodle-sub noodle-menu-line', 214));
        this.page.add_child(top);
        const w = S.w - 2 * MENU.side;
        const at = (a, y, width = w, x = MENU.side) => {
            a.set_position(px(x), px(y));
            a.width = px(width);
            this.page.add_child(a);
            return a;
        };
        const run = (name, arg) => this._run(name, arg);
        if (today) {
            const hills = at(this._hills(today), MENU.hills, HILL_W, 24);
            hills.height = px(HILLS);
            this._hillWords(hills, today);
            const times = hbox('noodle-days');
            times.add_child(label(today.from === null ? '' : clock(today.from), 'noodle-small'));
            times.add_child(new St.Widget({x_expand: true}));
            times.add_child(label(today.now, 'noodle-small'));
            at(times, MENU.hills + HILL_H + 4, HILL_W, 24);
            const week = hbox('noodle-days');
            today.week.forEach((d, i) => {
                if (i)
                    week.add_child(new St.Widget({x_expand: true}));
                const day = vbox('noodle-day');
                day.add_child(new St.Label({text: `${d.n}`, style_class: d.met ? 'noodle-day-n noodle-day-met' : 'noodle-day-n', x_align: Clutter.ActorAlign.CENTER}));
                day.add_child(label(d.day, 'noodle-small', {x_align: Clutter.ActorAlign.CENTER}));
                week.add_child(day);
            });
            at(week, MENU.week, HILL_W, 24);
            at(this._foot([{...today.back, id: 'back'}, {...today.history, id: 'history'}], run), l.foot);
        } else if (m.prayer) {
            const p = m.prayer;
            p.rows.forEach((r, i) => at(this._time(r), MENU.rows + i * MENU.time, S.w - 28, 14));
            const box = hbox('noodle-road-box', {x_expand: true});
            box.add_child(icon(this._pics, p.place.icon, C.muted, 16));
            box.add_child(label(p.place.label, 'noodle-foot-title noodle-place'));
            box.add_child(label(p.place.sub, 'noodle-small', {x_expand: true}));
            at(button(box, 'noodle-place-btn', () => run(p.place.action), {name: 'place', accessible_name: `${p.place.label}, ${p.place.sub}`}), MENU.place, S.w - 28, 14);
            if (p.pauseTitle)
                at(label(p.pauseTitle, 'noodle-small'), MENU.pause, w - 12, 24);
            const row = hbox('noodle-quick');
            for (const b of p.pause)
                row.add_child(pill(b, run, {props: {x_expand: true, name: b.id}}));
            at(row, MENU.pause + (p.pauseTitle ? 22 : 12));
            at(this._foot([{...p.back, id: 'back'}, {...p.settings, id: 'settings'}], run), l.foot);
        } else {
            m.rows.forEach((r, i) => at(this._road(r, run), MENU.rows + i * MENU.row, S.w - 28, 14));
            if (m.go)
                at(pill({...m.go, style: 'go'}, run), l.go).name = 'go';
            if (l.quick) {
                const row = hbox('noodle-quick');
                for (const b of m.quick)
                    row.add_child(pill({...b, style: 'soft'}, run, {pictures: this._pics, props: {x_expand: true, name: b.id}}));
                at(row, l.quick);
            }
            at(this._foot(m.foot, run), l.foot);
        }
        if (id)
            this.page.get_children().flatMap(c => [c, ...c.get_children()]).find(c => c.name === id)?.grab_key_focus();
    }

    // one line of the prayer page: the name, in Arabic too, and its time
    _time(r) {
        const box = hbox('noodle-road-box', {x_expand: true});
        box.add_child(label(r.names[0], 'noodle-road-title'));
        box.add_child(label(r.names[1] ?? '', 'noodle-road-value noodle-ar', {x_expand: true}));
        box.add_child(label(r.clock, 'noodle-road-title noodle-num'));
        const line = new St.Bin({child: box, style_class: `noodle-ptime ${r.now ? 'noodle-ptime-now' : r.next ? 'noodle-ptime-next' : ''}`});
        if (r.dim || r.small)
            box.opacity = 150;
        return line;
    }

    _road(r, run) {
        const box = hbox('noodle-road-box', {x_expand: true});
        box.add_child(icon(this._pics, r.icon, C[r.colour], 20));
        box.add_child(label(r.title, 'noodle-road-title', {x_expand: true}));
        box.add_child(label(r.value, 'noodle-road-value'));
        if (r.button) {
            const plus = button(r.button.label, 'noodle-plus', () => run(r.button.action), {y_align: Clutter.ActorAlign.CENTER});
            plus.accessible_name = r.button.name;
            box.add_child(plus);
        }
        const cls = `noodle-road ${r.first ? 'noodle-road-first' : ''}`;
        const el = r.action ? button(box, `${cls} noodle-road-go`, () => run(r.action, r.arg), {name: r.id}) : new St.Bin({child: box, style_class: cls});
        if (r.action)
            el.accessible_name = `${r.title}, ${r.value}`;
        return el;
    }

    _foot(list, run) {
        const row = hbox('noodle-menu-foot');
        for (const f of list) {
            const box = hbox('noodle-foot-box', {x_align: Clutter.ActorAlign.CENTER});
            if (f.icon)
                box.add_child(icon(this._pics, f.icon, C.muted, 16));
            box.add_child(label(f.label, 'noodle-foot-title'));
            const b = button(box, 'noodle-foot-btn', () => run(f.action, f.arg), {x_expand: true, name: f.id});
            b.accessible_name = f.name ?? f.label;
            row.add_child(b);
        }
        return row;
    }

    // The day as sitting hills: the longer the sit, the higher the hill. A mint dot where he stood up.
    _hills(t) {
        const box = new St.Widget(), area = new St.DrawingArea({accessible_name: 'Today, sit by sit'});
        area.set_size(px(HILL_W + 8), px(HILLS));
        area.connect('repaint', a => {
            const cr = a.get_context(), s = scale();
            cr.scale(s, s);
            for (const o of t.hills) {
                const [x0, w, high] = hill(o);
                cr.moveTo(x0, HILL_H);
                cr.curveTo(x0 + w * .25, HILL_H - high * 1.25, x0 + w * .75, HILL_H - high * 1.25, x0 + w, HILL_H);
                cr.closePath();
                cr.setSourceRGBA(...rgb(o.hot ? C.tomato : C.pasta), o.open ? .55 : 1);
                cr.fill();
            }
            cr.setSourceRGBA(...rgb(C.ink), .25);
            cr.setLineWidth(2);
            cr.moveTo(0, HILL_H);
            cr.lineTo(HILL_W, HILL_H);
            cr.stroke();
            for (const o of t.hills.filter(h => h.taken)) {
                const [x0, w] = hill(o);
                cr.arc(x0 + w + 3, HILL_H, 4.5, 0, Math.PI * 2);
                cr.setSourceRGB(...rgb(C.mint));
                cr.fill();
            }
            cr.$dispose();
        });
        box.add_child(area);
        return box;
    }

    // What the hills say, once they are on the stage: a label has no width before that.
    _hillWords(box, t) {
        for (const o of t.hills.filter(h => h.label)) {
            const [x0, w, high] = hill(o), l = label(o.label, o.hot ? 'noodle-hill-say noodle-hill-hot' : 'noodle-hill-say');
            box.add_child(l);
            const [, lw] = l.get_preferred_width(-1), mid = Math.max(44, Math.min(HILL_W - 44, x0 + w / 2));
            l.set_position(Math.round(px(mid) - lw / 2), Math.round(px(HILL_H - high * .94 - 27)));
        }
    }

    // ---- every frame while something moves

    _frame() {
        const m = this._m;
        if (!m || !this._shape)
            return;
        const now = Date.now(), calm = !animate(), t = now - this.openT, tall = this._height();
        this.root.set_size(px(S.w + 2 * F), Math.round(px(tall)));
        // he stands under the chip, also when the menu had to move over to stay on the screen
        const mid = this._middle(), [rx] = this.root.get_transformed_position();
        const want = mid === null || !Number.isFinite(rx) ? F + S.w - PANEL.noodleX : (mid - rx) / scale();
        const nx = M.clamp(want, F + S.w * .62, F + S.w - 60);
        const k = calm ? 1 : M.at(t, 0, MOVES.menu.ms), all = calm ? M.at(t, 0, MOVES.reducedMs) : 1;
        const box = {x: F, y: 0, w: S.w, h: tall, r: PANEL.radius}, r = M.mixRect(M.closedRect({nx, edge: 0}), box, k);
        this.root.set_clip(-px(40), 0, px(S.w + 2 * F + 80), Math.round(px(tall)) + px(60));
        this.sheet.set(r, {opacity: k > .01 ? all : 0, light: {x: nx - r.x, y: MENU.floor - 2 - r.y, r: 120, colour: m.prayer ? C.lilac : C.pasta, k}});
        // the words belong to the open panel, whatever size the sheet has on the way
        const turn = calm ? 1 : M.at(now - this.pageT, 0, 300, 'inOut');
        this.page.set_position(px(box.x - r.x), px(-r.y));
        this.page.opacity = Math.round((calm ? 1 : M.at(t, 120, 300)) * turn * 255);
        this.page.translation_x = px(26 * this._side * (1 - turn)) || 0;
        const cast = this._cast = m.today?.cast ?? m.prayer?.cast ?? m.cast, before = this._was ?? cast;
        this.actor.set({
            x: nx, y: M.mix(0, MENU.floor, calm ? 1 : M.at(t, 60, 320, 'back')), h: S.fig, rot: 0, act: 'stand',
            sx: turn < 1 ? Math.abs(1 - 2 * turn) * .9 + .1 : 1, sy: 1, opacity: Math.min(1, k) * all,
        }, turn < .5 ? before : cast);
        if (t > 340 && turn >= 1 && now - this._shape.t0 > 280) {
            this.frames.stop();
            this.actor.rest(true);
        }
    }

    // Every word in it, for the tests.
    texts() {
        return wordsOn(this.page);
    }

    destroy() {
        this.frames.destroy();
    }
}

const hill = o => [o.x0 * HILL_W, Math.max(6, (o.x1 - o.x0) * HILL_W), 12 + o.h * 66];
const clock = ts => new Date(ts).toLocaleTimeString([], {hour: '2-digit', minute: '2-digit'});
