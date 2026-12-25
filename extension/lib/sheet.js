// The panel's own shape: its colour and shadow, the curves that join it to the bar, the coloured rim, the light on
// his floor, the draining line, and a clipped place for the words. set() takes the same frame as the desktop's Sheet
// (desktop/ui/js/panel.js), in logical px of the actor it is put on.
import Cairo from 'cairo';
import Clutter from 'gi://Clutter';
import St from 'gi://St';

import {PALETTE as C} from '../core/palette.js';
import {PANEL} from '../core/panels.js';
import {animate, px, rgb, scale} from './ui.js';

const at = (a, x, y, w, h) => {
    a.set_position(Math.round(px(x)), Math.round(px(y)));
    a.set_size(Math.max(1, Math.round(px(w))), Math.max(1, Math.round(px(h))));
};

export class Sheet {
    constructor(host, colour = C.card) {
        const plain = () => new St.Widget({reactive: false, visible: false});
        // hit: what takes the clicks, only while there is something to click
        this.hit = new St.Widget({reactive: true, visible: false});
        this.bg = plain();
        this.art = new St.DrawingArea({reactive: false, visible: false});
        this.art.connect('repaint', a => this._paint(a));
        this.curves = [0, 1].map(side => {
            const a = new St.DrawingArea({reactive: false, visible: false});
            a.connect('repaint', () => this._curve(a, side, colour));
            a.set_pivot_point(side ? 0 : 1, 0);
            return a;
        });
        this.inner = new St.Widget({reactive: false, clip_to_allocation: true, visible: false});
        this.track = new St.Widget({style_class: 'noodle-fuse', visible: false});
        this.fill = new St.Widget({visible: false});
        this.fill.set_pivot_point(0, .5);
        this.actors = [this.bg, ...this.curves, this.art, this.hit, this.inner, this.track, this.fill];
        for (const a of this.actors)
            host.add_child(a);
        this._style = '';
    }

    hide() {
        for (const a of this.actors)
            a.visible = false;
        this._off = true;
    }

    // r: {x, y, w, h, r}. joined 0..1: square at the top and curved into the bar. rim: 0..1. light: {x, y, r, colour, k}
    // from the panel's corner. clicks: it takes them.
    set(r, {opacity = 1, joined = 1, colour = C.card, rim = 0, light = null, clicks = false, shadow = true} = {}) {
        if (opacity < .004 || r.w < 1 || r.h < 1) {
            this.hide();
            return;
        }
        this._off = false;
        const o = Math.round(Math.min(1, opacity) * 255), {bg, art, inner, hit} = this;
        const R = Math.round(Math.min(r.r, r.h / 2)), top = Math.round(R * (1 - joined));
        for (const a of [bg, inner, art]) {
            a.visible = true;
            a.opacity = o;
            at(a, r.x, r.y, r.w, r.h);
        }
        hit.visible = clicks;
        at(hit, r.x, r.y, r.w, r.h);
        const style = `background-color: ${colour}; border-radius: ${top}px ${top}px ${R}px ${R}px;${shadow ? ' box-shadow: 0 8px 20px 0 rgba(10, 2, 8, 0.5);' : ''}`;
        if (style !== this._style) {
            this._style = style;
            bg.style = style;
        }
        const f = Math.min(1, r.h / 2 / PANEL.fillet) * joined;
        this.curves.forEach((a, side) => {
            a.visible = f > .05;
            a.opacity = o;
            at(a, side ? r.x + r.w : r.x - PANEL.fillet, r.y, PANEL.fillet, PANEL.fillet);
            a.set_scale(f, f);
        });
        const paint = JSON.stringify([R, top, rim.toFixed(2), light && [light.x, light.y, light.r, light.k].map(v => v.toFixed(2)), light?.colour]);
        if (paint !== this._painted) {
            this._painted = paint;
            this._look = {R, top, rim, light, joined};
            art.queue_repaint();
        }
        const F = PANEL, w = Math.max(1, r.w - 2 * F.fuseInset), y = r.y + r.h - F.fuseBottom - F.fuse;
        for (const a of [this.track, this.fill]) {
            a.visible = !!this._fuse;
            a.opacity = o;
            at(a, r.x + F.fuseInset, y, w, F.fuse);
        }
    }

    // The draining line, moved on by every picture (once a second): it glides to where it will be a second from now.
    // f: {share, until, from, colour} or null. now: the App's clock.
    fuse(f, now) {
        const on = !!f && (animate() || !f.until);
        if (!on) {
            this._fuse = null;
            this.track.visible = this.fill.visible = false;
            return;
        }
        if (!this._fuse || this._fuse.id !== f.from) {
            this._fuse = {id: f.from};
            this.fill.style = `background-color: ${C[f.colour]}; border-radius: 4px;`;
            this.fill.remove_all_transitions();
            this.fill.scale_x = f.share;
            this.track.visible = this.fill.visible = !this._off;
        }
        const next = f.until ? Math.max(0, Math.min(1, (f.until - now - 1000) / (f.until - f.from))) : f.share;
        this.fill.ease({scale_x: next, duration: 1000, mode: Clutter.AnimationMode.LINEAR});
    }

    // the light and the rim, inside the rounded shape
    _paint(area) {
        const cr = area.get_context(), [W, H] = area.get_surface_size(), s = scale(), w = W / s, h = H / s, L = this._look;
        if (L) {
            cr.scale(s, s);
            const outline = d => {
                const b = Math.max(0, L.R - d), t = Math.max(0, L.top - d);
                cr.newPath();
                cr.arc(w - d - t, d + t, t, -Math.PI / 2, 0);
                cr.arc(w - d - b, h - d - b, b, 0, Math.PI / 2);
                cr.arc(d + b, h - d - b, b, Math.PI / 2, Math.PI);
                cr.arc(d + t, d + t, t, Math.PI, Math.PI * 1.5);
                cr.closePath();
            };
            if (L.light && L.light.k > .01) {
                const {x, y, r, colour, k} = L.light, g = new Cairo.RadialGradient(0, 0, 0, 0, 0, r);
                g.addColorStopRGBA(0, ...rgb(colour), .34 * k);
                g.addColorStopRGBA(1, ...rgb(colour), 0);
                cr.save();
                outline(0);
                cr.clip();
                cr.translate(x, y);
                cr.scale(1, .8);
                cr.setSource(g);
                cr.paint();
                cr.restore();
            }
            if (L.rim > .01) {
                // hanging from the bar it has no line along the top
                cr.save();
                cr.rectangle(0, 3 * L.joined, w, h);
                cr.clip();
                outline(1);
                cr.setLineWidth(2);
                cr.setSourceRGBA(...rgb(C.tomato), L.rim);
                cr.stroke();
                cr.restore();
            }
        }
        cr.$dispose();
    }

    // The curve between the bar and the panel's side: a square less a quarter circle.
    _curve(area, side, colour) {
        const cr = area.get_context(), [w, h] = area.get_surface_size();
        cr.setSourceRGB(...rgb(colour));
        if (side) {
            cr.moveTo(0, 0);
            cr.lineTo(w, 0);
            cr.arcNegative(w, h, w, -Math.PI / 2, -Math.PI);
        } else {
            cr.moveTo(w, 0);
            cr.lineTo(0, 0);
            cr.arc(0, h, w, -Math.PI / 2, 0);
        }
        cr.closePath();
        cr.fill();
        cr.$dispose();
    }
}
