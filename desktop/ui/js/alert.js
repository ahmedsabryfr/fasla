// The panel on every screen, one window each: you ignored the first one, the last call, and the ten seconds before the
// break screen. The first hangs from his home, or from the edge where there is none; the others stand in the middle.
// The way between the two is drawn by the glow window (glow.js), and this one waits for it to arrive.
import * as Panels from '../core/panels.js';
import {emit, invoke, label, listen} from './bridge.js';
import {h} from './dom.js';
import {PanelView, local} from './panel.js';
import {roleOf, spot} from './placement.js';

const root = h('div', {class: 'scene'});
document.body.append(root);
const view = new PanelView(root);
const {i} = roleOf(label);
let fitted = '', middle = false, small = null;

listen('state', s => {
    if (!s.geo?.monitors[i])
        return;
    const p = s.panel?.every ? s.panel : null;
    if (s.panel && !p)
        small = s.panel; // it may grow into this window in a moment
    let at = null, how = s.take ? 'freeze' : null;
    if (p) {
        const where = spot(p.kind, i, s.geo, Panels);
        at = local(where);
        const key = `${p.middle} ${where.win.w}x${where.win.h}`;
        if (key !== fitted) {
            fitted = key;
            invoke('fit', {w: where.win.w, h: where.win.h});
        }
        if (p.middle && !middle)
            how = 'wait';
        middle = p.middle;
    } else if (middle && !s.take) {
        // it tucks away over more of the screen than this window has: the glow window does that too
        middle = false;
        view.clear();
        return;
    }
    // he was hanging from his home on this screen already
    if (p && !view.p && !p.middle && s.panel.kind === 'late' && at.home.nx !== null)
        view.hang = {at};
    // a prayer card that was up where he lives goes on from its own size
    if (p && !view.p && small?.stage === p.stage && at.home.nx !== null) {
        const was = spot(small.kind, i, s.geo, Panels), {win} = spot(p.kind, i, s.geo, Panels);
        view.set(small, null, local({...was, win}));
        view._go('hold');
        view._frame();
    }
    view.set(p, null, at, how);
});

emit('hello');
