// Noodle as actors. The rig draws him (core/cast.js through lib/pictures.js) as a still picture; what moves is the
// actor it is shown on.
//   Head    the bare head in the top bar
//   Figure  the whole of him on the panel, in the menu and on the break screen. core/moves.js says where he is
import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import St from 'gi://St';

import {ACTOR, actorBox, castOf} from '../core/cast.js';
import {MOTION} from '../core/motion.js';
import {animate, px} from './ui.js';

const MODE = name => Clutter.AnimationMode[name];

export class Head {
    constructor(pictures, key, size) {
        this._pics = pictures;
        this._size = size;
        this.actor = new St.Widget({y_align: Clutter.ActorAlign.CENTER});
        this.actor.set_pivot_point(0.5, 1);
        this.actor.connect('destroy', () => pictures.untrack(this));
        pictures.track(this);
        this.setPose(key);
    }

    setPose(key) {
        if (key === this.pose)
            return;
        this.pose = key;
        this.redraw();
    }

    // also called by Pictures when the look changes
    redraw() {
        this.actor.style = `background-image: url("${this._pics.tray(this.pose)}"); background-size: contain; width: ${this._size}px; height: ${this._size}px;`;
    }

    // The posture reminder: one sway each way, standing a little taller, then still. About half a second.
    wiggle() {
        if (!animate())
            return;
        const {stepMs, ease, steps} = MOTION.wiggle;
        this.actor.remove_all_transitions();
        const step = i => {
            if (i === steps.length)
                return;
            const [angle, sy] = steps[i];
            this.actor.ease({rotation_angle_z: angle, scale_y: sy, duration: stepMs, mode: MODE(ease), onComplete: () => step(i + 1)});
        };
        step(0);
    }
}

export class Figure {
    // host: the actor he is put on. Every number is in logical px of that actor.
    constructor(pictures, host) {
        this._pics = pictures;
        // the body turns about his middle; the art on it is squashed and sized about the line under his feet
        this.body = new St.Widget({visible: false, reactive: false});
        this.art = new St.Widget({reactive: false});
        this.body.set_pivot_point(ACTOR.x / ACTOR.w, ACTOR.middle / ACTOR.h);
        this.art.set_pivot_point(ACTOR.x / ACTOR.w, ACTOR.floor / ACTOR.h);
        this.body.add_child(this.art);
        host.add_child(this.body);
        this._shut = false;
        this._blinkId = this._openId = 0;
        this.body.connect('destroy', () => this._stop());
        pictures.track(this);
    }

    hide() {
        this.body.visible = false;
        this.rest(false);
    }

    // The height his picture is made for. Everything smaller is that picture, scaled.
    size(h) {
        if (h === this._h)
            return;
        this._h = h;
        this._box = actorBox(h);
        this.body.set_size(px(this._box.w), px(this._box.h));
        this.art.set_size(px(this._box.w), px(this._box.h));
        this.redraw();
    }

    redraw() {
        if (!this.cast || !this._h)
            return;
        const path = this._pics.actor(this.cast, this._h, {air: this._air, blink: this._shut ? 1 : 0});
        this.art.style = `background-image: url("${path}"); background-size: contain;`;
    }

    // f: a frame of core/moves.js {x, y, h, rot, sx, sy, opacity}. cast: a core/cast.js moment. air: no shadow under him.
    set(f, cast, {air = f.act !== 'stand'} = {}) {
        if (f.opacity < .004 || f.h < 4) {
            this.hide();
            return;
        }
        if (cast !== this.cast || air !== this._air) {
            this.cast = cast;
            this._air = air;
            this._shut = false;
            this.redraw();
        }
        const b = this._box, k = f.h / this._h;
        this.body.visible = true;
        this.body.opacity = Math.round(Math.min(1, f.opacity) * 255);
        this.body.set_position(px(f.x - b.x), px(f.y - b.floor));
        this.body.rotation_angle_z = f.rot % 360;
        this.art.set_scale(k * f.sx, k * f.sy);
    }

    // Standing (or hanging) still: he breathes and blinks by himself, and the frames stop.
    rest(on, {sway = 0} = {}) {
        if (on === this._resting)
            return;
        this._resting = on;
        this.art.remove_all_transitions();
        this.body.remove_all_transitions();
        this._stopBlink();
        if (!on || !animate())
            return;
        const b = MOTION.breathe, loop = {autoReverse: true, repeatCount: -1};
        if (sway) {
            const mid = this.body.rotation_angle_z;
            this.body.rotation_angle_z = mid - sway;
            this.body.ease({rotation_angle_z: mid + sway, duration: 2800, mode: MODE('EASE_IN_OUT_SINE'), ...loop});
        } else {
            this.art.ease({scale_x: this.art.scale_x * (1 + (b.scaleX - 1) / 2), scale_y: this.art.scale_y * (1 + (b.scaleY - 1) / 2), duration: b.ms, mode: MODE(b.ease), ...loop});
        }
        if (castOf(this.cast).blink !== false) {
            this._pics.warm([[this.cast, this._h, {air: this._air, blink: 1}]]);
            this._blinkLater();
        }
    }

    _blinkLater() {
        const {everyMs, jitterMs, shutMs} = MOTION.blink;
        this._blinkId = GLib.timeout_add(GLib.PRIORITY_LOW, everyMs + Math.random() * jitterMs, () => {
            // only a blink already drawn: a blink never costs a drawing on the spot
            if (this.body.mapped && this._pics.has(this.cast, this._h, {air: this._air, blink: 1})) {
                this._shut = true;
                this.redraw();
                this._openId = GLib.timeout_add(GLib.PRIORITY_LOW, shutMs, () => {
                    this._openId = 0;
                    this._shut = false;
                    this.redraw();
                    return GLib.SOURCE_REMOVE;
                });
            }
            this._blinkLater();
            return GLib.SOURCE_REMOVE;
        });
    }

    _stopBlink() {
        for (const k of ['_blinkId', '_openId']) {
            if (this[k])
                GLib.source_remove(this[k]);
            this[k] = 0;
        }
        if (this._shut) {
            this._shut = false;
            this.redraw();
        }
    }

    _stop() {
        this._shut = false;
        this._stopBlink();
        this._pics.untrack(this);
    }
}
