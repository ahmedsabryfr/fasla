// Everything that appears over your work short of the takeover:
// the nudge, the nag, the pressure level, the eye break toast and the one-liners.
// What shows and when comes from the picture core/surfaces.js makes; this file only draws it.
import Cairo from 'cairo';
import Clutter from 'gi://Clutter';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {toastStage} from '../core/cast.js';
import {MOTION} from '../core/motion.js';
import {Noodle} from './noodle.js';
import {button, hbox, label, text, vbox} from './ui.js';

const DESAT = 'noodle-desaturate';
const GLOW = 120; // how far the pressure glow reaches in from each edge, in pixels

const animate = () => St.Settings.get().enable_animations;

export class Cards {
    constructor(pictures, actions) {
        this._pics = pictures;
        this._actions = actions;
        this._actors = [];     // everything owned by the alert on screen (nag or pressure)
        this._alertId = null;
        this._card = null;     // the nudge or the toast on screen: {id, root, ...}
        this._fading = new Set(); // on their way out, destroyed when the fade ends or on disable
        this._discardId = 0;   // after-paint handler that destroys actors removed before their first layout
    }

    // ---- placement

    _panelBottom(monitor) {
        const box = Main.layoutManager.panelBox;
        return monitor.index === Main.layoutManager.primaryIndex ? box.y + box.height : monitor.y;
    }

    _add(actor, {tracked = true} = {}) {
        if (tracked)
            Main.layoutManager.addTopChrome(actor);
        else
            Main.layoutManager.uiGroup.add_child(actor);
        this._actors.push(actor);
        return actor;
    }

    _size(actor) {
        const [, w] = actor.get_preferred_width(-1);
        const [, h] = actor.get_preferred_height(w);
        return [w, h];
    }

    // The x of the indicator's middle on the primary monitor, or null before it has been laid out.
    _anchorCenter(anchor) {
        if (!anchor || anchor.width === 0)
            return null;
        const [ax] = anchor.get_transformed_position();
        return ax + anchor.width / 2;
    }

    _underIndicator(actor, anchor) {
        const m = Main.layoutManager.primaryMonitor;
        const [w] = this._size(actor);
        let right = m.x + m.width - 12;
        const cx = this._anchorCenter(anchor);
        if (cx !== null)
            right = Math.min(right, cx + anchor.width / 2 + 30);
        actor.set_position(Math.max(m.x + 12, Math.round(right - w)), this._panelBottom(m));
    }

    // One easing curve drives both properties, so it must not overshoot (core/motion.js).
    _dropIn(actor, m = MOTION.cardIn) {
        if (!animate())
            return;
        actor.opacity = 0;
        actor.translation_y = m.fromY;
        actor.ease({opacity: 255, translation_y: 0, duration: m.ms, mode: Clutter.AnimationMode[m.ease]});
    }

    // Leaves with a short fade instead of blinking out.
    _fadeAway(actor) {
        if (!animate() || !actor.mapped) {
            this._discard(actor);
            return;
        }
        this._fading.add(actor);
        actor.remove_all_transitions();
        actor.reactive = false;
        actor.ease({
            opacity: 0, translation_y: MOTION.cardOut.toY, duration: MOTION.cardOut.ms, mode: Clutter.AnimationMode[MOTION.cardOut.ease],
            onStopped: () => {
                // Not in the set any more means destroy() already took care of it.
                if (this._fading.delete(actor))
                    actor.destroy();
            },
        });
    }

    // An actor that goes before the shell has laid it out once is still in the stage's layout queue,
    // and the shell logs a critical when it gets to it. So hide it, and destroy it after the next frame.
    _discard(actor) {
        if (!actor.mapped || actor.has_allocation()) {
            actor.destroy();
            return;
        }
        actor.hide();
        this._fading.add(actor);
        if (this._discardId)
            return;
        this._discardId = global.stage.connect('after-paint', () => {
            global.stage.disconnect(this._discardId);
            this._discardId = 0;
            for (const a of [...this._fading]) {
                if (!a.visible && this._fading.delete(a))
                    a.destroy();
            }
        });
    }

    _noodle(pose, height, opts) {
        // Noodle stops his own timers when his actor is destroyed, so the cards only track actors.
        return new Noodle(this._pics, pose, height, opts);
    }

    _hint(str) {
        return label(str, 'noodle-dim noodle-card-hint');
    }

    // ---- drawing the picture

    // Called on every update with the picture from core/surfaces.js.
    draw(p, anchor) {
        const a = p.alert;
        if ((a?.id ?? null) !== this._alertId) {
            this._clearAlert();
            this._alertId = a?.id ?? null;
            if (a?.kind === 'nag')
                this._showNag(a);
            else if (a?.kind === 'pressure')
                this._showPressure(a, p.grey);
        }
        if (a?.kind === 'pressure') {
            if (p.grey)
                this._drain(); // windows opened since the last tick lose their colour too
            for (const c of this._counter ?? [])
                c.text = a.counter;
        }

        const c = p.card;
        if ((c?.id ?? null) !== (this._card?.id ?? null)) {
            this._clearCard();
            if (c?.kind === 'nudge')
                this._showNudge(c, anchor);
            else if (c?.kind === 'update')
                this._showUpdate(c, anchor);
            else if (c?.kind === 'toast')
                this._showToast(c, anchor);
        }
        if (c && this._card?.letGo)
            this._card.letGo.text = c.letGo;
        if (c && this._card?.count)
            this._card.count.text = c.count;
    }

    // Every word on the cards now on screen, for the tests.
    texts() {
        const out = [];
        const walk = a => {
            if (a instanceof St.Label || a instanceof St.Button)
                out.push(a.text ?? a.label);
            for (const c of a.get_children())
                walk(c);
        };
        for (const a of [...this._actors, this._card?.root].filter(Boolean))
            walk(a);
        return out.filter(Boolean);
    }

    // The colour drains out of the windows, one by one. Noodle and his card keep theirs.
    _drain() {
        for (const w of global.get_window_actors()) {
            if (w.get_effect(DESAT))
                continue;
            w.add_effect_with_name(DESAT, new Clutter.DesaturateEffect({factor: 0}));
            const d = MOTION.drain;
            w.ease_property(`@effects.${DESAT}.factor`, d.factor, {duration: d.ms, mode: Clutter.AnimationMode[d.ease]});
        }
    }

    _undrain() {
        for (const w of global.get_window_actors()) {
            w.remove_transition(`@effects.${DESAT}.factor`);
            w.remove_effect_by_name(DESAT);
        }
    }

    _buttons(list) {
        const btns = hbox('noodle-card-btns');
        for (const b of list)
            btns.add_child(button(b.label, `noodle-${b.style}`, () => this._actions[b.action](b.arg)));
        return btns;
    }

    _showNudge(c, anchor) {
        const root = hbox('noodle-nudge');

        const card = vbox('noodle-card noodle-card-nudge', {y_align: Clutter.ActorAlign.END});
        card.add_child(label(c.kicker, 'noodle-kicker'));
        card.add_child(text(c.title, 'noodle-card-title'));
        card.add_child(text(c.body, 'noodle-card-body'));
        card.add_child(this._buttons(c.buttons));
        const foot = hbox('noodle-card-foot');
        const letGo = this._hint(c.letGo);
        foot.add_child(letGo);
        foot.add_child(new St.Widget({x_expand: true}));
        if (c.snoozesLeft)
            foot.add_child(this._hint(c.snoozesLeft));
        card.add_child(foot);
        root.add_child(card);

        // He stands beside the card, whole, feet on its bottom line, under the indicator he came from.
        const fig = this._noodle(c.cast, 0, {stage: 'nudge'});
        fig.actor.y_align = Clutter.ActorAlign.END;
        root.add_child(fig.actor);

        Main.layoutManager.addTopChrome(root);
        this._placeUnderNoodle(root, fig, anchor);
        this._dropIn(root);
        this._card = {id: c.id, root, letGo};
    }

    // A newer version: the nudge's layout with a mint kicker and no countdown. The notes are plain text
    // (St.Label never reads markup unless asked to). On GNOME the main button only opens the release page.
    _showUpdate(c, anchor) {
        const root = hbox('noodle-nudge');
        // A horizontal box asks for its height first, with no width in mind (width-for-height), and a wrapping
        // label then answers with the height of one long line. The nudge never notices: Noodle beside it is
        // taller than its card. This card can be taller than him, so its height must follow its width.
        root.request_mode = Clutter.RequestMode.HEIGHT_FOR_WIDTH;

        const card = vbox('noodle-card noodle-card-nudge noodle-card-update', {y_align: Clutter.ActorAlign.END});
        card.add_child(label(c.kicker, 'noodle-kicker noodle-kicker-mint'));
        card.add_child(text(c.title, 'noodle-card-title'));
        card.add_child(text(c.body, 'noodle-card-body'));
        for (const n of c.notes)
            card.add_child(text(`•  ${n}`, 'noodle-update-note'));
        if (c.progress)
            card.add_child(label(c.progress, 'noodle-update-note'));
        if (c.buttons.length)
            card.add_child(this._buttons(c.buttons));
        if (c.foot) {
            const foot = hbox('noodle-card-foot');
            foot.add_child(button(c.foot.label, 'noodle-link', () => this._actions[c.foot.action]()));
            card.add_child(foot);
        }
        root.add_child(card);

        const fig = this._noodle(c.cast, 0, {stage: 'nudge'});
        fig.actor.y_align = Clutter.ActorAlign.END;
        root.add_child(fig.actor);

        Main.layoutManager.addTopChrome(root);
        this._placeUnderNoodle(root, fig, anchor);
        this._dropIn(root);
        this._card = {id: c.id, root};
    }

    // Puts `root` so that the Noodle at its right edge stands under the middle of the indicator.
    _placeUnderNoodle(root, noodle, anchor) {
        const m = Main.layoutManager.primaryMonitor;
        const [w] = this._size(root);
        const nw = noodle.width;
        const padRight = root.get_theme_node().get_padding(St.Side.RIGHT);
        const cx = this._anchorCenter(anchor) ?? m.x + m.width - 60;
        let x = Math.round(cx + nw / 2 + padRight - w);
        x = Math.max(m.x, Math.min(x, m.x + m.width - w));
        root.set_position(x, this._panelBottom(m));
    }

    _showNag(a) {
        for (const m of Main.layoutManager.monitors) {
            // He stands at the card's left, hands on his head, feet on its bottom padding line.
            const card = hbox('noodle-card noodle-card-nag');
            const fig = this._noodle(a.cast, 0, {stage: 'nag'});
            fig.actor.y_align = Clutter.ActorAlign.END;
            card.add_child(fig.actor);
            const col = vbox('noodle-card-col', {y_align: Clutter.ActorAlign.CENTER});
            col.add_child(label(a.kicker, 'noodle-kicker noodle-kicker-hot'));
            col.add_child(text(a.title, 'noodle-card-title noodle-card-title-big'));
            col.add_child(text(a.body, 'noodle-card-body'));
            col.add_child(this._buttons(a.buttons));
            if (a.otherScreen) {
                const foot = hbox('noodle-card-foot noodle-card-foot-line');
                foot.add_child(new St.Icon({icon_name: 'video-display-symbolic', style_class: 'noodle-foot-icon'}));
                foot.add_child(this._hint(a.otherScreen));
                col.add_child(foot);
            }
            card.add_child(col);

            this._add(card);
            const [w] = this._size(card);
            card.set_position(m.x + m.width - w - 20, this._panelBottom(m) + 16);
            this._dropIn(card);
        }
    }

    // A tomato glow that fades in from every edge. Drawn as nested rounded rings
    // so the corners blend instead of doubling up where two edges meet.
    _glow(m) {
        const area = new St.DrawingArea({reactive: false});
        area.set_position(m.x, m.y);
        area.set_size(m.width, m.height);
        area.connect('repaint', a => {
            const cr = a.get_context();
            const [w, h] = a.get_surface_size();
            const steps = 30, step = GLOW / steps;
            const rr = (d, r) => {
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
                rr(k * step, k * step * 0.9);
                rr((k + 1) * step, (k + 1) * step * 0.9);
                cr.setSourceRGBA(1, 0.435, 0.38, 0.85 * t * t);
                cr.fill();
            }
            cr.$dispose();
        });
        return area;
    }

    _showPressure(a, grey) {
        this._counter = [];

        if (grey)
            this._drain();

        for (const m of Main.layoutManager.monitors) {
            const glow = this._glow(m);
            this._add(glow, {tracked: false});
            if (animate()) {
                glow.ease({
                    opacity: Math.round(MOTION.glow.opacity * 255), duration: MOTION.glow.ms, mode: Clutter.AnimationMode[MOTION.glow.ease],
                    autoReverse: true, repeatCount: -1,
                });
            }

            const wrap = new St.Widget({style_class: 'noodle-pressure', layout_manager: new Clutter.BinLayout()});
            // He stands on the card's top edge at its right, hands on hips, in front of it, looking down at you.
            const fig = this._noodle(a.cast, 0, {stage: 'pressure', breathe: false});
            fig.actor.add_style_class_name('noodle-pressure-fig');
            fig.actor.set({x_align: Clutter.ActorAlign.END, y_align: Clutter.ActorAlign.START, x_expand: true, y_expand: true});

            const card = vbox('noodle-card noodle-card-pressure', {y_align: Clutter.ActorAlign.END, x_expand: true, y_expand: true});
            card.add_child(label(a.kicker, 'noodle-kicker noodle-kicker-hot'));
            card.add_child(text(a.title, 'noodle-loud'));
            card.add_child(text(a.body, 'noodle-card-body'));
            const counter = label(a.counter, 'noodle-counter');
            this._counter.push(counter);
            card.add_child(counter);
            card.add_child(this._buttons(a.buttons));
            wrap.add_child(card);
            wrap.add_child(fig.actor);

            this._add(wrap);
            const [w, h] = this._size(wrap);
            wrap.set_position(m.x + Math.round((m.width - w) / 2), m.y + Math.round((m.height - h) / 2) - 40);
            this._dropIn(wrap, MOTION.pressureIn);
        }
    }

    // ---- small things

    // A card with Noodle and two lines that nobody has to click. Used for the eye break,
    // the one-liners after an action, and the hello on first run. Most show his head and chest in a rounded
    // tile; the ones that celebrate (a finished break, the hello) show him whole, standing on the card's floor.
    _showToast(c, anchor) {
        const on = toastStage(c.cast);
        const root = hbox(`noodle-card noodle-toast ${on === 'toastWhole' ? 'noodle-toast-whole' : ''}`, {reactive: false});
        const n = this._noodle(c.cast, 0, {stage: on});
        n.actor.y_align = on === 'toastWhole' ? Clutter.ActorAlign.END : Clutter.ActorAlign.CENTER;
        root.add_child(n.actor);
        const col = vbox('noodle-card-col', {y_align: Clutter.ActorAlign.CENTER});
        col.add_child(text(c.title, 'noodle-card-title'));
        if (c.body)
            col.add_child(text(c.body, 'noodle-card-body'));
        let count = null;
        if (c.count || c.hint) {
            const foot = hbox('noodle-card-foot');
            if (c.count) {
                count = label(c.count, 'noodle-toast-count');
                foot.add_child(count);
            }
            if (c.hint)
                foot.add_child(this._hint(c.hint));
            col.add_child(foot);
        }
        root.add_child(col);

        Main.layoutManager.uiGroup.add_child(root);
        this._underIndicator(root, anchor);
        root.y += 10;
        this._dropIn(root);
        this._card = {id: c.id, root, count};
    }

    _clearCard() {
        if (!this._card)
            return;
        const {root} = this._card;
        this._card = null;
        this._fadeAway(root);
    }

    _clearAlert() {
        this._undrain();
        this._counter = null;
        for (const a of this._actors)
            this._fadeAway(a);
        this._actors = [];
    }

    destroy() {
        this._clearAlert();
        this._clearCard();
        if (this._discardId) {
            global.stage.disconnect(this._discardId);
            this._discardId = 0;
        }
        const fading = [...this._fading];
        this._fading.clear();
        for (const a of fading)
            a.destroy();
    }
}
