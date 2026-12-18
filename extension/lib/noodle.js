// Noodle as an actor. The rig draws him (core/cast.js through lib/pictures.js); the picture is a background
// image, swapped when the moment changes. He breathes by scaling, and blinks by showing the same moment with
// his eyes shut for a moment.
import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import St from 'gi://St';

import {figure, stage} from '../core/cast.js';
import {MOTION} from '../core/motion.js';

export class Noodle {
    // pictures: a Pictures. key: a core/cast.js moment. height in pixels.
    // opts: blink, breathe, frame ('full' | 'bust', else by height), head (the bare top bar head, square)
    // tile: false keeps a bust off its rounded tile (when something covers its cut edge)
    // stage: a core/cast.js STAGES name instead of height and frame. He then stands centred in a slot of that
    // stage's width, the same for every moment that can appear there, so the layout around him does not move.
    constructor(pictures, key, height, {blink = true, breathe = true, frame, head = false, tile = true, stage: on = null} = {}) {
        this._pics = pictures;
        this._height = height;
        this._frame = frame;
        this._stage = on;
        this._head = head;
        this._tile = tile;
        this._blink = blink && !head;
        this._breathe = breathe && !head;
        this._shut = false;
        // _art shows the picture; actor is what a layout holds: _art itself, or the slot around it
        this._art = new St.Widget({style_class: 'noodle-art', y_align: Clutter.ActorAlign.END});
        this._art.set_pivot_point(0.5, 1);
        if (on) {
            this._art.x_align = Clutter.ActorAlign.CENTER;
            this.actor = new St.Widget({style_class: 'noodle-slot', layout_manager: new Clutter.BinLayout(), y_align: Clutter.ActorAlign.END});
            this.actor.add_child(this._art);
            this._fitStage();
        } else {
            this.actor = this._art;
        }
        this.actor.connect('destroy', () => this._stop());
        pictures.track(this);
        this.setPose(key);
        if (this._blink)
            this._scheduleBlink();
    }

    get _animate() {
        return St.Settings.get().enable_animations;
    }

    // Width in pixels for the current moment (the slot's, on a stage), known without asking the theme.
    get width() {
        return this._slotW ?? Math.round(this._height * (this._ratio ?? 1));
    }

    get height() {
        return this._height;
    }

    // On a stage: the height, frame and slot width for the look now (a hat makes the slot a little smaller).
    _fitStage() {
        const s = stage(this._stage, this._pics.look);
        this._height = s.height;
        this._frame = s.frame;
        this._slotW = s.width;
        this.actor.set_size(s.width, s.height);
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
        const tile = this._tile && this._fig?.frame === 'bust' ? 'background-color: rgba(18, 6, 14, 0.42); border-radius: 20px;' : '';
        const w = Math.round(this._height * (this._ratio ?? 1));
        this._art.style = `background-image: url("${path}"); background-size: contain; ${tile} width: ${w}px; height: ${this._height}px;`;
    }

    // The look changed: the pictures are new, and a stage's slot may be another size.
    redraw() {
        if (this._stage) {
            this._fitStage();
            this._fig = figure(this.pose, this._height, {frame: this._frame});
        }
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
        this._art.remove_all_transitions();
        this._art.set_scale(1, 1);
        this._art.rotation_angle_z = 0;
        // a bust in its tile stays still: the whole tile would breathe
        if (!this._breathe || !this._animate || this._fig?.frame === 'bust')
            return;
        const b = this._fig?.key === 'late' ? MOTION.breatheFast : MOTION.breathe;
        this._art.ease({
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
            if (this._fig?.blink && this._art.mapped && this._pics.has(this.pose, this._height, opts)) {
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
        const a = this._art;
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
