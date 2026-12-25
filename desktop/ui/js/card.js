// The panel where Noodle lives: a break is due, eyes, "You look taller", a new version, hello. It hangs from the menu
// bar item (macOS) or stands on the pill (Windows). Also he himself, when he looks out of his home.
// None of them block anything, and the ones without buttons let clicks through (the native side sees to that).
import * as Panels from '../core/panels.js';
import {emit, invoke, listen} from './bridge.js';
import {h} from './dom.js';
import {PanelView, local} from './panel.js';
import {homeMonitor, spot} from './placement.js';

const root = h('div', {class: 'scene'});
document.body.append(root);
const view = new PanelView(root);
let fitted = '';

listen('state', s => {
    if (!s.geo)
        return;
    const p = s.panel && !s.panel.every ? s.panel : null;
    const kind = p ? p.kind : s.hang ? 'hang' : null;
    let at = null;
    if (kind) {
        const where = spot(kind, homeMonitor(s.geo), s.geo, Panels);
        at = local(where);
        const key = `${kind} ${where.win.w}x${where.win.h}`;
        if (key !== fitted) {
            fitted = key;
            invoke('fit', {w: where.win.w, h: where.win.h});
        }
    }
    // the same panel, now on every screen: the alert window grows it from here
    if (!p && s.panel?.every && view.p?.p.stage === s.panel.stage)
        view.clear();
    view.set(p, s.hang, at, s.take ? 'freeze' : null);
});

emit('hello');
