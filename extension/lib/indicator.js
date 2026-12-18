// Noodle in the top bar, and the popover that hangs from him.
// What he shows comes from the picture core/surfaces.js makes, so every desktop draws the same Noodle.
import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import GObject from 'gi://GObject';
import Pango from 'gi://Pango';
import St from 'gi://St';

import * as PanelMenu from 'resource:///org/gnome/shell/ui/panelMenu.js';
import * as PopupMenu from 'resource:///org/gnome/shell/ui/popupMenu.js';

import {MOTION} from '../core/motion.js';
import {Noodle} from './noodle.js';
import {button, hbox, label, spacer, text, vbox} from './ui.js';

const STATES = ['fresh', 'warn', 'due', 'late', 'held', 'brk', 'eye'];
// the popover's rows and footer buttons, by the icon core/surfaces.js names (first name the theme has wins)
const ICONS = {
    snooze: ['alarm-symbolic'], skip: ['media-skip-forward-symbolic'], hold: ['audio-headphones-symbolic'],
    pause: ['weather-clear-night-symbolic'], stats: ['utilities-system-monitor-symbolic'], settings: ['emblem-system-symbolic'],
    look: ['preferences-desktop-appearance-symbolic', 'applications-graphics-symbolic'],
    update: ['software-update-available-symbolic', 'emblem-synchronizing-symbolic'],
};
const icon = (name, style_class) => new St.Icon({gicon: new Gio.ThemedIcon({names: ICONS[name]}), style_class});
const OFF_OPACITY = 115; // a footer button that does nothing yet

export const Indicator = GObject.registerClass(
class NoodleIndicator extends PanelMenu.Button {
    _init(pictures, actions) {
        super._init(1.0, 'Noodle');
        this._pics = pictures;
        this._actions = actions;
        this._cls = null;
        this._wiggled = 0;

        this._box = hbox('noodle-ind');
        // always the bare head, 20 px in the bar's 24 px slot
        this._mini = new Noodle(pictures, 'fresh', 20, {head: true});
        this._mini.actor.y_align = Clutter.ActorAlign.CENTER;
        this._text = label('', 'noodle-ind-text');
        this._box.add_child(this._mini.actor);
        this._box.add_child(this._text);
        // a small mint dot while a newer version waits (the popover has the row)
        this._dot = new St.Widget({style_class: 'noodle-ind-dot', y_align: Clutter.ActorAlign.CENTER, visible: false});
        this._box.add_child(this._dot);
        this.add_child(this._box);

        this._buildPopover();
        this.menu.connect('open-state-changed', (_m, open) => {
            if (open && this._last)
                this._fillPopover(this._last.popover);
        });
    }

    // p: the picture from core/surfaces.js. Draws p.bar, and p.popover while it is open.
    update(p) {
        this._last = p;
        const b = p.bar;
        // the posture reminder: a new id starts the wiggle, and he stands up straight for it
        if (b.wiggle && b.wiggle !== this._wiggled) {
            this._wiggled = b.wiggle;
            this._mini.setPose('straighten');
            this._mini.wiggle();
        }
        this._mini.setPose(b.cast);
        this._text.text = b.text;
        this._dot.visible = !!b.dot;

        // What a screen reader says for the button: the popover headline, in words.
        if (b.spoken !== this.accessible_name)
            this.accessible_name = b.spoken;

        const cls = b.cls;
        if (cls !== this._cls) {
            for (const c of STATES)
                this._box.remove_style_class_name(`noodle-ind-${c}`);
            this._box.add_style_class_name(`noodle-ind-${cls}`);
            this._cls = cls;
            this._box.remove_all_transitions();
            this._box.opacity = 255;
            if ((cls === 'warn' || cls === 'late') && St.Settings.get().enable_animations) {
                const p = MOTION.pulse;
                this._box.ease({
                    opacity: Math.round(p.opacity * 255), duration: p[cls],
                    mode: Clutter.AnimationMode[p.ease], autoReverse: true, repeatCount: -1,
                });
            }
            this._text.min_width_set = this._text.natural_width_set = false;
        }
        // A countdown that changes every second keeps its widest width, so the bar item (and an
        // open popover hanging from it) does not shift a pixel or two as the digits change.
        // Measured on the text itself, since the label's own size is what gets pinned here.
        if (cls === 'eye' || cls === 'brk') {
            const [, w] = this._text.clutter_text.get_preferred_width(-1);
            if (!this._text.min_width_set || w > this._text.min_width)
                this._text.min_width = this._text.natural_width = w;
        }
        if (this.menu.isOpen)
            this._fillPopover(p.popover);
    }

    _buildPopover() {
        this.menu.box.add_style_class_name('noodle-pop');
        const item = new PopupMenu.PopupBaseMenuItem({reactive: false, can_focus: false, style_class: 'noodle-pop-item'});
        const root = vbox('noodle-pop-root', {x_expand: true});
        item.add_child(root);
        this.menu.addMenuItem(item);

        // Noodle, whole, on a small lit stage, and the headline beside him, level with his feet
        const head = hbox('noodle-pop-head');
        this._big = new Noodle(this._pics, 'fresh', 0, {stage: 'popover'});
        this._big.actor.set({x_align: Clutter.ActorAlign.CENTER, y_align: Clutter.ActorAlign.END});
        const stage = new St.Widget({style_class: 'noodle-stage', layout_manager: new Clutter.BinLayout(), y_align: Clutter.ActorAlign.END});
        // The floor: a rounded panel under his feet, his head rising above it. Its height is set in pixels: a
        // widget with nothing in it has no size of its own to fill a slot with.
        this._floor = new St.Widget({style_class: 'noodle-stage-floor', x_align: Clutter.ActorAlign.FILL, y_align: Clutter.ActorAlign.END});
        this._fitFloor();
        stage.add_child(this._floor);
        stage.add_child(this._big.actor);
        head.add_child(stage);
        const col = vbox('noodle-pop-headcol', {x_expand: true, y_align: Clutter.ActorAlign.END});
        this._kicker = text('', 'noodle-kicker'); // wraps: the column beside the stage is narrow
        this._title = text('', 'noodle-pop-title');
        this._quip = text('', 'noodle-pop-quip');
        col.add_child(this._kicker);
        col.add_child(this._title);
        col.add_child(this._quip);
        head.add_child(col);
        root.add_child(head);

        // the cycle
        this._cycle = vbox('noodle-cycle-box');
        this._bar = new St.DrawingArea({style_class: 'noodle-cycle', x_expand: true});
        this._bar.connect('repaint', a => this._paintCycle(a));
        this._cycle.add_child(this._bar);
        const labels = hbox('noodle-cycle-labels');
        this._barLeft = label('', 'noodle-dim');
        this._barRight = label('', 'noodle-dim');
        labels.add_child(this._barLeft);
        labels.add_child(spacer());
        labels.add_child(this._barRight);
        this._cycle.add_child(labels);
        root.add_child(this._cycle);

        // today. Every tile has the same two rows, so the captions line up.
        this._tiles = hbox('noodle-tiles');
        root.add_child(this._tiles);

        // the main action
        this._go = button('', 'noodle-go', () => this._act('startBreak'), {x_expand: true});
        root.add_child(this._go);

        // the rows, made on the first fill: which and in what order is the picture's call
        this._rows = vbox('noodle-rows');
        root.add_child(this._rows);

        // the footer: Stats, Make him yours, Settings
        // Each button as wide as its words, the room left shared out: equal thirds would cut "Make him yours".
        this._foot = hbox('noodle-foot', {x_expand: true});
        root.add_child(this._foot);
    }

    // The floor starts 34 px below the top of his slot (core/cast.js STAGES.popover), as in the proposal.
    _fitFloor() {
        // Size and top margin are both set, so the floor lands under his feet whatever the bin's alignment does.
        this._floor.margin_top = 34;
        this._floor.set_size(Math.max(116, this._big.width), Math.max(0, this._big.height - 34));
    }

    _act(name, arg) {
        this.menu.close();
        this._actions[name](arg);
    }

    _buildTiles(tiles) {
        this._tile = {};
        for (const t of tiles) {
            const box = vbox('noodle-tile', {x_expand: true});
            const top = hbox('noodle-tile-top');
            const big = label('', 'noodle-tile-big');
            top.add_child(big);
            if (t.button) {
                const plus = button(t.button.label, 'noodle-chip-btn noodle-chip-small', () => this._actions[t.button.action](),
                    {y_align: Clutter.ActorAlign.CENTER});
                plus.accessible_name = t.button.name;
                top.add_child(spacer());
                top.add_child(plus);
            }
            box.add_child(top);
            const cap = label('', 'noodle-tile-cap');
            box.add_child(cap);
            this._tiles.add_child(box);
            this._tile[t.id] = {big, cap};
        }
    }

    _buildRows(rows) {
        this._row = {};
        for (const r of rows) {
            const box = hbox('noodle-row-box', {x_expand: true, x_align: Clutter.ActorAlign.FILL});
            box.add_child(icon(r.icon, 'noodle-row-icon'));
            const t = label('', 'noodle-row-title');
            box.add_child(t);
            box.add_child(spacer());
            const hint = label('', 'noodle-dim');
            box.add_child(hint);
            const made = {t, hint, data: r};
            if (r.chips) {
                // a row of its own buttons, not one big one
                box.style_class = 'noodle-row noodle-row-box noodle-row-static';
                made.chips = r.chips.map((c, i) => {
                    const b = button(c.label, 'noodle-chip-btn', () => {
                        const now = made.data.chips[i];
                        this._act(now.action, now.arg);
                    });
                    box.add_child(b);
                    return b;
                });
                made.b = box;
            } else {
                made.b = button(box, 'noodle-row', () => this._act(made.data.action, made.data.arg), {x_expand: true});
            }
            this._rows.add_child(made.b);
            this._row[r.id] = made;
        }
    }

    _buildFoot(foot) {
        this._footBtn = {};
        for (const f of foot) {
            const box = hbox('noodle-fb-box', {x_align: Clutter.ActorAlign.CENTER});
            box.add_child(icon(f.icon, 'noodle-fb-icon'));
            const t = label('', 'noodle-fb-title');
            t.clutter_text.ellipsize = Pango.EllipsizeMode.NONE;
            box.add_child(t);
            const made = {t, data: f};
            made.b = button(box, 'noodle-fb', () => made.data.enabled && this._act(made.data.action), {x_expand: true});
            this._foot.add_child(made.b);
            this._footBtn[f.id] = made;
        }
    }

    _fillPopover(pop) {
        this._big.setPose(pop.cast);
        this._fitFloor(); // a new look can change his slot
        this._quip.text = pop.quip;
        this._kicker.text = pop.kicker;
        this._title.text = pop.title;

        this._progress = pop.cycle.progress;
        this._cycleView = pop.cycle;
        this._cycle.visible = pop.cycle.visible;
        this._bar.queue_repaint();
        this._barLeft.text = pop.cycle.left;
        this._barRight.text = pop.cycle.right;

        if (!this._tile)
            this._buildTiles(pop.tiles);
        this._tiles.visible = pop.tilesVisible;
        for (const t of pop.tiles) {
            this._tile[t.id].big.text = t.big;
            this._tile[t.id].cap.text = t.cap;
        }

        this._go.visible = pop.go.visible;
        this._go.label = pop.go.label;

        if (!this._row)
            this._buildRows(pop.rows);
        for (const r of pop.rows) {
            const made = this._row[r.id];
            made.data = r;
            made.b.visible = r.visible;
            made.t.text = r.title;
            made.hint.text = r.hint;
            if (made.chips) {
                r.chips.forEach((c, i) => {
                    made.chips[i].label = c.label;
                    made.chips[i].accessible_name = c.name;
                    made.chips[i].visible = c.visible;
                });
                made.b.opacity = r.dim ? 150 : 255;
            } else {
                made.b.accessible_name = r.title;
            }
        }

        if (!this._footBtn)
            this._buildFoot(pop.foot);
        for (const f of pop.foot) {
            const made = this._footBtn[f.id];
            made.data = f;
            made.t.text = f.title;
            made.b.accessible_name = f.name;
            made.b.reactive = made.b.can_focus = f.enabled;
            made.b.opacity = f.enabled ? 255 : OFF_OPACITY;
        }
    }

    _paintCycle(area) {
        const cr = area.get_context();
        const [w, h] = area.get_surface_size();
        const c = this._cycleView;
        if (!c) {
            cr.$dispose();
            return;
        }
        const r = 7, y = h / 2 - r, bw = w;
        const pill = (x0, x1, yy, rr) => {
            cr.newSubPath();
            cr.arc(x0 + rr, yy + rr, rr, Math.PI / 2, Math.PI * 1.5);
            cr.arc(x1 - rr, yy + rr, rr, Math.PI * 1.5, Math.PI / 2);
            cr.closePath();
        };
        // track
        pill(0, bw, y, r);
        cr.setSourceRGBA(0.1, 0.03, 0.08, 0.75);
        cr.fill();
        // the move break at the end, mint
        const mx = bw * c.move;
        cr.save();
        pill(0, bw, y, r);
        cr.clip();
        cr.rectangle(mx, y, bw - mx, r * 2);
        cr.setSourceRGBA(0.494, 0.941, 0.769, 0.55);
        cr.fill();
        cr.restore();
        // progress, pasta
        const px = Math.max(r * 2, bw * (this._progress ?? 0));
        pill(0, px, y, r);
        cr.setSourceRGB(1, 0.788, 0.361);
        cr.fill();
        // eye breaks
        for (const at of c.eyes) {
            const ex = bw * at;
            const done = ex <= px;
            cr.arc(ex, h / 2, 5.5, 0, Math.PI * 2);
            cr.setSourceRGB(...(done ? [0.29, 0.1, 0.08] : [0.56, 0.84, 1]));
            cr.fill();
            cr.arc(ex, h / 2, 2.6, 0, Math.PI * 2);
            cr.setSourceRGB(...(done ? [1, 0.788, 0.361] : [0.14, 0.07, 0.12]));
            cr.fill();
        }
        cr.$dispose();
    }

    destroy() {
        this._mini.destroy();
        this._big.destroy();
        super.destroy();
    }
});
