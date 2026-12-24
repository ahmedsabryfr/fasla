// The moves of the one panel (core/moves.js) and where it goes (core/panels.js): what both apps draw frame by frame.
import * as M from '../core/moves.js';
import {MOVES} from '../core/motion.js';
import {PANELS, hangRect, middleRect, stageLayout} from '../core/panels.js';
import {done, eq, ok, test} from './harness.js';

const G = {x: 300, floor: 200, h: 160, edge: 30};
const every = (ms, fn) => {
    for (let t = 0; t <= ms; t += 8)
        fn(t);
};
const opaque = v => v >= 0 && v <= 1;

print('moves');

test('opacity never overshoots, in any move and either gear', () => {
    for (const o of [{}, {calm: true}, {reduced: true}]) {
        every(2500, t => {
            for (const p of [M.pour(t, o), M.tuck(t, o)])
                ok(opaque(p.opacity) && opaque(p.words), `${t} ${JSON.stringify(p)}`);
            for (const home of ['bar', 'pill']) {
                for (const f of [M.arrive(t, {...G, home}, o), M.leave(t, {...G, home}, o), M.peek(t, {...G, home}, o)])
                    ok(opaque(f.opacity) && Object.values(f).every(v => typeof v !== 'number' || Number.isFinite(v)), `${home} ${t}`);
            }
            for (const w of [M.grow(t, o), M.turn(t, o)])
                ok(opaque(w.in) && opaque(w.out));
        });
    }
});

test('a lively panel goes a little past its size and comes back, a calm one never does', () => {
    let top = 0, calm = 0;
    every(2500, t => {
        top = Math.max(top, M.pour(t).size);
        calm = Math.max(calm, M.pour(t, {calm: true}).size);
    });
    ok(top > 1.02 && top < 1.08, `${top}`);
    eq([calm, M.pour(2500).size], [1, 1]);
});

test('the words are up within 0.7 s, and every move ends', () => {
    ok(M.pour(700).words === 1, 'words');
    for (const o of [{}, {calm: true}, {reduced: true}]) {
        ok(M.pour(M.pourMs(o), o).done, `pour ${JSON.stringify(o)}`);
        ok(M.tuck(M.tuckMs(o), o).done && M.tuck(M.tuckMs(o), o).size < 1.01, `tuck ${JSON.stringify(o)}`);
        ok(M.grow(1500, o).done && M.turn(1500, o).done);
    }
    eq([M.open(0), M.open(MOVES.open.ms), M.shut(0), M.shut(MOVES.shut.ms)], [0, 1, 1, 0]);
});

test('he hangs head down, flips and lands on his feet; from the pill he climbs, never upside down', () => {
    eq([M.arrive(300, G).rot, M.arrive(300, G).act], [180, 'hang']);
    const end = M.arrive(3000, G);
    eq([end.rot % 360, end.act, Math.round(end.y)], [0, 'stand', 200]);
    ok(Math.abs(M.arrive(859, G).rot - 360) < 2, 'the flip ends upright');
    every(2000, t => ok(M.arrive(t, {...G, home: 'pill', edge: 220}).rot === 0));
    // the calm gear and reduced motion do not flip
    every(2000, t => ok(M.arrive(t, G, {calm: true}).rot === 0 && M.arrive(t, G, {reduced: true}).rot === 0));
});

test('the heads-up goes back up; an ignored one stays', () => {
    ok(M.peek(MOVES.peekHoldMs + 200, G).done);
    every(10000, t => ok(!M.peek(t, G, {stay: true}).done && Math.abs(M.peek(t, G, {stay: true}).rot - 180) <= 4));
});

test('the panel hangs under his chip, inside its screen, whatever the screen', () => {
    for (const kind of Object.keys(PANELS)) {
        for (const area of [{x: 0, w: 1920}, {x: 1920, w: 1200}, {x: -800, w: 800}, {x: 0, w: 420}]) {
            for (const nx of [null, area.x + 40, area.x + area.w / 2, area.x + area.w - 60]) {
                const r = hangRect(kind, {area, edge: 32, nx});
                ok(r.x >= area.x && r.x + r.w <= area.x + area.w, `${kind} ${JSON.stringify([area, nx, r])}`);
                ok(r.nx > r.x && r.nx < r.x + r.w && r.y === 32, `${kind} he is off the panel`);
            }
        }
    }
    const r = hangRect('due', {area: {x: 0, w: 1920}, edge: 32, nx: 1700});
    eq([r.nx, r.x + r.w], [1700, 1798]);
    eq(hangRect('due', {area: {x: 0, w: 1920}, edge: 1000, nx: 1700, home: 'pill'}).y, 1000 - PANELS.due.h);
});

test('the last call stands in the middle', () => {
    const r = middleRect('final', {x: 1920, y: 0, w: 1200, h: 1920});
    eq([r.x + r.w / 2, r.w], [1920 + 600, 640]);
});

test('the break screen fits what it shows on every shape of screen', () => {
    for (const m of [{w: 1280, h: 720}, {w: 1920, h: 1080}, {w: 1200, h: 1920}, {w: 3440, h: 1440}, {w: 900, h: 600}]) {
        for (const c of [false, true]) {
            const l = stageLayout(m, c);
            ok(l.floor - l.fig > l.top.y + l.top.size, `his head is in the clock on ${m.w} x ${m.h}`);
            ok(l.title.y + l.title.size * 1.2 <= l.sub.y + 2 && l.sub.y + l.sub.size * 1.4 < m.h, `the words on ${m.w} x ${m.h}`);
        }
    }
});

done();
