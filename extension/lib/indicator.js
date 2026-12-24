// Noodle's home in the top bar: his face, a line that fills through the hour, and a few letters only when they
// matter. A click opens the menu (lib/menu.js), or counts the glass when he asks for one.
import Clutter from 'gi://Clutter';
import GObject from 'gi://GObject';
import St from 'gi://St';

import * as PanelMenu from 'resource:///org/gnome/shell/ui/panelMenu.js';

import * as M from '../core/moves.js';
import {CHIP, PALETTE as C} from '../core/palette.js';
import {Menu} from './menu.js';
import {Head} from './noodle.js';
import {Frames} from './panel.js';
import {animate, hbox, label} from './ui.js';

export const Indicator = GObject.registerClass(
class NoodleIndicator extends PanelMenu.Button {
    _init(pictures, actions) {
        super._init(Menu.ALIGN, 'Fasla');
        this._wiggled = 0;
        this._tone = null;

        this._box = hbox('noodle-ind', {y_align: Clutter.ActorAlign.CENTER});
        this._box.set_pivot_point(.5, .5);
        this._mini = new Head(pictures, 'fresh', 20);
        this._box.add_child(this._mini.actor);
        this._line = new St.Widget({style_class: 'noodle-ind-line', y_align: Clutter.ActorAlign.CENTER, visible: false});
        this._fill = new St.Widget({x: 0, y: 0});
        this._line.add_child(this._fill);
        this._box.add_child(this._line);
        this._text = label('', 'noodle-ind-text');
        this._box.add_child(this._text);
        // a break that waits, or a newer version
        this._dot = new St.Widget({style_class: 'noodle-ind-dot', y_align: Clutter.ActorAlign.CENTER, visible: false});
        this._box.add_child(this._dot);
        this.add_child(this._box);

        this._menuView = new Menu(this.menu, pictures, actions, () => this.middle);
        // Mouse and keyboard both come through here. When he asks for a glass, a click is the answer.
        const toggle = this.menu.toggle.bind(this.menu);
        this.menu.toggle = () => {
            if (this._click && !this.menu.isOpen)
                actions[this._click]();
            else
                toggle();
        };
    }

    // The middle of the chip in stage px, or null before it has been laid out.
    get middle() {
        if (!this._box.mapped || !this._box.width)
            return null;
        const [x] = this._box.get_transformed_position();
        return Number.isFinite(x) ? x + this._box.width / 2 : null;
    }

    // p: the picture from core/surfaces.js. Draws p.bar, and p.menu while it is open.
    update(p) {
        const b = p.bar;
        // the posture reminder: a new id starts the wiggle, and he stands up straight for it
        if (b.wiggle && b.wiggle !== this._wiggled) {
            this._wiggled = b.wiggle;
            this._mini.setPose('straighten');
            this._mini.wiggle();
        }
        this._mini.setPose(b.cast);
        this._click = b.click;
        if (b.spoken !== this.accessible_name)
            this.accessible_name = b.spoken;

        const [bg, ink, fill] = CHIP[b.tone];
        if (b.tone !== this._tone) {
            // home from an eye break or a glass, or a break starts to wait: he lands with a bounce
            if ((b.tone === 'held' && b.dot === 'pasta') || (this._tone === 'water' && b.tone === 'eye'))
                this.bounce();
            this._tone = b.tone;
            this._box.style = `background-color: ${bg}; color: ${ink};`;
            this._text.min_width_set = this._text.natural_width_set = false;
        }
        this._text.text = b.text;
        this._text.visible = !!b.text;
        // Seconds that count down keep their widest width, so the bar does not shift as the digits change.
        if (b.tone === 'eye') {
            const [, w] = this._text.clutter_text.get_preferred_width(-1);
            if (!this._text.min_width_set || w > this._text.min_width)
                this._text.min_width = this._text.natural_width = w;
        }
        this._line.visible = b.line !== null && !b.text;
        const w = Math.round(30 * (b.line ?? 0));
        this._fill.visible = w > 0;
        this._fill.style = `background-color: ${fill ?? C.pasta}; width: ${w}px; height: 5px; border-radius: 5px;`;
        this._dot.visible = !!b.dot;
        if (b.dot)
            this._dot.style = `background-color: ${C[b.dot]};`;
        this._menuView.update(p.menu);
    }

    // Something came home.
    bounce() {
        if (!animate())
            return;
        const t0 = Date.now();
        this._frames ??= new Frames(this._box, () => {
            const t = Date.now() - this._bounceT;
            this._box.set_scale(...M.bounce(t));
            if (t > 900)
                this._frames.stop();
        });
        this._bounceT = t0;
        this._frames.start();
    }

    // Every word on the chip, for the tests.
    texts() {
        return {bar: this._text.visible ? this._text.text : '', menu: this._menuView.texts()};
    }

    _onDestroy() {
        this._frames?.destroy();
        this._frames = null;
        this._menuView.destroy();
        super._onDestroy();
    }
});
