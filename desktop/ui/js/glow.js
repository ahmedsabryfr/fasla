// The room, one window over each whole screen, clicks go through. At the last call it dims, and its edges are warm and
// breathe. It also draws the panel while that crosses the screen, from his home to the middle and back again.
import * as Panels from '../core/panels.js';
import * as M from '../core/moves.js';
import {calmMotion} from './actor.js';
import {emit, label, listen} from './bridge.js';
import {h} from './dom.js';
import {PanelView, growMs} from './panel.js';
import {roleOf, spot} from './placement.js';

const {i} = roleOf(label);
const room = h('div', {class: 'room'});
const root = h('div', {class: 'scene travel'});
document.body.append(room, root);
const view = new PanelView(root);
let was = null; // the last panel on every screen: {p, at}
let timer = 0;

listen('state', s => {
    if (!s.geo?.monitors[i])
        return;
    room.classList.toggle('on', s.dim);
    const p = s.panel?.every ? s.panel : null;
    const at = p && spot(p.kind, i, s.geo, Panels);
    if (p?.middle && !was?.p.middle) {
        // off to the middle, out of the last panel, or straight out of his home
        clearTimeout(timer);
        const o = {reduced: calmMotion()};
        if (!was || was.p.stage !== p.stage) {
            const c = M.closedRect({...at.home, nx: at.home.nx ?? at.panel.nx});
            was = {p: {...p, id: `${p.id}-from`, title: '', sub: null, buttons: [], link: null}, at: {...at, panel: {...c, nx: c.x + c.w / 2, floor: c.y + c.h}}};
        }
        view.clear();
        view.set(was.p, null, was.at);
        view._go('hold');
        view._frame();
        view.set(p, null, at);
        // the alert window has it by now
        timer = setTimeout(() => view.clear(), growMs(o) + 260);
    } else if (!p && was?.p.middle && !s.take) {
        clearTimeout(timer);
        view.clear();
        view.set(was.p, null, was.at);
        view._go('hold');
        view._frame();
        view.set(null, null, null);
    }
    was = p ? {p, at} : null;
});

emit('hello');
