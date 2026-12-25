// The one panel (design: "One stage"). A window makes a PanelView, tells it what core/surfaces.js says should be up and
// where (placement.js spot()), and it plays the moves in core/moves.js: Peek, Pour, Hold, Grow, Turn, Tuck. The panel
// moves inside its window; the window itself is opened once at its final size.
import {PALETTE as C} from '../core/palette.js';
import {MOVES} from '../core/motion.js';
import * as M from '../core/moves.js';
import {PANEL, sizeOf} from '../core/panels.js';
import {act, now as clock} from './bridge.js';
import {Actor, calmMotion, idle} from './actor.js';
import {currentLook, h} from './dom.js';
import {icon} from './icons.js';

export const rgba = (hex, a) => `rgba(${[1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)).join(', ')}, ${a.toFixed(3)})`;
const show = (el, o, tf = '') => {
    el.style.opacity = o.toFixed(3);
    el.style.transform = tf;
    el.style.visibility = o < .004 ? 'hidden' : 'visible';
};

// ---- the panel's own shape: its colour, the curves that join it to the bar, the rim, the light on his floor

export class Sheet {
    constructor(host) {
        this.light = h('i', {class: 'sheet-light'});
        this.fuse = h('i', {class: 'sheet-fuse'}, h('b'));
        this.inner = h('div', {class: 'sheet-in'}, this.light, this.fuse);
        this.bg = h('div', {class: 'sheet-bg'});
        this.edge = h('div', {class: 'sheet-edge'});
        this.el = h('div', {class: 'sheet'}, this.bg, this.edge, this.inner);
        host.append(this.el);
    }

    // r: {x, y, w, h, r}. joined 0..1: square at the top and curved into the bar. colour, alpha. rim: [colour, 0..1].
    // light: {x, y, r, colour, k}. fuse: {share, colour} or null.
    set(r, {opacity = 1, joined = 1, colour = C.card, alpha = 1, rim = null, light = null, fuse = null, loose = false} = {}) {
        const e = this.el.style;
        if (opacity < .004 || r.w < 1 || r.h < 1) {
            e.visibility = 'hidden';
            return;
        }
        e.visibility = 'visible';
        e.opacity = opacity.toFixed(3);
        e.transform = `translate(${r.x.toFixed(2)}px, ${r.y.toFixed(2)}px)`;
        e.width = `${r.w.toFixed(2)}px`;
        e.height = `${r.h.toFixed(2)}px`;
        const R = Math.min(r.r, r.h / 2), top = R * (1 - joined), corners = `${top}px ${top}px ${R}px ${R}px`;
        const bg = rgba(colour, alpha);
        e.setProperty('--sheet', bg);
        e.setProperty('--fillet', `${(Math.min(PANEL.fillet, r.h / 2) * joined).toFixed(1)}px`);
        this.bg.style.borderRadius = this.inner.style.borderRadius = this.edge.style.borderRadius = corners;
        this.bg.style.background = bg;
        this.el.classList.toggle('loose', loose);
        this.edge.style.display = rim && rim[1] > .004 ? 'block' : 'none';
        if (rim) {
            this.edge.style.borderColor = rgba(rim[0], rim[1]);
            this.edge.style.borderTopColor = rgba(rim[0], rim[1] * (1 - joined));
        }
        this.light.style.display = light ? 'block' : 'none';
        if (light) {
            const q = light.r;
            Object.assign(this.light.style, {
                left: `${light.x - q}px`, top: `${light.y - q * .8}px`, width: `${2 * q}px`, height: `${1.6 * q}px`,
                background: `radial-gradient(closest-side, ${rgba(light.colour, .34 * light.k)}, ${rgba(light.colour, 0)})`,
            });
        }
        this.fuse.style.display = fuse ? 'block' : 'none';
        if (fuse) {
            this.fuse.firstChild.style.width = `${100 * fuse.share}%`;
            this.fuse.firstChild.style.background = fuse.colour;
        }
    }
}

// ---- the words, one layer per panel. Its size is fixed, so nothing re-flows while the panel grows

const DOTS = d => d && h('em', {'aria-hidden': 'true'}, Array.from({length: d.total}, (_, i) => h('i', {class: i < d.left ? '' : 'used'})));
const BUTTON = {go: 'b-go', soft: 'b-soft', mint: 'b-go b-mint', lilac: 'b-go b-lilac'};

export function pill(b, run = act) {
    return h('button', {class: `b ${BUTTON[b.style] ?? 'b-soft'}`, 'aria-label': b.name, 'data-action': b.action, disabled: b.enabled === false,
        onclick: () => run(b.action, b.arg)}, b.icon && icon(b.icon), h('span', {text: b.label}), DOTS(b.dots));
}

// A title: \n breaks a line; a list has its last part in colour.
export function title(t, cls = '') {
    return Array.isArray(t) ? h('div', {class: `t1 ${cls}`}, `${t[0]} `, h('em', {text: t[1]})) : h('div', {class: `t1 ${cls}`, text: t});
}

function words(p) {
    const s = sizeOf(p.kind), [left, top, width] = s.text;
    const live = {};
    const el = h('div', {class: `words w-${p.kind}`, style: `left:${left}px;top:${top}px;width:${width}px`},
        p.kicker && h('div', {class: `kick ${p.tone === 'lilac' ? 'lilac' : ''}`, text: p.kicker}),
        title(p.title, `${s.size ?? ''} ${p.tone ?? ''} ${['mint', 'lilac'].includes(s.light) ? s.light : ''}`),
        p.sub !== null && (live.sub = h('div', {class: 't2', text: p.sub})),
        p.big && (live.big = h('div', {class: 'count', text: p.big})),
        p.notes && h('ul', {class: 'notes'}, p.notes.map(n => h('li', {text: n}))),
        p.tiles && h('div', {class: 'watch'}, p.tiles.map(t => (live[t.key] = h('button', {class: 'kind', role: 'switch', 'aria-checked': t.on, 'aria-label': t.label,
            style: `--on:${C[t.colour]}`, onclick: () => act(t.action, t.arg)}, icon(t.icon), h('i', {class: 'sw'}, h('i')), h('strong', {text: t.label}))))),
        p.choices && h('div', {class: 'watch'}, p.choices.map(c => h('button', {class: 'kind choice', 'data-action': c.action, onclick: () => act(c.action, c.arg)},
            icon('pin'), h('strong', {text: c.label})))),
        p.times && h('div', {class: 'times'}, p.times.map(t => h('span', {}, h('small', {text: t.label}), h('b', {text: t.value})))),
        (p.buttons.length > 0 || p.link) && h('div', {class: 'bs'}, p.buttons.map(b => pill(b)),
            p.link && h('button', {class: 'lk', text: p.link.label, 'aria-label': p.link.name, 'data-action': p.link.action, onclick: () => act(p.link.action)})),
        live.left = h('div', {class: 'left-over', hidden: true}));
    return {el, live, id: p.id};
}

// ---- the view

const ends = {in: 'hold', grow: 'hold', turn: 'hold', wait: 'hold', out: 'none'};

export class PanelView {
    // gone(): called when everything it showed has left
    constructor(host, {gone = () => {}} = {}) {
        this.host = host;
        this.sheet = new Sheet(host);
        this.actor = new Actor(host);
        this.mode = 'none';
        this.p = this.hang = null;
        this.layer = this.old = null;
        this.gone = gone;
        this._tick = () => this._frame();
        // nobody waits for a landing: any click ends the entrance
        host.addEventListener('pointerdown', () => {
            if (this.mode === 'in')
                this._go('hold');
        });
    }

    _go(mode, t = 0) {
        this.mode = mode;
        this.t0 = performance.now() - t;
        this._wake();
    }

    _wake() {
        if (!this.raf)
            this.raf = requestAnimationFrame(this._tick);
    }

    // panel: core/surfaces.js picture().panel or null. hang: picture().hang or null. at: placement.js spot() in this
    // window's own px ({panel, home}), for the panel or for him hanging.
    // how: 'wait' (another window is bringing it here: appear when it arrives), or null.
    set(panel, hang, at, how = null) {
        const p = this.p;
        this.live = panel;
        if (panel) {
            const next = {p: panel, box: at.panel, home: at.home};
            if (!p || this.mode === 'out' || this.mode === 'none' || p.p.stage !== panel.stage) {
                const hung = !!this.hang;
                this.hang = null;
                this._layer(panel);
                this.p = next;
                this.cast0 = performance.now();
                if (how === 'wait')
                    this._go('wait');
                else
                    this._go('in', hung && !calmMotion() && !panel.calm ? MOVES.flipMs - 20 : 0);
            } else if (p.p.id !== panel.id) {
                this.from = {box: this._box(), fig: this._stand(p), cast: p.p.cast};
                this._layer(panel, true);
                this.p = next;
                this.cast0 = performance.now();
                const same = ['w', 'h'].every(k => Math.round(this.from.box[k]) === Math.round(next.box[k]));
                this._go(how === 'wait' ? 'wait' : same ? 'turn' : 'grow');
            } else {
                this.p = next;
                this._live(panel);
            }
        } else if (p && this.mode !== 'out' && this.mode !== 'none' && how !== 'freeze') {
            this._go('out');
        } else if (p && how === 'freeze' && this.mode !== 'freeze') {
            this._go('freeze');
        }
        if (!panel) {
            if (hang && hang.id !== this.hangId) {
                this.hangId = hang.id;
                this.hang = {...hang, t0: performance.now(), at};
            } else if (hang && this.hang)
                this.hang.at = at;
            else if (!hang && this.hang && !this.hang.leaving)
                this.hang = {...this.hang, stay: false, leaving: true, t0: performance.now() - (this.hang.stay ? MOVES.peekHoldMs : Math.max(performance.now() - this.hang.t0, MOVES.peekHoldMs))};
        }
        this._wake();
    }

    // Everything away at once: another window draws it from here on.
    clear() {
        this.p = this.hang = null;
        this._drop();
        this.sheet.set({x: 0, y: 0, w: 0, h: 0, r: 0});
        this.actor.hide();
        this.mode = 'none';
    }

    _drop() {
        this.layer?.el.remove();
        this.old?.el.remove();
        this.layer = this.old = null;
    }

    _layer(p, keep = false) {
        this.old?.el.remove();
        this.old = keep ? this.layer : null;
        if (!keep)
            this.layer?.el.remove();
        if (this.old)
            this.old.el.inert = true;
        this.layer = words(p);
        this.sheet.inner.append(this.layer.el);
        this._live(p);
    }

    // what changes while the panel stays
    _live(p) {
        const l = this.layer.live;
        if (l.big && p.big)
            l.big.textContent = p.big;
        if (l.sub && p.sub !== null)
            l.sub.textContent = p.sub;
        for (const t of p.tiles ?? [])
            l[t.key].setAttribute('aria-checked', t.on);
        // with reduced motion no line drains: the seconds are written instead
        l.left.hidden = !(calmMotion() && p.fuse?.seconds && !p.big);
        l.left.textContent = p.fuse?.seconds ? `${p.fuse.seconds} s` : '';
    }

    _stand({p, box}) {
        return {x: box.nx, floor: box.floor, h: sizeOf(p.kind).fig};
    }

    _box() {
        return this.shape ?? this.p.box;
    }

    _fuse(p) {
        if (!p.fuse || (calmMotion() && p.fuse.until))
            return null;
        const f = p.fuse;
        // between two states the line drains by itself
        const share = f.until ? M.clamp((f.until - clock()) / (f.until - f.from)) : f.share;
        return {share, colour: C[f.colour]};
    }

    _frame() {
        this.raf = 0;
        const now = performance.now(), look = currentLook();
        let busy = false;
        if (this.p && this.mode !== 'none')
            busy = this._panel(now, look);
        // he hangs there once the panel is back home, not while it folds
        if (this.hang && !this.p) {
            const {home, panel} = this.hang.at;
            const g = {x: panel.nx, h: sizeOf('due').fig, edge: home.edge, home: home.home};
            const f = M.peek(now - this.hang.t0, g, {stay: this.hang.stay, reduced: calmMotion()});
            this.actor.set(f, this.hang.cast, look, {blink: idle(now).blink, ground: 0});
            busy = true;
            if (f.done) {
                this.hang = null;
                this.actor.hide();
                busy = false;
            }
        }
        if (busy)
            this._wake();
        else if (!this.p && !this.hang)
            this.gone();
    }

    _panel(now, look) {
        const {p, box, home} = this.p, s = sizeOf(p.kind), t = now - this.t0, o = {calm: p.calm, reduced: calmMotion()};
        const middle = s.place === 'middle', edgeY = home.edge;
        const closed = M.closedRect({nx: box.nx, edge: edgeY, home: home.home});
        const g = {...this._stand(this.p), edge: edgeY, home: home.home};
        const stand = extra => ({x: g.x, y: g.floor, h: g.h, rot: 0, sx: 1, sy: 1, opacity: 1, act: 'stand', ...extra});
        const playing = now - this.cast0;
        let rect = box, opacity = 1, light = 1, fig = stand(), ms = playing, cast = p.cast, done = false, joined = home.joined && !middle ? 1 : 0, ground = 1, blink = idle(now).blink;
        const wordsAt = (k, y = (1 - k) * 8) => show(this.layer.el, k, `translateY(${y.toFixed(1)}px)`);

        switch (this.mode) {
        case 'in': {
            const f = M.pour(t, o);
            rect = o.reduced ? box : M.mixRect(closed, box, f.size);
            opacity = f.opacity;
            light = f.light;
            fig = M.arrive(t, g, o);
            wordsAt(f.words);
            if (fig.act !== 'stand') {
                ground = 0;
                ms = null;
                cast = fig.act === 'hang' ? 'hang' : cast;
            } else if (!p.calm && t < MOVES.landMs + 420) {
                ms = null;
            }
            done = f.done;
            break;
        }
        case 'hold':
            wordsAt(1, 0);
            if (this.old) {
                this.old.el.remove();
                this.old = null;
            }
            fig = stand({sy: idle(now).sy});
            break;
        case 'wait': // the glow window brings it here
            opacity = 0;
            wordsAt(0);
            fig = stand({opacity: 0});
            done = t >= growMs(o) + 30;
            break;
        case 'grow': {
            const f = M.grow(t, o), from = this.from;
            rect = M.mixRect(from.box, box, f.k);
            fig = o.reduced ? stand() : M.glide(f.k, from.fig, g);
            // the still pose while he is off the ground
            ms = null;
            cast = f.k > .5 ? cast : from.cast;
            ground = 1 - Math.sin(M.clamp(f.k) * Math.PI);
            wordsAt(f.in);
            this.old && show(this.old.el, f.out);
            done = f.done;
            break;
        }
        case 'turn': {
            const f = M.turn(t, o);
            show(this.layer.el, f.in, `translateX(${f.inX.toFixed(1)}px)`);
            this.old && show(this.old.el, f.out, `translateX(${f.outX.toFixed(1)}px)`);
            done = f.done;
            break;
        }
        case 'freeze': // the break screen is opening over it
            wordsAt(1 - M.at(t, 0, 120), 0);
            break;
        case 'out': {
            const f = M.tuck(t, o);
            rect = o.reduced ? box : M.mixRect(closed, box, f.size);
            opacity = f.opacity;
            light = f.light;
            fig = M.leave(t, g, o);
            ground = f.size;
            ms = null;
            wordsAt(f.words, 0);
            done = f.done;
            break;
        }
        }
        this.shape = rect;
        const tint = s.light ? C[s.light] : C.pasta;
        this.sheet.set(rect, {
            opacity, joined, loose: home.home === 'pill' && !middle, colour: s.ground ? C[s.ground] : C.card,
            rim: s.edge ? [C.tomato, s.edge * light] : null,
            light: {x: fig.x - rect.x, y: rect.h - PANEL.floor + 2, r: g.h * .85, colour: tint, k: light},
            fuse: this._fuse(this.live ?? p),
        });
        if (fig.opacity > 0)
            this.actor.set(fig, cast, look, {ms, blink, ground});
        else
            this.actor.hide();
        if (done) {
            const next = ends[this.mode];
            if (next === 'none') {
                this.p = null;
                this.shape = null;
                this._drop();
                this.sheet.set({x: 0, y: 0, w: 0, h: 0, r: 0});
                this.actor.hide();
                this.mode = 'none';
                this.hang = this.hang?.leaving ? null : this.hang && {...this.hang, t0: now};
                return !!this.hang;
            }
            this._go(next);
        }
        return true;
    }
}

export const growMs = ({calm = false, reduced = false} = {}) => (reduced ? MOVES.reducedMs : MOVES.grow[calm ? 'calm' : 'lively'].ms) * 1.06;
export const tuckTime = calm => M.tuckMs({calm, reduced: calmMotion()});

// placement.js answers in px of the monitor; a window draws in its own.
export function local({panel, home, win}) {
    return {
        panel: {...panel, x: panel.x - win.x, y: panel.y - win.y, nx: panel.nx - win.x, floor: panel.floor - win.y},
        home: {...home, edge: home.edge - win.y, nx: home.nx === null ? null : home.nx - win.x},
    };
}
