// Everything that comes down from the bar: the one panel (a break is due, you ignored it, the last call, eyes, a new
// version, hello), him looking out of the bar, and the room that dims at the last call.
// What shows and when comes from the picture core/surfaces.js makes; how big it is from core/panels.js; how it moves
// from core/moves.js. This file only puts actors where those say.
import Cairo from 'cairo';
import Clutter from 'gi://Clutter';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {MOTION, MOVES} from '../core/motion.js';
import * as M from '../core/moves.js';
import {PALETTE as C} from '../core/palette.js';
import {PANEL, hangRect, middleRect, sizeOf} from '../core/panels.js';
import {Figure} from './noodle.js';
import {Sheet} from './sheet.js';
import {animate, button, hbox, icon, label, pill, px, rgb, scale, setTitle, text, vbox, wordsOn} from './ui.js';

const DESAT = 'noodle-desaturate';
const calm = () => !animate();

// Frames while something moves, and none when nothing does.
export class Frames {
    constructor(actor, tick) {
        this._line = new Clutter.Timeline({actor, duration: 1000, repeat_count: -1});
        this._id = this._line.connect('new-frame', () => tick());
    }

    start() {
        if (!this._line.is_playing())
            this._line.start();
    }

    stop() {
        this._line.stop();
    }

    destroy() {
        this._line.stop();
        this._line.disconnect(this._id);
        this._line = null;
    }
}

// ---- the words of a panel, one actor per panel. Its place is fixed, so nothing re-flows while the panel grows

class Words {
    constructor(p, pictures, run) {
        this.id = p.id;
        const s = sizeOf(p.kind), [left, top, width] = s.text;
        const el = this.actor = vbox(`noodle-words noodle-words-${p.kind}`);
        el.set_position(px(left), px(top));
        if (p.kicker)
            el.add_child(label(p.kicker, `noodle-kick ${s.light === 'lilac' ? 'noodle-kick-lilac' : ''}`, {x_align: Clutter.ActorAlign.START}));
        const title = text('', `noodle-title ${s.size ? `noodle-title-${s.size}` : ''} ${p.tone === 'pasta' ? 'noodle-pasta' : ''}`, width);
        setTitle(title, p.title, ['mint', 'lilac'].includes(s.light) ? s.light : 'pasta');
        el.add_child(title);
        if (p.sub !== null)
            el.add_child(this.sub = text(p.sub, 'noodle-sub', width));
        if (p.big)
            el.add_child(this.big = label(p.big, 'noodle-count', {x_align: Clutter.ActorAlign.START}));
        if (p.notes) {
            const list = vbox('noodle-notes');
            for (const n of p.notes) {
                const row = hbox('noodle-note');
                row.add_child(new St.Widget({style_class: 'noodle-note-dot', y_align: Clutter.ActorAlign.START}));
                row.add_child(text(n, 'noodle-sub', width - 16));
                list.add_child(row);
            }
            el.add_child(list);
        }
        if (p.tiles)
            el.add_child(this._tiles(p.tiles, pictures, run));
        if (p.choices)
            el.add_child(this._choices(p.choices, pictures, run));
        if (p.times)
            el.add_child(this._times(p.times));
        if (p.buttons.length || p.link) {
            const row = hbox('noodle-buttons', {x_align: Clutter.ActorAlign.START});
            for (const b of p.buttons)
                row.add_child(pill(b, run));
            if (p.link) {
                const link = button(p.link.label, 'noodle-link', () => run(p.link.action), {y_align: Clutter.ActorAlign.CENTER});
                link.accessible_name = p.link.name ?? p.link.label;
                row.add_child(link);
            }
            el.add_child(row);
        }
        el.add_child(this.left = label('', 'noodle-left', {x_align: Clutter.ActorAlign.START, visible: false}));
        this.live(p);
    }

    // "What should I watch?": a drawing, a name and a switch, two in a row
    _tiles(tiles, pictures, run) {
        this.tiles = {};
        const grid = vbox('noodle-watch');
        let row = null;
        tiles.forEach((t, i) => {
            if (i % 2 === 0)
                grid.add_child(row = hbox('noodle-watch-row'));
            const box = vbox('', {x_expand: true}), top = hbox('');
            top.add_child(icon(pictures, t.icon, C[t.colour], 22));
            top.add_child(new St.Widget({x_expand: true}));
            const knob = new St.Widget({style_class: 'noodle-knob', x_expand: true, y_align: Clutter.ActorAlign.CENTER});
            const sw = new St.Widget({style_class: 'noodle-switch', layout_manager: new Clutter.BinLayout(), y_align: Clutter.ActorAlign.CENTER});
            knob.x_align = Clutter.ActorAlign.START;
            sw.add_child(knob);
            top.add_child(sw);
            box.add_child(top);
            box.add_child(label(t.label, 'noodle-kind-name', {x_align: Clutter.ActorAlign.START}));
            const b = button(box, 'noodle-kind', () => run(t.action, t.arg), {toggle_mode: true});
            b.accessible_name = t.label;
            row.add_child(b);
            this.tiles[t.key] = {b, sw, knob, colour: C[t.colour]};
        });
        return grid;
    }

    // "Which city are you in?": a button each, two in a row
    _choices(list, pictures, run) {
        const grid = vbox('noodle-watch');
        let row = null;
        list.forEach((c, i) => {
            if (i % 2 === 0)
                grid.add_child(row = hbox('noodle-watch-row'));
            const box = hbox('noodle-choice-box');
            box.add_child(icon(pictures, 'pin', C.lilac, 18));
            box.add_child(label(c.label, 'noodle-btn-label'));
            row.add_child(button(box, 'noodle-kind noodle-choice', () => run(c.action, c.arg), {accessible_name: c.label}));
        });
        return grid;
    }

    // the day's prayer times, three in a row
    _times(list) {
        const grid = vbox('noodle-times');
        let row = null;
        list.forEach((t, i) => {
            if (i % 3 === 0)
                grid.add_child(row = hbox(''));
            const box = vbox('noodle-time');
            box.add_child(label(t.label, 'noodle-small', {x_align: Clutter.ActorAlign.START}));
            box.add_child(label(t.value, 'noodle-time-at', {x_align: Clutter.ActorAlign.START}));
            row.add_child(box);
        });
        return grid;
    }

    // what changes while the panel stays
    live(p) {
        if (this.big && p.big)
            this.big.text = p.big;
        if (this.sub && p.sub !== null)
            this.sub.text = p.sub;
        for (const t of p.tiles ?? []) {
            const {b, sw, knob, colour} = this.tiles[t.key];
            b.checked = t.on;
            sw.style = `background-color: ${t.on ? colour : '#6b5160'};`;
            knob.translation_x = t.on ? px(16) : 0;
        }
        // with animations off no line drains: the seconds are written instead
        this.left.visible = calm() && !!p.fuse?.seconds && !p.big;
        this.left.text = p.fuse?.seconds ? `${p.fuse.seconds} s` : '';
    }

    show(k, dx = 0, dy = 0) {
        this.actor.opacity = Math.round(M.clamp(k) * 255);
        this.actor.visible = k > .004;
        this.actor.translation_x = px(dx);
        this.actor.translation_y = px(dy);
    }
}

// ---- the panel on one monitor

const ends = {in: 'hold', grow: 'hold', turn: 'hold', out: 'none'};

export class PanelView {
    // m: a layoutManager monitor. home(): where he lives on it now, {edge, nx, area}. gone(): it went back in.
    constructor(m, pictures, {run, home, gone}) {
        this._pics = pictures;
        this._run = run;
        this._home = home;
        this._gone = gone;
        // Never takes a click itself (only sheet.hit does, and only that is tracked as chrome), and nothing on it shows
        // above the bar's edge: things come out from behind the bar.
        this.root = new St.Widget({reactive: false});
        Main.layoutManager.uiGroup.add_child(this.root);
        this.root.set_position(m.x, m.y);
        this.root.set_size(m.width, m.height);
        this.size = {x: 0, y: 0, w: m.width / scale(), h: m.height / scale()};
        this.sheet = new Sheet(this.root);
        Main.layoutManager.trackChrome(this.sheet.hit);
        this.actor = new Figure(pictures, this.root);
        // nobody waits for a landing: any click ends the entrance
        this.sheet.hit.connect('button-press-event', () => {
            if (this.mode === 'in')
                this._go('hold');
            return Clutter.EVENT_STOP;
        });
        this.frames = new Frames(this.root, () => this._frame());
        this.mode = 'none';
        this.p = this.hang = null;
    }

    _go(mode, t = 0) {
        this.mode = mode;
        this.t0 = Date.now() - t;
        this.frames.start();
        if (mode !== 'hold')
            this.actor.rest(false);
    }

    _place(kind) {
        const home = this._home();
        return {home, box: sizeOf(kind).place === 'middle' ? middleRect(kind, this.size) : hangRect(kind, home)};
    }

    // panel: core/surfaces.js picture().panel or null, hang: picture().hang or null, now: the App's clock.
    // still: no entrance (the screens changed under it).
    set(panel, hang, now, still = false) {
        const p = this.p;
        if (panel) {
            const fresh = !p || this.mode === 'out' || this.mode === 'none' || p.p.stage !== panel.stage;
            if (fresh || p.p.id !== panel.id) {
                const next = {p: panel, ...this._place(panel.kind)}, hung = !!this.hang;
                if (fresh) {
                    this.hang = null;
                    this._layer(panel);
                } else {
                    this.from = {box: this.shape ?? p.box, fig: this._stand(p), cast: p.p.cast, colour: this._ground(p.p), joined: this._joined(p.p)};
                    this._layer(panel, true);
                }
                this.p = next;
                this.actor.rest(false);
                this.actor.size(Math.max(sizeOf(panel.kind).fig, fresh ? 0 : this.from.fig.h));
                if (still)
                    this._go('hold');
                else if (fresh)
                    this._go('in', hung && !calm() && !panel.calm ? MOVES.flipMs - 20 : 0);
                else
                    this._go(['w', 'h'].every(k => Math.round(this.from.box[k]) === Math.round(next.box[k])) ? 'turn' : 'grow');
            } else {
                p.p = panel;
                this.layer.live(panel);
            }
            this.sheet.fuse(panel.fuse, now);
        } else if (p && this.mode !== 'out' && this.mode !== 'none') {
            this._go('out');
        }
        if (panel)
            return;
        if (hang && hang.id !== this.hangId) {
            this.hangId = hang.id;
            this.hang = {...hang, t0: Date.now(), ...this._place('due')};
            this.frames.start();
        } else if (!hang && this.hang && !this.hang.leaving) {
            // it has looked long enough, or what it waited for came
            const t = Date.now() - this.hang.t0;
            this.hang = {...this.hang, stay: false, leaving: true, t0: Date.now() - (this.hang.stay ? MOVES.peekHoldMs : Math.max(t, MOVES.peekHoldMs))};
            this.actor.rest(false);
            this.frames.start();
        }
    }

    _layer(p, keep = false) {
        this.old?.actor.destroy();
        this.old = keep ? this.layer : null;
        if (!keep)
            this.layer?.actor.destroy();
        this.layer = new Words(p, this._pics, this._run);
        this.layer.show(0);
        this.sheet.inner.add_child(this.layer.actor);
    }

    _drop() {
        this.layer?.actor.destroy();
        this.old?.actor.destroy();
        this.layer = this.old = this.p = this.shape = null;
        this.sheet.hide();
        this.sheet.fuse(null);
        this.actor.hide();
        this.mode = 'none';
    }

    // Everything away at once: the break screen draws it from here on. What it opens out of, or null.
    handOver() {
        const on = this.p && this.mode !== 'none' && this.mode !== 'out' && {
            rect: {...this.shape ?? this.p.box}, fig: this._stand(this.p), colour: this._ground(this.p.p), cast: this.p.p.cast,
        };
        this.hang = null;
        this._drop();
        this.frames.stop();
        return on || null;
    }

    _stand({p, box}) {
        return {x: box.nx, floor: box.floor, h: sizeOf(p.kind).fig};
    }

    _ground(p) {
        const {ground} = sizeOf(p.kind);
        return ground ? C[ground] : C.card;
    }

    _joined(p) {
        return sizeOf(p.kind).place === 'middle' ? 0 : 1;
    }

    _frame() {
        let busy = false;
        if (this.p && this.mode !== 'none')
            busy = this._panel(Date.now());
        // he hangs there once the panel is back in the bar, not while it folds
        if (this.hang && !this.p) {
            const {home, box, t0, stay, cast} = this.hang, h = sizeOf('due').fig, t = Date.now() - t0;
            this._clip(home.edge);
            this.actor.size(h);
            const f = M.peek(stay ? Math.min(t, MOVES.peek.lively.ms) : t, {x: box.nx, h, edge: home.edge}, {stay, reduced: calm()});
            if (stay)
                f.rot = 180;
            this.actor.set(f, cast);
            busy = true;
            if (stay && t >= MOVES.peek.lively.ms) {
                // the frames stop, he sways by himself
                this.actor.rest(true, {sway: 4});
                busy = false;
            } else if (f.done) {
                this.hang = null;
                this.actor.hide();
                busy = false;
            }
        }
        if (!busy)
            this.frames.stop();
    }

    _clip(edge) {
        this.root.set_clip(0, px(edge), px(this.size.w), px(this.size.h - edge));
    }

    // one frame. False when it can stop
    _panel(now) {
        const {p, box, home} = this.p, s = sizeOf(p.kind), t = now - this.t0, o = {calm: p.calm, reduced: calm()};
        const g = {...this._stand(this.p), edge: home.edge};
        const closed = M.closedRect({nx: box.nx, edge: home.edge});
        const stand = extra => ({x: g.x, y: g.floor, h: g.h, rot: 0, sx: 1, sy: 1, opacity: 1, act: 'stand', ...extra});
        const {layer, old} = this;
        let rect = box, opacity = 1, light = 1, fig = stand(), cast = p.cast, done = false, colour = this._ground(p), joined = this._joined(p);

        this._clip(joined || this.mode !== 'hold' ? home.edge : 0);
        switch (this.mode) {
        case 'in': {
            const f = M.pour(t, o);
            rect = o.reduced ? box : M.mixRect(closed, box, f.size);
            ({opacity, light, done} = f);
            fig = M.arrive(t, g, o);
            cast = fig.act === 'hang' ? 'hang' : cast;
            layer.show(f.words, 0, (1 - f.words) * 8);
            break;
        }
        case 'hold':
            old?.actor.destroy();
            this.old = null;
            layer.show(1);
            break;
        case 'grow': {
            const f = M.grow(t, o), from = this.from;
            rect = M.mixRect(from.box, box, f.k);
            joined = M.mix(from.joined, joined, M.clamp(f.k));
            colour = f.k < .5 ? from.colour : colour;
            fig = o.reduced ? stand() : M.glide(f.k, from.fig, g);
            cast = f.k > .5 ? cast : from.cast;
            layer.show(f.in, 0, (1 - f.in) * 8);
            old?.show(f.out);
            done = f.done;
            break;
        }
        case 'turn': {
            const f = M.turn(t, o);
            layer.show(f.in, f.inX);
            old?.show(f.out, f.outX);
            done = f.done;
            break;
        }
        case 'out': {
            const f = M.tuck(t, o);
            rect = o.reduced ? box : M.mixRect(closed, box, f.size);
            ({opacity, light, done} = f);
            fig = M.leave(t, g, o);
            layer.show(f.words);
            break;
        }
        }
        this.shape = rect;
        this.sheet.set(rect, {
            opacity, joined, colour, rim: (s.edge ?? 0) * light,
            light: {x: fig.x - rect.x, y: rect.h - PANEL.floor + 2, r: g.h * .85, colour: C[s.light ?? 'pasta'], k: light},
            clicks: this.mode !== 'out' && (p.buttons.length > 0 || !!p.tiles || !!p.choices),
        });
        this.actor.set(fig, cast);
        if (done) {
            const next = ends[this.mode];
            if (next === 'none') {
                this._drop();
                this._gone();
                this.hang = this.hang?.leaving ? null : this.hang && {...this.hang, t0: now};
                return !!this.hang;
            }
            this._go(next);
            return true;
        }
        if (this.mode !== 'hold')
            return true;
        // the picture at its own size again, once, and still until something happens
        this.actor.size(s.fig);
        this.actor.set(fig, cast);
        this.actor.rest(true);
        return false;
    }

    destroy() {
        this.frames.destroy();
        this.root.destroy();
    }
}

// ---- all of them, and the room

export class Panels {
    // actions: by name, as the picture's buttons name them. home(): the middle of his chip on the primary monitor in
    // stage px, or null. gone(): a panel went back into the bar.
    constructor(pictures, actions, {nx, gone}) {
        this._pics = pictures;
        this._nx = nx;
        this._gone = gone;
        this._run = (name, arg) => actions[name](arg);
        this._views = [];
        this._rooms = null;
        this._last = null;
        this._monitorsId = Main.layoutManager.connect('monitors-changed', () => this._again());
    }

    // His home on monitor m, in its own logical px.
    _home(m) {
        const lm = Main.layoutManager, s = scale(), primary = m.index === lm.primaryIndex;
        const bar = primary && !m.inFullscreen ? lm.panelBox : null;
        const nx = primary ? this._nx() : null;
        return {edge: bar ? Math.max(0, bar.y + bar.height - m.y) / s : 0, area: {x: 0, w: m.width / s}, nx: nx === null ? null : (nx - m.x) / s};
    }

    _view(m) {
        return this._views[m.index] ??= new PanelView(m, this._pics, {
            run: this._run, home: () => this._home(m), gone: () => m.index === Main.layoutManager.primaryIndex && this._gone(),
        });
    }

    // Called on every update with the picture from core/surfaces.js. While the break screen is up it has nothing to do.
    draw(p, still = false) {
        this._last = p;
        for (const m of Main.layoutManager.monitors) {
            const primary = m.index === Main.layoutManager.primaryIndex;
            const panel = p.panel && (p.panel.every || primary) ? p.panel : null, hang = primary ? p.hang : null;
            if (panel || hang || this._views[m.index])
                this._view(m).set(panel, hang, p.now, still);
        }
        this._room(p.dim, still);
        if (p.grey)
            this._drain(); // windows opened since the last tick lose their colour too
        else if (this._drained)
            this._undrain();
    }

    // The break starts: what was on each monitor, by index, and everything away.
    handOver() {
        return Main.layoutManager.monitors.map(m => this._views[m.index]?.handOver() ?? null);
    }

    _again() {
        for (const v of this._views)
            v?.destroy();
        this._views = [];
        this._noRoom();
        if (this._last)
            this.draw({...this._last, hang: null}, true);
    }

    // ---- the last call: the room dims, and its edges are warm and breathe

    _room(on, still) {
        if (!!this._rooms === !!on)
            return;
        const m = MOTION.room, mode = Clutter.AnimationMode[m.ease];
        if (!on) {
            const rooms = this._rooms;
            this._rooms = null;
            this._leaving = [...this._leaving ?? [], ...rooms];
            for (const r of rooms) {
                r.ease({opacity: 0, duration: m.inMs, mode, onStopped: () => {
                    // not in the list any more: destroy() already took care of it
                    const i = this._leaving.indexOf(r);
                    if (i >= 0) {
                        this._leaving.splice(i, 1);
                        r.destroy();
                    }
                }});
            }
            return;
        }
        this._rooms = Main.layoutManager.monitors.map(mon => {
            const room = new St.Widget({style_class: 'noodle-room', reactive: false});
            const edge = new St.DrawingArea({reactive: false});
            edge.connect('repaint', a => paintEdge(a));
            room.add_child(edge);
            Main.layoutManager.uiGroup.add_child(room);
            const under = this._views.find(Boolean)?.root;
            if (under)
                Main.layoutManager.uiGroup.set_child_below_sibling(room, under);
            for (const a of [room, edge])
                a.set_size(mon.width, mon.height);
            room.set_position(mon.x, mon.y);
            if (!still && animate()) {
                room.opacity = 0;
                room.ease({opacity: 255, duration: m.inMs, mode});
            }
            if (animate())
                edge.ease({opacity: Math.round(m.opacity * 255), duration: m.ms, mode, autoReverse: true, repeatCount: -1});
            return room;
        });
    }

    _noRoom() {
        const all = [...this._rooms ?? [], ...this._leaving ?? []];
        this._rooms = null;
        this._leaving = [];
        for (const r of all)
            r.destroy();
    }

    // The colour drains out of the windows, one by one. Noodle and his panel keep theirs.
    _drain() {
        this._drained = true;
        for (const w of global.get_window_actors()) {
            if (w.get_effect(DESAT))
                continue;
            w.add_effect_with_name(DESAT, new Clutter.DesaturateEffect({factor: 0}));
            const d = MOTION.drain;
            w.ease_property(`@effects.${DESAT}.factor`, d.factor, {duration: d.ms, mode: Clutter.AnimationMode[d.ease]});
        }
    }

    _undrain() {
        this._drained = false;
        for (const w of global.get_window_actors()) {
            w.remove_transition(`@effects.${DESAT}.factor`);
            w.remove_effect_by_name(DESAT);
        }
    }

    // Every word on every panel now, monitor by monitor, for the tests.
    texts() {
        return this._views.map(v => v?.layer ? wordsOn(v.layer.actor) : []);
    }

    destroy() {
        Main.layoutManager.disconnect(this._monitorsId);
        if (this._drained)
            this._undrain();
        this._noRoom();
        for (const v of this._views)
            v?.destroy();
        this._views = [];
        this._last = null;
    }
}

// Tomato light that comes in from every side. Drawn as nested rounded rings, so the corners blend instead of doubling
// up where two sides meet.
function paintEdge(area) {
    const cr = area.get_context(), [w, h] = area.get_surface_size();
    const reach = Math.min(w, h) * .16, steps = 36, step = reach / steps;
    const ring = (d, r) => {
        cr.newSubPath();
        cr.arc(w - d - r, d + r, r, -Math.PI / 2, 0);
        cr.arc(w - d - r, h - d - r, r, 0, Math.PI / 2);
        cr.arc(d + r, h - d - r, r, Math.PI / 2, Math.PI);
        cr.arc(d + r, d + r, r, Math.PI, Math.PI * 1.5);
        cr.closePath();
    };
    cr.setFillRule(Cairo.FillRule.EVEN_ODD);
    for (let k = 0; k < steps; k++) {
        const t = 1 - k / steps;
        ring(k * step, k * step);
        ring((k + 1) * step, (k + 1) * step);
        cr.setSourceRGBA(...rgb(C.tomato), .55 * t * t);
        cr.fill();
    }
    cr.$dispose();
}
