// Where the desktop's windows go (desktop/ui/js/placement.js), on made-up screens.
import {homeMonitor, homeOn, place as placeWith, spot} from '../desktop/ui/js/placement.js';
import * as Panels from '../core/panels.js';
import {done, eq, ok, test} from './harness.js';

const place = (label, size, g) => placeWith(label, size, g, Panels);

// Windows: a 1440x900 primary with a 48 px taskbar, and a second screen to its right
const win = (more = {}) => ({
    os: 'windows', primary: 0, pill: null, pillAt: null, card: null, alert: null,
    monitors: [
        {x: 0, y: 0, w: 1440, h: 900, work: {x: 0, y: 0, w: 1440, h: 852}, scale: 1},
        {x: 1440, y: 0, w: 1280, h: 800, work: {x: 1440, y: 0, w: 1280, h: 800}, scale: 1},
    ],
    ...more,
});
const PILL = {x: 1320, y: 786, w: 108, h: 54};

// macOS: a notched display with the Dock, and a plain one
const mac = (more = {}) => ({
    os: 'mac', primary: 0, active: 0, anchor: 0, card: null, alert: null,
    monitors: [
        {x: 0, y: 0, w: 1512, h: 982, work: {x: 0, y: 37, w: 1512, h: 875}, scale: 1, menuBar: 37, fs: false},
        {x: 1512, y: 0, w: 1280, h: 800, work: {x: 1512, y: 24, w: 1280, h: 776}, scale: 1, menuBar: 24, fs: false},
    ],
    items: [{x: 1170, w: 60}, {x: 2450, w: 60}],
    ...more,
});

const inside = (r, m) => ok(r.x >= m.x && r.y >= m.y && r.x + r.w <= m.x + m.w && r.y + r.h <= m.y + m.h, `${JSON.stringify(r)} is off the screen`);
// the panel in the native side's own units
const panelAt = (kind, i, g) => {
    const {panel} = spot(kind, i, g, Panels), m = g.monitors[i];
    return {x: m.x + panel.x, y: m.y + panel.y, w: panel.w, h: panel.h, nx: m.x + panel.nx};
};

print('placement');

test('the pill sits 12 px in from the work area corner, or where it was dragged, kept inside', () => {
    eq(place('pill', [100, 40], win()), {x: 1328, y: 800, w: 100, h: 40});
    eq(place('pill', [100, 40], win({pillAt: [1500, 300]})), {x: 1500, y: 300, w: 100, h: 40});
    eq(place('pill', [100, 40], win({pillAt: [1400, 840]})), {x: 1340, y: 812, w: 100, h: 40});
    eq(place('pill', [100, 40], win({pillAt: [5000, 5000]})), {x: 1328, y: 800, w: 100, h: 40});
});

test('scale: sizes and gaps in CSS px grow with the monitor', () => {
    const g = win({pill: {x: 1272, y: 760, w: 150, h: 80}, card: 'due'});
    g.monitors[0] = {...g.monitors[0], scale: 1.5};
    eq(place('pill', [100, 40], g), {x: 1272, y: 774, w: 150, h: 60});
    const {win: w} = spot('due', 0, g, Panels), r = place('card', [1, 1], g);
    eq([r.w, r.h], [Math.round(w.w * 1.5), Math.round(w.h * 1.5)]);
    inside(r, g.monitors[0]);
});

test('Windows: a panel stands on the pill, he is over its head, and its window holds all of it', () => {
    const g = win({pill: PILL, card: 'due'});
    const p = panelAt('due', 0, g), w = place('card', [1, 1], g);
    ok(p.y + p.h < PILL.y + 2 && PILL.y - (p.y + p.h) < 12, 'right above the pill');
    ok(p.x + p.w <= 1440 - 12 && p.nx > PILL.x && p.nx < PILL.x + 60, 'he is over the pill');
    ok(w.x <= p.x && w.y <= p.y && w.x + w.w >= p.x + p.w && w.y + w.h >= p.y + p.h, 'the window is round it');
    ok(w.y + w.h <= PILL.y + 2, 'and does not lie over the pill');
    eq(place('card', [1, 1], win({card: 'due'})), null, 'no pill yet');
    eq(place('card', [1, 1], win({pill: PILL})), null, 'nothing to show');
});

test('Windows: with the pill at the top of the screen everything hangs under it', () => {
    const g = win({pill: {x: 10, y: 20, w: 108, h: 54}, card: 'due'});
    eq(homeOn(0, g).home, 'bar');
    const p = panelAt('due', 0, g);
    ok(p.y >= 20 + 54 - 12 && p.x >= 12, 'below the pill, on the screen');
    inside(place('card', [1, 1], g), g.monitors[0]);
});

test('him alone, hanging from his home, has a small window there', () => {
    for (const g of [win({pill: PILL, card: 'hang'}), mac({card: 'hang'})]) {
        const w = place('card', [1, 1], g), {panel} = spot('due', 0, g, Panels);
        ok(w.w < 220 && w.h < 180 && w.x < panel.nx - 60 && w.x + w.w > panel.nx + 60, 'where the panel will have him');
    }
});

test('the panel on every screen: at his home, else from the edge in the corner; then in the middle', () => {
    const g = win({pill: PILL, alert: 'late'});
    const there = panelAt('late', 1, g);
    eq([there.x + there.w, there.y + there.h], [1440 + 1280 - 24, 800 - 6]);
    ok(place('alert-0', [1, 1], g).y < PILL.y, 'over the pill');
    for (const kind of ['final', 'warning']) {
        for (const i of [0, 1]) {
            const p = panelAt(kind, i, win({pill: PILL})), m = g.monitors[i];
            ok(Math.abs(p.x + p.w / 2 - m.x - m.w / 2) <= 1 && Math.abs(p.y + p.h / 2 - m.y - m.h / 2) <= 11, 'the middle');
            inside(place(`alert-${i}`, [1, 1], win({pill: PILL, alert: kind})), m);
        }
    }
    eq(place('alert-2', [1, 1], g), null);
});

test('the room and the break screen cover the whole monitor', () => {
    eq(place('glow-1', null, win()), {x: 1440, y: 0, w: 1280, h: 800});
    eq(place('take-0', null, mac()), {x: 0, y: 0, w: 1512, h: 982});
});

test('macOS: panels hang from the menu bar with him under the item, on the display in use', () => {
    const p = panelAt('due', 0, mac());
    eq([p.y, p.nx, p.x + p.w], [37, 1200, 1200 + 98]);
    eq(homeMonitor(mac({active: 1})), 1);
    eq(place('card', [1, 1], mac({active: 1, card: 'due'})).y, 24);
    // in a fullscreen Space there is no menu bar
    const fs = mac({active: 1, card: 'due'});
    fs.monitors[1] = {...fs.monitors[1], fs: true, work: {x: 1512, y: 0, w: 1280, h: 800}};
    eq(place('card', [1, 1], fs).y, 0);
    // kept on the screen when the item is near the edge
    inside(place('card', [1, 1], mac({card: 'due', items: [{x: 1490, w: 20}, {x: 2580, w: 60}]})), mac().monitors[0]);
});

test('the menu: under the clicked item, as tall as it asks for', () => {
    const {win: w} = spot('menu', 1, mac({anchor: 1}), Panels, {h: 412, room: 500});
    const r = place('popover', [w.w, w.h], mac({anchor: 1}));
    eq(r, {x: 1512 + w.x, y: 24, w: w.w, h: w.h});
    const g = win({pill: PILL}), {win: v} = spot('menu', 0, g, Panels, {h: 412, room: 500});
    eq(place('popover', [v.w, v.h], g), {x: v.x, y: v.y, w: v.w, h: v.h});
});

test('macOS: the settings are centred on the display in use', () => {
    eq(place('settings', [760, 780], mac({active: 1})), {x: 1772, y: 24, w: 760, h: 780});
    eq(place('settings', [760, 780], win()), null);
});

done();
