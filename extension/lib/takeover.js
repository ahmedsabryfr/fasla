// The break itself: every monitor covered for the length of the move break.
// The main screen gets the message, the countdown, water and the way out.
// Any other screen gets Noodle at full length and something to do with your body.
// Every word and number comes from the takeover in the core/surfaces.js picture.
import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {STEPS, slot} from '../core/cast.js';
import {MOTION} from '../core/motion.js';
import {Noodle} from './noodle.js';
import {button, hbox, label, text, vbox} from './ui.js';

export class Takeover {
    // t: the takeover from the picture
    constructor(pictures, actions, t) {
        this._pics = pictures;
        this._actions = actions;
        this.id = t.id;
        this._escMs = t.esc.holdMs;
        this._noodles = [];
        this._talls = [];   // Noodle doing the current step, one per stretch column

        this.root = new St.Widget({reactive: true, can_focus: true, style_class: 'noodle-take-root'});
        this.root.set_position(0, 0);
        this.root.set_size(global.stage.width, global.stage.height);

        const lm = Main.layoutManager;
        const others = lm.monitors.filter(m => m.index !== lm.primaryIndex);
        this._addPanel(lm.primaryMonitor, others.length === 0 ? 'both' : 'main', t);
        for (const m of others)
            this._addPanel(m, 'stretch', t);

        lm.addTopChrome(this.root);
        this._grab = Main.pushModal(this.root);
        this.root.connect('key-press-event', (_a, e) => this._onKey(e, true));
        this.root.connect('key-release-event', (_a, e) => this._onKey(e, false));

        if (St.Settings.get().enable_animations) {
            this.root.opacity = 0;
            this.root.ease({opacity: 255, duration: MOTION.takeoverIn.ms, mode: Clutter.AnimationMode[MOTION.takeoverIn.ease]});
        }
        this.update(t);
    }

    _noodle(pose, height, opts) {
        const n = new Noodle(this._pics, pose, height, opts);
        this._noodles.push(n);
        return n;
    }

    _addPanel(m, kind, t) {
        const panel = new St.Widget({
            style_class: `noodle-take noodle-take-${kind}`,
            layout_manager: new Clutter.BinLayout(),
        });
        panel.set_position(m.x, m.y);
        panel.set_size(m.width, m.height);
        this.root.add_child(panel);

        if (kind === 'main') {
            panel.add_child(this._buildMain(m, t));
        } else if (kind === 'stretch') {
            panel.add_child(this._buildStretch(m, t));
        } else {
            const row = hbox('noodle-take-split', {x_expand: true, y_expand: true});
            const main = this._buildMain({...m, width: m.width * 0.56}, t);
            main.x_expand = true;
            row.add_child(main);
            row.add_child(this._buildStretch({...m, width: m.width * 0.44}, t));
            panel.add_child(row);
        }
    }

    _buildMain(m, t) {
        const col = vbox('noodle-take-main', {
            x_align: Clutter.ActorAlign.CENTER, y_align: Clutter.ActorAlign.CENTER,
            x_expand: true, y_expand: true,
        });
        col.style = `width: ${Math.round(Math.min(900, m.width * 0.74))}px;`;

        col.add_child(label(t.kicker, `noodle-kicker ${t.hot ? 'noodle-kicker-hot' : 'noodle-kicker-mint'}`));
        col.add_child(text(t.title, t.shout ? 'noodle-take-shout' : 'noodle-take-title'));
        col.add_child(text(t.sub, 'noodle-take-sub'));

        // the countdown
        const clockRow = hbox('noodle-take-clockrow');
        const ring = new St.Widget({style_class: 'noodle-ring', layout_manager: new Clutter.BinLayout()});
        this._ringArt = new St.DrawingArea({x_expand: true, y_expand: true});
        this._ringArt.connect('repaint', a => this._paintRing(a));
        ring.add_child(this._ringArt);
        const ringText = vbox('', {x_align: Clutter.ActorAlign.CENTER, y_align: Clutter.ActorAlign.CENTER});
        this._clock = label('', 'noodle-take-clock', {x_align: Clutter.ActorAlign.CENTER});
        ringText.add_child(this._clock);
        ringText.add_child(label(t.clockCap, 'noodle-take-clockcap', {x_align: Clutter.ActorAlign.CENTER}));
        ring.add_child(ringText);
        clockRow.add_child(ring);

        const side = vbox('noodle-take-side', {y_align: Clutter.ActorAlign.CENTER});
        // water
        const water = hbox('noodle-water');
        water.add_child(button(t.water.button.label, 'noodle-go', () => this._actions[t.water.button.action]()));
        this._glasses = hbox('noodle-glasses', {y_align: Clutter.ActorAlign.CENTER});
        water.add_child(this._glasses);
        this._waterText = label('', 'noodle-take-watertext');
        water.add_child(this._waterText);
        side.add_child(water);
        side.add_child(label(t.water.line, 'noodle-dim'));

        // the way out. Esc held down, or the key itself pressed and held with a mouse or a finger.
        const esc = hbox('noodle-esc');
        const key = vbox('noodle-keycap', {y_align: Clutter.ActorAlign.CENTER});
        key.add_child(label(t.esc.key, 'noodle-keycap-text', {x_align: Clutter.ActorAlign.CENTER}));
        const track = new St.Widget({style_class: 'noodle-esc-track', layout_manager: new Clutter.BinLayout()});
        this._escFill = new St.Widget({style_class: 'noodle-esc-fill', x_expand: true, y_expand: true});
        this._escFill.set_pivot_point(0, 0.5);
        this._escFill.scale_x = 0;
        track.add_child(this._escFill);
        key.add_child(track);
        const keyBtn = new St.Button({
            style_class: 'noodle-keycap-btn', child: key, reactive: true, can_focus: false, track_hover: true,
            y_align: Clutter.ActorAlign.CENTER, accessible_name: t.esc.name,
        });
        keyBtn.connect('notify::pressed', b => b.pressed ? this._startEsc() : this._cancelEsc());
        esc.add_child(keyBtn);
        const escCol = vbox('noodle-esc-col', {y_align: Clutter.ActorAlign.CENTER});
        this._escText = text('', 'noodle-esc-text');
        escCol.add_child(this._escText);
        escCol.add_child(label(t.esc.mouse, 'noodle-dim'));
        esc.add_child(escCol);
        side.add_child(esc);
        clockRow.add_child(side);
        col.add_child(clockRow);

        // what you get for typing
        this._tease = hbox('noodle-tease');
        const tease = this._noodle(t.cast?.tease ?? 'tease', 62);
        this._tease.add_child(tease.actor);
        this._teaseText = text('', 'noodle-tease-text', {y_align: Clutter.ActorAlign.CENTER});
        this._tease.add_child(this._teaseText);
        this._tease.opacity = 0;
        col.add_child(this._tease);
        return col;
    }

    _buildStretch(m, t) {
        const portrait = m.height > m.width;
        const col = vbox('noodle-take-stretch', {
            x_align: Clutter.ActorAlign.CENTER, y_align: Clutter.ActorAlign.CENTER,
            x_expand: true, y_expand: true,
        });
        const colW = Math.round(Math.min(640, m.width * 0.8));
        col.style = `width: ${colW}px;`;

        const lines = t.stretch.lines;
        const top = hbox('noodle-stretch-top');
        const words = vbox('noodle-stretch-words', {y_align: Clutter.ActorAlign.START, x_expand: true});
        words.add_child(label(lines[0], 'noodle-stretch-line'));
        words.add_child(label(lines[1], 'noodle-stretch-line'));
        words.add_child(label(lines[2], 'noodle-stretch-line noodle-mint'));
        words.add_child(text(lines[3], 'noodle-take-sub'));
        top.add_child(words);
        // one slot for every step, at most 45% of the column wide, so the words keep their room as he moves
        const s = slot([...STEPS, 'takeover'], this._pics.look, Math.round(m.height * (portrait ? 0.36 : 0.46)), colW * 0.45);
        const tall = this._noodle(t.cast?.figure ?? 'takeover', s.height);
        this._talls.push(tall);
        tall.actor.x_align = Clutter.ActorAlign.CENTER;
        const stage = new St.Bin({child: tall.actor, width: s.width, y_align: Clutter.ActorAlign.START});
        top.add_child(stage);
        col.add_child(top);

        this._steps = [];
        const steps = vbox('noodle-steps');
        for (const s of t.stretch.steps) {
            const row = hbox('noodle-step');
            row.add_child(label(s.n, 'noodle-step-n'));
            row.add_child(label(s.text, 'noodle-step-text', {x_expand: true}));
            row.add_child(label(s.time, 'noodle-dim'));
            steps.add_child(row);
            this._steps.push(row);
        }
        col.add_child(steps);

        const tiles = hbox('noodle-tiles');
        for (const {big, cap} of t.stretch.tiles) {
            const tile = vbox('noodle-tile', {x_expand: true});
            tile.add_child(label(big, 'noodle-tile-big'));
            tile.add_child(label(cap, 'noodle-tile-cap'));
            tiles.add_child(tile);
        }
        col.add_child(tiles);
        return col;
    }

    // ---- live updates

    update(t) {
        this._left = t.left;
        this._clock.text = t.clock;
        this._ringArt.queue_repaint();
        this._escText.text = t.esc.text;

        const water = t.water.glasses.join();
        if (water !== this._water) {
            this._water = water;
            this._glasses.destroy_all_children();
            for (const full of t.water.glasses)
                this._glasses.add_child(new St.Widget({style_class: full ? 'noodle-glass noodle-glass-full' : 'noodle-glass'}));
            this._waterText.text = t.water.text;
        }

        if (t.tease && t.tease !== this._teased) {
            this._teased = t.tease;
            this._teaseText.text = t.tease;
            this._tease.ease({opacity: 255, duration: MOTION.tease.ms, mode: Clutter.AnimationMode[MOTION.tease.ease]});
        }

        // walk down the stretch list as the break goes on, Noodle doing the step
        for (const n of this._talls)
            n.setPose(t.cast?.figure ?? 'takeover');
        t.stretch.steps.forEach((s, i) => {
            const row = this._steps?.[i];
            if (!row)
                return;
            row.remove_style_class_name('noodle-step-on');
            row.remove_style_class_name('noodle-step-done');
            if (s.state)
                row.add_style_class_name(`noodle-step-${s.state}`);
        });
    }

    _paintRing(area) {
        const cr = area.get_context();
        const [w, h] = area.get_surface_size();
        const r = Math.min(w, h) / 2 - 12;
        cr.setLineWidth(14);
        cr.arc(w / 2, h / 2, r, 0, Math.PI * 2);
        cr.setSourceRGBA(0.1, 0.03, 0.08, 0.8);
        cr.stroke();
        const frac = this._left ?? 1;
        cr.setLineCap(1);
        cr.arc(w / 2, h / 2, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * frac);
        cr.setSourceRGB(0.494, 0.941, 0.769);
        cr.stroke();
        cr.$dispose();
    }

    // ---- keyboard: Esc held for 3 seconds leaves, anything else gets teased

    _onKey(event, pressed) {
        const sym = event.get_key_symbol();
        if (sym === Clutter.KEY_Escape) {
            if (pressed)
                this._startEsc();
            else
                this._cancelEsc();
            return Clutter.EVENT_STOP;
        }
        const modifier = sym >= Clutter.KEY_Shift_L && sym <= Clutter.KEY_Hyper_R;
        if (pressed && !modifier)
            this._actions.key(); // the picture comes back with a tease now and then
        return Clutter.EVENT_STOP;
    }

    _startEsc() {
        if (this._escId || this._closing)
            return;
        this._escFill.ease({scale_x: 1, duration: this._escMs, mode: Clutter.AnimationMode.LINEAR});
        this._escId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, this._escMs, () => {
            this._escId = 0;
            this._actions.leaveBreak();
            return GLib.SOURCE_REMOVE;
        });
    }

    _cancelEsc() {
        if (this._escId) {
            GLib.source_remove(this._escId);
            this._escId = 0;
        }
        this._escFill.remove_all_transitions();
        this._escFill.scale_x = 0;
    }

    // The break is over: give the keyboard back at once, then fade out instead of vanishing.
    close() {
        if (this._closing || this._destroyed)
            return;
        this._closing = true;
        this._cancelEsc();
        this._ungrab();
        if (!St.Settings.get().enable_animations) {
            this.destroy();
            return;
        }
        this.root.reactive = false;
        this.root.remove_all_transitions();
        this.root.ease({
            opacity: 0, duration: MOTION.takeoverOut.ms, mode: Clutter.AnimationMode[MOTION.takeoverOut.ease],
            onStopped: () => this.destroy(),
        });
    }

    _ungrab() {
        if (this._grab) {
            Main.popModal(this._grab);
            this._grab = null;
        }
    }

    destroy() {
        if (this._destroyed)
            return;
        this._destroyed = true;
        this._cancelEsc();
        this._ungrab();
        for (const n of this._noodles)
            n.destroy();
        this._noodles = [];
        this._talls = [];
        this.root.destroy();
    }
}
