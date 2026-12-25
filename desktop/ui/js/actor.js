// Noodle where he moves: on the panel, in the menu, on the break screen. core/moves.js says where he is on every
// frame; this draws him there, still (core/cast.js drawActor) or playing an act (core/acting/, CAST[].anim).
import {ACTOR, actorBox, actorKey, castOf, drawActor, lookKey, rigLook} from '../core/cast.js';
import {ALL_ANIMS} from '../core/acting/takeover-anims.js';
import {compile, durationOf, frameAt} from '../core/acting/motion.js';
import {MOTION} from '../core/motion.js';
import * as Rig from '../core/noodle/index.js';
import {h} from './dom.js';

const STEP = 40;          // an act is drawn 25 times a second; the body's own move is smooth in between
const acts = new Map();   // name -> {c, ms}
const pictures = new Map();
const KEEP = 320;
let ids = 0;

export const calmMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

function act(name) {
    if (!acts.has(name)) {
        const c = compile(ALL_ANIMS[name]);
        acts.set(name, {c, ms: durationOf(c)});
    }
    return acts.get(name);
}

function picture(key, draw) {
    let hit = pictures.get(key);
    if (!hit) {
        hit = draw();
        if (pictures.size > KEEP)
            pictures.clear();
        pictures.set(key, hit);
    }
    return hit;
}

// A breath and a blink, from the time alone: what he does while he holds a pose.
export const idle = t => ({sy: calmMotion() ? 1 : 1 + Math.sin(t / MOTION.breathe.ms * Math.PI) * .009, blink: t % 3300 > 3300 - MOTION.blink.shutMs});

export class Actor {
    constructor(host) {
        this.el = h('div', {class: 'actor', 'aria-hidden': 'true'}, h('i', {class: 'actor-shadow'}), h('div', {class: 'actor-body'}));
        [this.shadow, this.body] = this.el.children;
        this.key = '';
        host.append(this.el);
    }

    hide() {
        this.el.style.visibility = 'hidden';
    }

    // f: a frame of core/moves.js {x, y, h, rot, sx, sy, opacity}. cast: a core/cast.js moment. ms: how long he has been
    // playing its act, or null to stand still. ground: his shadow on the floor, 0 to 1.
    set(f, cast, look, {ms = null, blink = false, ground = 1} = {}) {
        const e = this.el.style;
        if (f.opacity < .004 || f.h < 4) {
            this.hide();
            return;
        }
        const b = actorBox(f.h), s = b.scale;
        e.visibility = 'visible';
        e.opacity = f.opacity.toFixed(3);
        e.width = `${b.w}px`;
        e.height = `${b.h}px`;
        e.transform = `translate(${(f.x - b.x).toFixed(2)}px, ${(f.y - b.floor).toFixed(2)}px)`;

        const name = ms === null || calmMotion() ? null : castOf(cast).anim;
        // the size of the lines does not follow a figure that is growing: one drawing for small, one for big
        const size = f.h <= 170 ? 160 : 260;
        let key, hit;
        if (name) {
            const a = act(name), n = Math.floor((ms % a.ms) / STEP);
            key = `${name}|${n}|${size}|${lookKey(look)}`;
            hit = picture(key, () => {
                const L = rigLook(look), fr = frameAt(a.c, n * STEP, {face: L.face});
                const o = {...fr.opts, noGround: true, viewBox: ACTOR.viewBox, idp: 'QQ_', ...size < 200 ? {lod: 'small'} : {}};
                return {svg: Rig.render(fr.pose, L, o), move: fr.body};
            });
        } else {
            const o = {air: true, blink: blink ? 1 : 0};
            key = actorKey(cast, look, size, o);
            hit = picture(key, () => ({svg: drawActor(cast, look, size, {...o, idp: 'QQ_'}), move: null}));
        }
        if (key !== this.key) {
            this.key = key;
            // gradients are found by id, so every copy on a page needs its own
            this.body.innerHTML = hit.svg.replaceAll('QQ_', `a${ids++ % 99999}_`);
            this.el.dataset.cast = cast;
        }
        const m = hit.move ?? {tx: 0, ty: 0, rot: 0, sx: 1, sy: 1};
        // turned about his middle, squashed about his feet
        this.body.style.transform = `translate(${b.x + m.tx * s}px, ${m.ty * s}px) translateY(${b.middle}px) rotate(${f.rot}deg) translateY(${b.floor - b.middle}px) ` +
            `rotate(${m.rot}deg) scale(${(f.sx * m.sx).toFixed(4)}, ${(f.sy * m.sy).toFixed(4)}) translate(${-b.x}px, ${-b.floor}px)`;
        const upright = Math.abs(((f.rot % 360) + 540) % 360 - 180) < 20;
        this.shadow.style.opacity = upright ? (ground * Math.max(0, 1 + m.ty / 60)).toFixed(2) : '0';
    }
}
