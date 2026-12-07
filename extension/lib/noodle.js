// Noodle as an actor. The poses are SVG files, swapped by changing a background image.
import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import St from 'gi://St';

import {MOTION} from '../core/motion.js';

// Each pose's width / height and which poses blink, written by tools/make_assets.py next to the SVGs.
const manifests = new Map();
function manifest(dir) {
    if (!manifests.has(dir)) {
        const [, bytes] = GLib.file_get_contents(`${dir}/manifest.json`);
        manifests.set(dir, JSON.parse(new TextDecoder().decode(bytes)));
    }
    return manifests.get(dir);
}

export class Noodle {
    constructor(assetsDir, pose, height, {blink = true, breathe = true} = {}) {
        this._dir = assetsDir;
        this._height = height;
        this._poses = manifest(assetsDir);
        this._blink = blink;
        this._breathe = breathe;
        this.actor = new St.Widget({style_class: 'noodle-art', y_align: Clutter.ActorAlign.END});
        this.actor.set_pivot_point(0.5, 1);
        this.actor.connect('destroy', () => this._stop());
        this.setPose(pose);
        if (blink)
            this._scheduleBlink();
    }

    get _animate() {
        return St.Settings.get().enable_animations;
    }

    // Width in pixels for the current pose, known without asking the theme (which needs a stage).
    get width() {
        return Math.round(this._height * (this._poses.ratio[this.pose] ?? 1));
    }

    _style(name) {
        // A blink frame has its pose's shape. Falling back to square made him 20% wider for every
        // blink, and the card around him jumped sideways with it.
        const w = Math.round(this._height * (this._poses.ratio[name.replace(/-blink$/, '')] ?? 1));
        return `background-image: url("${this._dir}/${name}.svg"); background-size: contain; width: ${w}px; height: ${this._height}px;`;
    }

    setPose(pose, height = null) {
        if (height)
            this._height = height;
        if (pose === this.pose && !height)
            return;
        this.pose = pose;
        this.actor.style = this._style(pose);
        this._startBreathing();
    }

    _startBreathing() {
        this.actor.remove_all_transitions();
        this.actor.set_scale(1, 1);
        this.actor.rotation_angle_z = 0;
        if (!this._breathe || !this._animate)
            return;
        const b = this.pose === 'knot' ? MOTION.breatheFast : MOTION.breathe;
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
            if (this._poses.blinks.includes(this.pose) && this.actor.mapped) {
                this.actor.style = this._style(`${this.pose}-blink`);
                this._openId = GLib.timeout_add(GLib.PRIORITY_LOW, shutMs, () => {
                    this.actor.style = this._style(this.pose);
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
