// Noodle as an actor. The rig draws him (core/cast.js through lib/pictures.js); the picture is a background
// image, swapped when the moment changes. He breathes by scaling, and blinks by showing the same moment with
// his eyes shut for a moment.
import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import St from 'gi://St';

import {figure} from '../core/cast.js';
import {MOTION} from '../core/motion.js';

export class Noodle {
    // pictures: a Pictures. key: a core/cast.js moment. height in pixels.
    // opts: blink, breathe, frame ('full' | 'bust', else by height), head (the bare top bar head, square)
    // tile: false keeps a bust off its rounded tile (when something covers its cut edge)
    constructor(pictures, key, height, {blink = true, breathe = true, frame, head = false, tile = true} = {}) {
        this._pics = pictures;
        this._height = height;
        this._frame = frame;
        this._head = head;
        this._tile = tile;
        this._blink = blink && !head;
        this._breathe = breathe && !head;
        this._shut = false;
        this.actor = new St.Widget({style_class: 'noodle-art', y_align: Clutter.ActorAlign.END});
        this.actor.set_pivot_point(0.5, 1);
        this.actor.connect('destroy', () => this._stop());
        pictures.track(this);
        this.setPose(key);
        if (this._blink)
            this._scheduleBlink();
    }

    get _animate() {
        return St.Settings.get().enable_animations;
    }

    // Width in pixels for the current moment, known without asking the theme (which needs a stage).
    get width() {
        return Math.round(this._height * (this._ratio ?? 1));
    }

    get frame() {
        return this._fig?.frame;
    }

    _draw() {
        let path;
        if (this._head) {
            path = this._pics.tray(this.pose);
            this._ratio = 1;
        } else {
            const p = this._pics.figure(this.pose, this._height, {frame: this._frame, blink: this._shut ? 1 : 0});
            path = p.path;
            this._ratio = p.ratio;
        }
        // A bust sits in a rounded tile, so its cut edge reads as a frame.
        const tile = this._tile && this._fig?.frame === 'bust' ? 'background-color: rgba(18, 6, 14, 0.42); border-radius: 18px;' : '';
        this.actor.style = `background-image: url("${path}"); background-size: contain; ${tile} width: ${this.width}px; height: ${this._height}px;`;
    }

    redraw() {
        this._draw();
    }

    // key: a core/cast.js moment (an old pose name works too). height: a new height, if it changes.
    setPose(key, height = null) {
        if (height)
            this._height = height;
        if (key === this.pose && !height)
            return;
        this.pose = key;
        this._fig = this._head ? null : figure(key, this._height, {frame: this._frame});
        this._shut = false;
        this._draw();
        // the blink of this moment, drawn while nothing else is going on
        if (this._blink && this._fig?.blink)
            this._pics.warm([[key, this._height, {frame: this._frame, blink: 1}]]);
        this._startBreathing();
    }

    _startBreathing() {
        this.actor.remove_all_transitions();
        this.actor.set_scale(1, 1);
        this.actor.rotation_angle_z = 0;
        // a bust in its tile stays still: the whole tile would breathe
        if (!this._breathe || !this._animate || this._fig?.frame === 'bust')
            return;
        const b = this._fig?.key === 'late' ? MOTION.breatheFast : MOTION.breathe;
        this.actor.ease({
            scale_x: b.scaleX,
            scale_y: b.scaleY,
            duration: b.ms,
            mode: Clutter.AnimationMode[b.ease],
            autoReverse: true,
            repeatCount: -1,
        });
    }

    _scheduleBlink() {
        const {everyMs, jitterMs, shutMs} = MOTION.blink;
        this._blinkId = GLib.timeout_add(GLib.PRIORITY_LOW, everyMs + Math.random() * jitterMs, () => {
            // only a blink already drawn: a blink never costs a drawing on the spot
            const opts = {frame: this._frame, blink: 1};
            if (this._fig?.blink && this.actor.mapped && this._pics.has(this.pose, this._height, opts)) {
                this._shut = true;
                this._draw();
                this._openId = GLib.timeout_add(GLib.PRIORITY_LOW, shutMs, () => {
                    this._shut = false;
                    this._draw();
                    this._openId = 0;
                    return GLib.SOURCE_REMOVE;
                });
            }
            this._scheduleBlink();
            return GLib.SOURCE_REMOVE;
        });
    }

    // The posture reminder: one sway each way, standing a little taller, then still. About half a second.
    wiggle() {
        if (!this._animate)
            return;
        const a = this.actor;
        a.remove_all_transitions();
        a.set_scale(1, 1);
        const {stepMs, ease, steps} = MOTION.wiggle;
        const step = i => {
            if (i === steps.length) {
                this._startBreathing();
                return;
            }
            const [angle, sy] = steps[i];
            a.ease({
                rotation_angle_z: angle, scale_y: sy, duration: stepMs,
                mode: Clutter.AnimationMode[ease], onComplete: () => step(i + 1),
            });
        };
        step(0);
    }

    _stop() {
        this._pics.untrack(this);
        for (const k of ['_blinkId', '_openId']) {
            if (this[k])
                GLib.source_remove(this[k]);
            this[k] = 0;
        }
    }

    destroy() {
        this._stop();
        this.actor.destroy();
    }
}
