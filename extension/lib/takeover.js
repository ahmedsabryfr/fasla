// The break: the panel opens until it is the whole screen, Noodle in the middle doing the stretch, a ring round his
// feet that fills, one line of words under him. The monitor in use gets the buttons; the others follow in step,
// smaller, and a click on one brings the main one there.
// The buttons come with the mouse and go when it rests. Esc held for 3 seconds leaves. Typing is only teased.
// Every word and number comes from the take in the core/surfaces.js picture.
import Cairo from 'cairo';
import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {STEPS} from '../core/cast.js';
import {MOTION, MOVES} from '../core/motion.js';
import * as M from '../core/moves.js';
import {PALETTE as C} from '../core/palette.js';
import {stageLayout} from '../core/panels.js';
import {Figure} from './noodle.js';
import {Frames} from './panel.js';
import {animate, button, hbox, label, px, rgb, scale, setTitle, wordsOn} from './ui.js';

const RING_MS = 120; // the ring moves on this often
const ON = 240;      // the words come in this fast

// ---- one monitor

class Stage {
    constructor(take, m) {
        this._take = take;
        this.m = m;
        this.root = new St.Widget({reactive: true, clip_to_allocation: true});
        this.root.set_position(m.x, m.y);
        this.root.set_size(m.width, m.height);
        this.size = {w: m.width / scale(), h: m.height / scale()};

        this.bg = new St.Widget({reactive: false});
        this.light = new St.Widget({reactive: false});
        this.light.style = `background-image: url("${take.pics.light(C[take.colour], .34)}"); background-size: contain;`;
        this.ring = new St.DrawingArea({reactive: false});
        this.ring.connect('repaint', a => this._paintRing(a));
        for (const a of [this.bg, this.light, this.ring])
            this.root.add_child(a);
        this.actor = new Figure(take.pics, this.root);
        const line = cls => {
            const l = new St.Label({style_class: cls});
            this.root.add_child(l);
            return l;
        };
        this.top = line('noodle-take-top');
        this.title = line('noodle-take-title');
        this.sub = line('noodle-take-sub');
        this.words = [this.ring, this.top, this.title, this.sub];
        this.root.connect('button-press-event', () => {
            if (this.companion)
                take.moveTo(this.m.index);
            return Clutter.EVENT_STOP;
        });
    }

    layout(companion) {
        this.companion = companion;
        const L = this.L = stageLayout(this.size, companion);
        const put = (l, y, size) => {
            l.y = px(y);
            l.style = `font-size: ${size}px;`;
        };
        this.ring.set_position(px(L.x - L.ring.w / 2 - 4), px(L.ring.y - 4));
        this.ring.set_size(px(L.ring.w + 8), px(L.ring.h + 8));
        // St measures a line of text from the top of its box, which is a little higher than the letters
        put(this.top, L.top.y, L.top.size);
        put(this.title, L.title.y - L.title.size * .1, L.title.size);
        put(this.sub, L.sub.y, L.sub.size);
        this.actor.rest(false);
        this.actor.size(L.fig);
        this._step = null;
    }

    show(t) {
        const s = t.step, walk = s.clock !== null;
        this.step = s;
        this.ring.visible = s.ring !== null; // a prayer has no ring: nothing is being counted
        this.top.text = this.companion ? '' : t.clock;
        if (s.id !== this._step) {
            this._step = s.id;
            this.since = Date.now();
            this.sub.text = this.companion && !walk ? '' : walk ? `${s.title.join(' ')} ${this.companion ? '' : s.sub}` : s.sub;
            this.fresh = true;
        }
        // on the walk nobody is near the screen, so the time left is the big thing and the words go under it
        if (walk)
            this.title.text = s.clock;
        else if (this.fresh)
            setTitle(this.title, s.title, s.id === 'end' ? 'mint' : t.light, ' ');
        for (const l of [this.top, this.title, this.sub]) {
            const [, w] = l.get_preferred_width(-1);
            l.x = Math.round((this.m.width - w) / 2);
        }
        this.at = Date.now();
    }

    // How far round the ring is: it moves on between two states of the clock.
    share() {
        const s = this.step;
        return s.id === 'end' ? 1 : M.clamp(s.ring + (Date.now() - this.at) / 1000 / s.seconds);
    }

    _paintRing(area) {
        const cr = area.get_context(), s = scale();
        if (this.step && this.step.ring !== null) {
            const {w, h} = this.L.ring, k = w / 200;
            const ellipse = (a, b) => {
                cr.save();
                cr.translate(w / 2 + 4, h / 2 + 4);
                cr.scale((w - 12 * k) / 2, (h - 10 * k) / 2);
                cr.arc(0, 0, 1, a, b);
                cr.restore();
            };
            cr.scale(s, s);
            cr.setLineWidth(5 * k);
            ellipse(0, Math.PI * 2);
            cr.setSourceRGBA(...rgb(C.ink), .16);
            cr.stroke();
            const to = this.share();
            if (to > 0) {
                cr.setLineWidth(6 * k);
                cr.setLineCap(Cairo.LineCap.ROUND);
                ellipse(-Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * to);
                cr.setSourceRGB(...rgb(C[this.step.colour]));
                cr.stroke();
            }
        }
        cr.$dispose();
    }

    // k: 0 the panel it came out of, 1 the whole screen. z: 0 open, 1 shut again. on: the words. opacity: of all of it.
    frame(k, z, on, opacity, fig, cast, air) {
        const {w, h} = this.size, full = {x: 0, y: 0, w, h, r: 0}, L = this.L, f = this.from;
        const rect = z > 0 ? M.mixRect(full, this.homeRect, z) : M.mixRect(f.rect, full, k);
        const o = Math.round(M.clamp(opacity) * 255);
        this.root.opacity = o;
        this.bg.set_position(px(rect.x), px(rect.y));
        this.bg.set_size(Math.max(1, px(rect.w)), Math.max(1, px(rect.h)));
        const style = `background-color: ${k < .5 ? f.colour : C.stage}; border-radius: ${Math.round(Math.min(rect.r, rect.h / 2))}px;`;
        if (style !== this._style)
            this.bg.style = this._style = style;
        // see-through a little once it is open, as on the desktop
        this.bg.opacity = Math.round(M.mix(1, .95, k) * 255);
        const from = f.fig ?? {x: rect.x + rect.w / 2, floor: rect.y + rect.h, h: 20};
        const r = M.mix(from.h * .85, h * .62, k), x = M.mix(from.x, L.x, k), y = M.mix(from.floor, L.floor, k);
        this.light.set_position(px(x - r), px(y - r * .8));
        this.light.set_size(px(2 * r), px(1.6 * r));
        this.light.set_clip(px(rect.x - x + r), px(rect.y - y + r * .8), px(rect.w), px(rect.h));
        this.light.opacity = Math.round((1 - z) * 255);
        for (const a of this.words) {
            a.opacity = Math.round(on * 255);
            if (a !== this.ring && a !== this.top)
                a.translation_y = px((1 - on) * 10);
        }
        this.actor.set(fig, cast, {air});
    }
}

// ---- the break

export class Takeover {
    // t: the take from the picture. from: what was on each monitor (Panels.handOver). home(): his chip, {edge, nx} in
    // logical px of the primary monitor.
    constructor(pictures, actions, t, {from, home, shut}) {
        this.pics = pictures;
        this._actions = actions;
        this._home = home;
        this._onShut = shut;
        this.id = t.id;
        this._t = t;
        this.colour = t.light;
        this.at = global.display.get_current_monitor();

        this.root = new St.Widget({reactive: true, can_focus: true, name: 'faslaBreak'});
        Main.layoutManager.addTopChrome(this.root);
        this.frames = new Frames(this.root, () => this._frame());
        this._build(from);
        this._grab = Main.pushModal(this.root);
        this.root.connect('key-press-event', (_a, e) => this._onKey(e, true));
        this.root.connect('key-release-event', (_a, e) => this._onKey(e, false));
        this.root.connect('captured-event', (_a, e) => {
            if (e.type() === Clutter.EventType.MOTION)
                this._moved(e);
            return Clutter.EVENT_PROPAGATE;
        });
        this._monitorsId = Main.layoutManager.connect('monitors-changed', () => this._again());
        this._ringId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, RING_MS, () => {
            for (const s of this.stages)
                s.ring.queue_repaint();
            return GLib.SOURCE_CONTINUE;
        });
        // the stretches to come, drawn while he does the first
        const L = this._main.L;
        pictures.warm((t.prayer ? [] : [...STEPS, 'done']).map(key => [key, L.fig, {air: false, blink: 0}]));
        this.t0 = Date.now();
        this.update(t);
        this.frames.start();
    }

    _build(from) {
        const lm = Main.layoutManager;
        this.root.set_position(0, 0);
        this.root.set_size(global.stage.width, global.stage.height);
        if (!lm.monitors[this.at])
            this.at = lm.primaryIndex;
        this.stages = lm.monitors.map(m => {
            const s = new Stage(this, m), {w, h} = s.size;
            const below = {x: w / 2 - 20, y: h, w: 40, h: 0, r: 8};
            s.primary = m.index === lm.primaryIndex;
            s.homeRect = s.primary ? M.closedRect({...this._home()}) : below;
            s.from = from?.[m.index] ?? {rect: s.homeRect, fig: null, colour: C.stage, cast: null};
            s.layout(m.index !== this.at);
            this.root.add_child(s.root);
            return s;
        });

        // the buttons, along the bottom of the main one
        this.dock = hbox('noodle-dock', {reactive: true, opacity: this._t.prayer ? 255 : 0});
        this.tease = label('', 'noodle-tease', {opacity: 0});
        this.root.add_child(this.tease);
        this.root.add_child(this.dock);
        this._dockKey = '';
    }

    get _main() {
        return this.stages.find(s => !s.companion);
    }

    _again() {
        this._letGo();
        for (const s of this.stages)
            s.root.destroy();
        this.dock.destroy();
        this.tease.destroy();
        this._build(null);
        this.t0 = 0; // open already
        this.update(this._t);
        this.frames.start();
    }

    // A click on another monitor: the main one goes there.
    moveTo(i) {
        if (this._closing)
            return;
        this._letGo();
        this.at = i;
        this._dockKey = '';
        for (const s of this.stages) {
            s.layout(s.m.index !== i);
            s.show(this._t);
        }
        this.update(this._t);
        this._awake();
        this.frames.start();
    }

    update(t) {
        if (!t || this._closing)
            return;
        this._t = t;
        for (const s of this.stages) {
            s.show(t);
            if (s.fresh) {
                s.fresh = false;
                s.actor.rest(false);
                this.frames.start();
            }
        }
        if (t.tease !== this._teased) {
            this._teased = t.tease;
            this.tease.text = t.tease ?? '';
            this.tease.ease({opacity: t.tease ? 255 : 0, duration: MOTION.tease.ms, mode: Clutter.AnimationMode[MOTION.tease.ease]});
        }
        this._drawDock(t);
        this._layoutDock();
    }

    // ---- the buttons

    _drawDock(t) {
        const key = JSON.stringify(t.dock.map(b => ({...b, value: null})));
        if (key !== this._dockKey) {
            this._dockKey = key;
            this._letGo();
            this.dock.destroy_all_children();
            this._values = {};
            for (const b of t.dock)
                this.dock.add_child(this._dockButton(b));
            this.dock.add_child(label(t.esc.text, 'noodle-dock-hint'));
        }
        for (const b of t.dock) {
            if (this._values[b.id])
                this._values[b.id].text = b.value ?? '';
        }
    }

    _dockButton(b) {
        const stack = new St.Widget({layout_manager: new Clutter.BinLayout()}), box = hbox('noodle-dock-label');
        let fill = null;
        if (b.holdMs) {
            fill = new St.Widget({style_class: 'noodle-hold', x_expand: true, y_expand: true});
            fill.set_pivot_point(0, .5);
            fill.scale_x = 0;
            stack.add_child(fill);
            this._fill = fill;
            fill.connect('destroy', () => {
                this._fill = null;
            });
        }
        box.add_child(label(b.label, 'noodle-btn-label'));
        if (b.value)
            box.add_child(this._values[b.id] = label(b.value, 'noodle-dock-value'));
        stack.add_child(box);
        const el = button(stack, b.style === 'lilac' ? 'noodle-dock-btn noodle-dock-lilac' : 'noodle-dock-btn', b.holdMs ? null : () => this._actions[b.action]());
        el.accessible_name = b.name ?? b.label;
        if (b.holdMs)
            el.connect('notify::pressed', () => el.pressed ? this._press(b.holdMs) : this._letGo());
        return el;
    }

    _layoutDock() {
        const {m, size} = this._main, [, w] = this.dock.get_preferred_width(-1), [, h] = this.dock.get_preferred_height(w);
        const y = m.y + m.height - px(size.h * .032) - h;
        this.dock.set_position(Math.round(m.x + (m.width - w) / 2), Math.round(y));
        const [, tw] = this.tease.get_preferred_width(-1);
        // in the place of the line under the title, which goes for as long: a low screen has no room for both
        this.tease.set_position(Math.round(m.x + (m.width - tw) / 2), Math.round(m.y + px(this._main.L.sub.y - 6)));
        for (const s of this.stages)
            s.sub.visible = s.companion || !this._teased;
    }

    // The mouse brings the buttons, and they go when it rests.
    _moved(e) {
        const [x, y] = e.get_coords();
        if (this._seen && (this._seen[0] !== x || this._seen[1] !== y))
            this._awake();
        this._seen = [x, y];
    }

    _awake() {
        // while a prayer waits for an answer the buttons stay
        if (this._closing || this._t.prayer)
            return;
        const show = on => this.dock.ease({opacity: on ? 255 : 0, duration: MOTION.dock.ms, mode: Clutter.AnimationMode[MOTION.dock.ease]});
        if (!this._restId)
            show(true);
        else
            GLib.source_remove(this._restId);
        this._restId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, MOTION.dock.restMs, () => {
            const focus = global.stage.key_focus;
            if (this._escId || this.dock.hover || (focus && focus !== this.root && this.dock.contains(focus)))
                return GLib.SOURCE_CONTINUE;
            this._restId = 0;
            show(false);
            return GLib.SOURCE_REMOVE;
        });
    }

    // ---- keyboard: Esc held for 3 seconds leaves, Tab goes through the buttons, anything else gets teased

    _onKey(event, pressed) {
        const sym = event.get_key_symbol();
        if (sym === Clutter.KEY_Escape) {
            if (pressed)
                this._press(this._t.esc.holdMs);
            else
                this._letGo();
            return Clutter.EVENT_STOP;
        }
        if (sym === Clutter.KEY_Tab || sym === Clutter.KEY_ISO_Left_Tab) {
            if (pressed) {
                this._awake();
                const focus = global.stage.key_focus;
                this.dock.navigate_focus(focus && this.dock.contains(focus) ? focus : null,
                    sym === Clutter.KEY_Tab ? St.DirectionType.TAB_FORWARD : St.DirectionType.TAB_BACKWARD, true);
            }
            return Clutter.EVENT_STOP;
        }
        const modifier = sym >= Clutter.KEY_Shift_L && sym <= Clutter.KEY_Hyper_R;
        if (pressed && !modifier)
            this._actions.key(); // the picture comes back with a tease now and then
        return Clutter.EVENT_STOP;
    }

    // The button or Esc, held.
    _press(ms) {
        if (this._escId || this._closing || !ms)
            return;
        this._awake();
        // with animations off it fills at once, so it says "keep holding" by being full
        this._fill?.ease({scale_x: 1, duration: ms, mode: Clutter.AnimationMode.LINEAR});
        this._escId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, ms, () => {
            this._escId = 0;
            this._actions.leaveBreak();
            return GLib.SOURCE_REMOVE;
        });
    }

    _letGo() {
        if (this._escId)
            GLib.source_remove(this._escId);
        this._escId = 0;
        if (this._fill) {
            this._fill.remove_all_transitions();
            this._fill.scale_x = 0;
        }
    }

    // ---- frames, only while something moves

    _frame() {
        const now = Date.now(), calm = !animate(), t = now - this.t0, opening = calm ? MOVES.reducedMs : MOVES.open.ms;
        const k = calm ? 1 : M.open(t), z = this.shutT && !calm ? 1 - M.shut(now - this.shutT) : 0;
        const out = this.shutT ? 1 - M.at(now - this.shutT, 0, 120) : 1;
        const all = calm ? M.at(t, 0, MOVES.reducedMs) * (this.shutT ? 1 - M.at(now - this.shutT, 0, MOVES.reducedMs) : 1) : 1;
        let moving = t < opening + ON;
        for (const s of this.stages) {
            const L = s.L, to = {x: L.x, floor: L.floor, h: L.fig}, step = s.step.cast;
            const since = now - Math.max(s.since, this.t0 + (calm ? 0 : MOVES.open.ms) - 80);
            const on = k < 1 ? 0 : M.at(since, 0, ON) * out;
            moving ||= since < ON;
            const still = {x: L.x, y: L.floor, h: L.fig, rot: 0, sx: 1, sy: 1, opacity: 1, act: 'stand'};
            if (this.shutT && !calm) {
                const edge = s.primary ? this._home().edge : s.size.h;
                const fig = M.leave(now - this.shutT, {x: L.x, floor: L.floor, h: L.fig, edge, home: s.primary ? 'bar' : 'pill', tox: s.primary ? s.homeRect.x + 29 : L.x});
                s.frame(k, z, on, all, fig, step, true);
            } else if (k < 1) {
                const f = s.from.fig ?? {x: s.from.rect.x + s.from.rect.w / 2, floor: s.from.rect.y + s.from.rect.h, h: 20};
                s.frame(k, z, on, all, {...M.glide(k, f, to, 24), opacity: s.from.fig ? 1 : k}, k < .5 && s.from.cast ? s.from.cast : this._t.prayer ? step : 'step-stand', true);
            } else {
                s.frame(1, z, on, all, still, step, false);
            }
        }
        if (this.shutT) {
            this.dock.opacity = Math.min(this.dock.opacity, Math.round(out * 255));
            this.tease.opacity = Math.min(this.tease.opacity, Math.round(out * 255));
            if (now - this.shutT >= (calm ? MOVES.reducedMs : MOVES.shut.ms))
                this._over();
            return;
        }
        if (!moving) {
            this.frames.stop();
            for (const s of this.stages)
                s.actor.rest(true);
        }
    }

    // The break is over: give the keyboard back at once, then go back into the bar.
    close() {
        if (this._closing || this._destroyed)
            return;
        this._closing = true;
        this._letGo();
        this._ungrab();
        this.root.reactive = false;
        for (const s of this.stages) {
            s.root.reactive = false;
            s.actor.rest(false);
        }
        this.dock.remove_all_transitions();
        this.shutT = Date.now();
        this.frames.start();
    }

    // the end of it, after the frame that is being drawn
    _over() {
        this.frames.stop();
        this.root.hide();
        this._overId = GLib.idle_add(GLib.PRIORITY_DEFAULT, () => {
            this._overId = 0;
            this.destroy();
            this._onShut();
            return GLib.SOURCE_REMOVE;
        });
    }

    _ungrab() {
        if (this._grab)
            Main.popModal(this._grab);
        this._grab = null;
    }

    // Every word on it, for the tests: the main monitor's first.
    texts() {
        return [...this.stages].sort((a, b) => a.companion - b.companion).map(s => wordsOn(s.root)).concat([wordsOn(this.dock), wordsOn(this.tease)]);
    }

    destroy() {
        if (this._destroyed)
            return;
        this._destroyed = this._closing = true;
        this._letGo();
        this._ungrab();
        Main.layoutManager.disconnect(this._monitorsId);
        for (const k of ['_ringId', '_restId', '_overId']) {
            if (this[k])
                GLib.source_remove(this[k]);
            this[k] = 0;
        }
        this.frames.destroy();
        this.root.destroy();
    }
}
