// Where the desktop's windows go (desktop/ui/js/placement.js), on made-up screens.
import {place, takeKind} from '../desktop/ui/js/placement.js';
import {done, eq, test} from './harness.js';

// Windows: a 1440x900 primary with a 48 px taskbar, and a second screen to its right
const win = (more = {}) => ({
    os: 'windows', primary: 0, pill: null, pillAt: null, alert: 'nag',
    monitors: [
        {x: 0, y: 0, w: 1440, h: 900, work: {x: 0, y: 0, w: 1440, h: 852}, scale: 1},
        {x: 1440, y: 0, w: 1280, h: 800, work: {x: 1440, y: 0, w: 1280, h: 800}, scale: 1},
    ],
    ...more,
});

// macOS: a notched display with the Dock, and a plain one
const mac = (more = {}) => ({
    os: 'mac', primary: 0, active: 0, anchor: 0, alert: 'nag',
    monitors: [
        {x: 0, y: 0, w: 1512, h: 982, work: {x: 0, y: 37, w: 1512, h: 875}, scale: 1, menuBar: 37, fs: false},
        {x: 1512, y: 0, w: 1280, h: 800, work: {x: 1512, y: 24, w: 1280, h: 776}, scale: 1, menuBar: 24, fs: false},
    ],
    items: [{x: 1300, w: 60}, {x: 2580, w: 60}],
    ...more,
});

print('placement');

test('the pill sits 12 px in from the work area corner, or where it was dragged, kept inside', () => {
    eq(place('pill', [100, 40], win()), {x: 1328, y: 800, w: 100, h: 40});
    eq(place('pill', [100, 40], win({pillAt: [1500, 300]})), {x: 1500, y: 300, w: 100, h: 40});
    eq(place('pill', [100, 40], win({pillAt: [1400, 840]})), {x: 1340, y: 812, w: 100, h: 40});
    eq(place('pill', [100, 40], win({pillAt: [5000, 5000]})), {x: 1328, y: 800, w: 100, h: 40});
});

test('scale: sizes and gaps in CSS px grow with the monitor', () => {
    const g = win();
    g.monitors[0] = {...g.monitors[0], scale: 1.5};
    eq(place('pill', [100, 40], g), {x: 1272, y: 774, w: 150, h: 60});
});

test('the popover and the card hang above the pill, right edges lined up, below it at the top', () => {
    const pill = {x: 1328, y: 800, w: 100, h: 40};
    eq(place('popover', [300, 200], win({pill})), {x: 1128, y: 596, w: 300, h: 200});
    eq(place('card', [380, 150], win({pill})), {x: 1048, y: 650, w: 380, h: 150});
    eq(place('card', [380, 150], win({pill: {x: 10, y: 20, w: 100, h: 40}})), {x: 0, y: 60, w: 380, h: 150});
    eq(place('card', [380, 150], win()), null);
});

test('the nag: bottom right, above the pill on its monitor; pressure: centred, 40 up', () => {
    const pill = {x: 1328, y: 800, w: 100, h: 40};
    eq(place('alert-0', [400, 200], win({pill})), {x: 1032, y: 592, w: 400, h: 200});
    eq(place('alert-1', [400, 200], win({pill})), {x: 2312, y: 592, w: 400, h: 200});
    eq(place('alert-1', [400, 200], win({alert: 'pressure'})), {x: 1880, y: 260, w: 400, h: 200});
    eq(place('alert-2', [400, 200], win()), null);
});

test('glow and takeover cover the whole monitor', () => {
    eq(place('glow-1', null, win()), {x: 1440, y: 0, w: 1280, h: 800});
    eq(place('take-0', null, mac()), {x: 0, y: 0, w: 1512, h: 982});
});

test('macOS: the popover under the clicked item, the card under the active one or in the corner', () => {
    eq(place('popover', [300, 200], mac()), {x: 1180, y: 37, w: 300, h: 200});
    eq(place('popover', [300, 200], mac({anchor: 1})), {x: 2460, y: 24, w: 300, h: 200});
    eq(place('card', [380, 150], mac()), {x: 1002, y: 37, w: 380, h: 150});
    const fs = mac({active: 1});
    fs.monitors[1] = {...fs.monitors[1], fs: true, work: {x: 1512, y: 0, w: 1280, h: 800}};
    eq(place('card', [380, 150], fs), {x: 2412, y: 0, w: 380, h: 150});
});

test('macOS: the nudge puts Noodle (74 px in from its right edge) under the middle of the item', () => {
    // item 0: x 1300, w 60, its middle at 1330; the card: right edge at 1330 + 74
    eq(place('card', [540, 230], mac({card: 'nudge'})), {x: 864, y: 37, w: 540, h: 230});
    eq(place('card', [540, 230], mac({card: 'toast'})), {x: 842, y: 37, w: 540, h: 230});
    // kept inside the visible frame when the item is near the edge
    eq(place('card', [540, 230], mac({card: 'nudge', items: [{x: 1490, w: 20}, {x: 2580, w: 60}]})), {x: 972, y: 37, w: 540, h: 230});
    // Windows: the nudge is lined up with the pill like every card; Noodle is at its right, above the pill
    const pill = {x: 1328, y: 800, w: 100, h: 40};
    eq(place('card', [540, 230], win({pill, card: 'nudge'})), {x: 888, y: 570, w: 540, h: 230});
});

test('macOS: the nag top right of the visible frame, settings centred on it', () => {
    eq(place('alert-0', [400, 200], mac()), {x: 1112, y: 37, w: 400, h: 200});
    eq(place('settings', [760, 780], mac({active: 1})), {x: 1772, y: 24, w: 760, h: 780});
});

test('the takeover: the message on one screen, stretches on the others', () => {
    eq([0, 1].map(i => takeKind(i, win())), ['main', 'stretch']);
    eq([0, 1].map(i => takeKind(i, mac({active: 1}))), ['stretch', 'main']);
    eq(takeKind(0, win({monitors: win().monitors.slice(0, 1)})), 'both');
});

done();
