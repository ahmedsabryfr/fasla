// Small helpers so the widget code reads as layout, not as constructor noise.
import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Pango from 'gi://Pango';
import St from 'gi://St';

import {PALETTE} from '../core/palette.js';

export const animate = () => St.Settings.get().enable_animations;

// core/panels.js and core/moves.js count in logical px, actors in the stage's. A stylesheet's px are logical already.
export const scale = () => St.ThemeContext.get_for_stage(global.stage).scale_factor;
export const px = v => v * scale();

export const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255);

export function vbox(style_class = '', props = {}) {
    // GNOME 48 and later use `orientation`; 46 and 47 only know `vertical`.
    const box = new St.BoxLayout({style_class, ...props});
    if ('orientation' in box)
        box.orientation = Clutter.Orientation.VERTICAL;
    else
        box.vertical = true;
    return box;
}

export function hbox(style_class = '', props = {}) {
    return new St.BoxLayout({style_class, ...props});
}

export function label(str, style_class = '', props = {}) {
    return new St.Label({text: str, style_class, y_align: Clutter.ActorAlign.CENTER, ...props});
}

// A label `width` logical px wide that wraps instead of ending in an ellipsis.
export function text(str, style_class = '', width = null, props = {}) {
    const l = new St.Label({text: str, style_class, x_align: Clutter.ActorAlign.START, ...props});
    if (width)
        l.style = `width: ${width}px;`;
    l.clutter_text.line_wrap = true;
    l.clutter_text.line_wrap_mode = Pango.WrapMode.WORD_CHAR;
    l.clutter_text.ellipsize = Pango.EllipsizeMode.NONE;
    return l;
}

// A title of core/copy.js: a string, or a list whose last part is in colour. sep: between the two.
export function setTitle(l, t, colour = 'pasta', sep = '\n') {
    if (!Array.isArray(t)) {
        l.text = t;
        return;
    }
    const e = s => GLib.markup_escape_text(s, -1);
    l.clutter_text.set_markup(`${e(t[0])}${sep}<span foreground="${PALETTE[colour]}">${e(t[1])}</span>`);
}

export function button(textOrChild, style_class, onClick, props = {}) {
    const b = new St.Button({
        style_class: `noodle-btn ${style_class}`,
        can_focus: true,
        reactive: true,
        track_hover: true,
        ...props,
    });
    if (typeof textOrChild === 'string')
        b.label = textOrChild;
    else
        b.child = textOrChild;
    if (onClick)
        b.connect('clicked', () => onClick(b));
    return b;
}

export function icon(pictures, name, colour, size) {
    return new St.Icon({
        gicon: new Gio.FileIcon({file: Gio.File.new_for_path(pictures.icon(name, colour, size))}), icon_size: size,
        y_align: Clutter.ActorAlign.CENTER,
    });
}

// A button of the core/surfaces.js picture: {label, name, style, action, arg, dots, icon, enabled}.
const STYLE = {go: 'noodle-go', mint: 'noodle-go noodle-go-mint', soft: 'noodle-soft', lilac: 'noodle-go noodle-go-lilac'};
export function pill(b, run, {pictures = null, props = {}} = {}) {
    const box = hbox('noodle-btn-box', {x_align: Clutter.ActorAlign.CENTER});
    if (b.icon && pictures)
        box.add_child(icon(pictures, b.icon, PALETTE.ink, 18));
    box.add_child(label(b.label, 'noodle-btn-label'));
    if (b.dots) {
        const dots = hbox('noodle-dots', {y_align: Clutter.ActorAlign.CENTER});
        for (let i = 0; i < b.dots.total; i++)
            dots.add_child(new St.Widget({style_class: i < b.dots.left ? 'noodle-dot' : 'noodle-dot noodle-dot-used'}));
        box.add_child(dots);
    }
    const el = button(box, STYLE[b.style] ?? STYLE.soft, () => run(b.action, b.arg), props);
    el.accessible_name = b.name ?? b.label;
    if (b.enabled === false) {
        el.reactive = el.can_focus = false;
        el.opacity = 115;
    }
    return el;
}

// Every word on an actor and what is in it, for the tests.
export function wordsOn(actor, out = []) {
    if (actor instanceof St.Label && actor.text)
        out.push(actor.text.replaceAll('\n', ' '));
    else if (actor instanceof St.Button && actor.label)
        out.push(actor.label);
    for (const c of actor.get_children())
        wordsOn(c, out);
    return out;
}
