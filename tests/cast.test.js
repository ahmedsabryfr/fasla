// core/cast.js: every app moment has a figure the rig can draw, the look setting is always valid, and the rig in
// core/noodle/ is the one the design folder edits.
import GLib from 'gi://GLib';
import {App} from '../core/app.js';
import {ALL_ANIMS} from '../core/acting/takeover-anims.js';
import * as Cast from '../core/cast.js';
import {BOXES, PRAYER_BOXES, SISTER_BOXES} from '../core/cast-boxes.js';
import * as Copy from '../core/copy.js';
import * as Rig from '../core/noodle/index.js';
import {BY_KEY} from '../core/settings.js';
import {Surfaces, statsHead} from '../core/surfaces.js';
import {boxesJs} from '../tools/cast_boxes.js';
import {done, eq, ok, test} from './harness.js';

const root = GLib.path_get_dirname(GLib.path_get_dirname(GLib.filename_from_uri(import.meta.url)[0]));
const MIN = 60000;
const LOOKS = [null, {face: 'eyes', top: 'bow'}, {face: 'dots', top: 'strands', outfit: 'knit'}, {face: 'eyes', hat: 'beanie', skin: 'tomato'},
    {who: 'sister'}, {who: 'sister', face: 'eyes', outfit: 'rain'}];

print('cast');

test('every moment names a pose, a face and a tray state the rig has', () => {
    for (const [key, c] of Object.entries(Cast.CAST)) {
        ok(Rig.POSES[c.pose], `${key}: no pose ${c.pose}`);
        ok(Rig.TRAY_STATES.includes(c.tray), `${key}: no tray state ${c.tray}`);
        for (const face of Object.keys(Rig.FACES))
            ok(!c.expr || Rig.EXPRESSIONS[face][c.expr], `${key}: ${face} has no ${c.expr}`);
    }
});

test('the map from the proposal: the main moments', () => {
    const at = k => [Cast.CAST[k].pose, Cast.CAST[k].expr];
    eq(at('fresh'), ['fresh', 'fresh']);
    eq(at('slump'), ['slump', 'slump']);
    eq(at('headsUp'), ['watch', 'nudge']);
    eq(at('due'), ['due', 'nudge']);
    eq(at('late'), ['late', 'panic']);
    eq(at('held'), ['held', 'shush']);
    eq(at('brk'), ['brk', 'celebrate']);
    eq(at('final'), ['hip', 'deadpan']);
    eq(at('eye'), ['look', 'lookfar']);
    eq(at('intro'), ['wave', 'fresh']);
    eq(at('paused'), ['seated', 'sleepy']);
});

test('whole body from 140 px, head and chest below, the tease always a bust', () => {
    eq(Cast.figure('late', 150).frame, 'full');
    eq(Cast.figure('late', 139).frame, 'bust');
    eq(Cast.figure('late', 86, {frame: 'full'}).frame, 'full');
    eq(Cast.figure('tease', 400).frame, 'bust');
    // the pose's own face is not passed again
    eq(Cast.figure('fresh').expr, null);
    eq(Cast.figure('snoozed').expr, 'sulk');
    eq(Cast.figure('paused').blink, false);
    eq([Cast.figure('nope').key, Cast.figure('constructor').key], ['fresh', 'fresh']);
});

test('the stretches each have a figure, in the order of the break', () => {
    eq([...Copy.stretches, Copy.walk].map(s => s.cast), Cast.STEPS);
    for (const k of Cast.STEPS)
        ok(Cast.CAST[k], k);
});

test('every moment the surfaces name is in the cast', () => {
    const r = {now: 1_000_000_000_000};
    const files = {};
    const app = new App({
        storage: {read: n => files[n] ?? null, write: (n, d) => { files[n] = d; }},
        sense: () => ({quietReasons: [], idleMs: 10000}), clock: () => r.now,
        config: {eyeEnabled: true, postureEnabled: true},
    });
    const s = new Surfaces({});
    const seen = new Set();
    const look = p => {
        for (const k of [p.bar.cast, p.menu.cast, p.menu.today?.cast, p.panel?.cast, p.hang?.cast, p.take?.step.cast])
            if (k) seen.add(k);
    };
    app.connect((name, data) => name === 'update' ? look(s.picture(app)) : s.event(name, data, app));
    app.start();
    s.intro(app);
    for (let i = 0; i < 80 * 60; i++) {
        r.now += 1000;
        app.tick();
    }
    for (const k of seen)
        ok(Cast.CAST[k], `unknown moment ${k}`);
    for (const k of ['intro', 'fresh', 'lean', 'slump', 'headsUp', 'due', 'late', 'hang', 'wait', 'final', 'warning', 'eye', 'step-stand', 'step-walk', 'done'])
        ok(seen.has(k), `never saw ${k}`);
    for (const ms of [0, 60 * MIN, 100 * MIN, 150 * MIN]) {
        const h = statsHead({sum: {longestSitMs: ms, total: 0, pct: null, skipped: 0, water: 0}, sits: [{start: 0, end: ms}],
            firstDay: false, streak: 0, waterGoal: 8, clock: () => '9:00'});
        ok(Cast.CAST[h.cast], `stats ${h.cast}`);
    }
});

test('the stages: whole figures that fit their slot in every look', () => {
    for (const [name, {height, maxWidth, keys}] of Object.entries(Cast.STAGES)) {
        eq(Cast.stage(name).height, height, `${name} height in the default look`);
        for (const look of LOOKS) {
            const s = Cast.stage(name, look);
            ok(s.width <= maxWidth, `${name} ${JSON.stringify(look)} is ${s.width} wide`);
            ok(s.height >= Cast.FULL_MIN_PX, `${name} ${JSON.stringify(look)} is ${s.height} tall: the face would not read`);
            for (const key of keys) {
                const w = s.height * Cast.ratioOf(key, look, s.height, {frame: 'full'});
                ok(w <= s.width + 0.5, `${key} is ${w} wide in the ${name} slot of ${s.width}`);
            }
        }
    }
});

test('the actor: one frame for every moment, no shadow in the air, everything inside it', () => {
    const [x, y, w, h] = Cast.ACTOR.viewBox.split(' ').map(Number);
    eq([w, h, 100 - x, 240 - y], [Cast.ACTOR.w, Cast.ACTOR.h, Cast.ACTOR.x, Cast.ACTOR.floor]);
    for (const key of Object.keys(Cast.CAST)) {
        const svg = Cast.drawActor(key, null, 160);
        ok(svg.includes(`viewBox="${Cast.ACTOR.viewBox}"`), key);
        const b = BOXES[Cast.CAST[key].pose];
        ok(b[0] >= x && b[1] <= x + w && Math.min(b[2], b[3]) >= y, `${key} is cut`);
    }
    ok(Cast.drawActor('due', null, 160, {air: true}) !== Cast.drawActor('due', null, 160), 'the shadow goes with him');
    ok(Cast.actorKey('due', null, 160) !== Cast.actorKey('due', null, 160, {air: true}));
    const box = Cast.actorBox(160);
    ok(Math.abs(box.floor / box.h - 304 / 310) < 1e-9 && Math.abs(box.x / box.w - .5) < 1e-9);
});

test('make him yours: one choice at a time, and an outfit never hides the head he picked', () => {
    for (const [field, values] of Cast.LOOK_ROWS) {
        for (const v of values) {
            eq(Cast.chosen(Cast.choose(null, field, v), field), v);
            ok(Copy.look[field][1][v], `${field} ${v} has no word`);
        }
    }
    let l = Cast.choose({face: 'eyes'}, 'top', 'bow');
    l = Cast.choose(l, 'outfit', 'hoodie');
    eq([l.face, l.top, l.outfit, l.hat], ['eyes', 'bow', 'hoodie', 'none']);
});

test('him or her: she gets her own clothes, and going back gives him his', () => {
    const his = Cast.normalizeLook({face: 'eyes', top: 'bow', outfit: 'knit'});
    const hers = Cast.choose(his, 'who', 'sister');
    eq([Cast.chosen(hers, 'who'), Cast.normalizeLook(JSON.stringify(hers))], ['sister', hers]);
    eq(Cast.chosen(Cast.choose(hers, 'who', 'noodle'), 'who'), 'noodle');
    ok(!('who' in his) && !('who' in Cast.choose(hers, 'who', 'noodle')), 'a look saved before there was a choice changed');
    ok(!Cast.lookRows(hers).some(([f]) => f === 'top'), 'a head top over her hair');
    for (const [field, values] of Cast.lookRows(hers)) {
        for (const v of values) {
            eq(Cast.chosen(Cast.choose(hers, field, v), field), v, `her ${field}`);
            ok(Copy.look[field][1][v], `${field} ${v} has no word`);
        }
    }
    ok(Cast.figureKey('fresh', his, 160) !== Cast.figureKey('fresh', hers, 160), 'one picture for both');
});

test('her hair and both robes stay inside every frame', () => {
    const [x, y, w] = Cast.ACTOR.viewBox.split(' ').map(Number);
    eq(Object.keys(SISTER_BOXES).sort(), Object.keys(BOXES).sort());
    for (const [who, boxes] of [['sister', SISTER_BOXES], ['noodle', PRAYER_BOXES.noodle], ['sister', PRAYER_BOXES.sister]]) {
        for (const [name, b] of Object.entries(boxes)) {
            const [vx, vy, vw] = Cast.viewBoxOf(name, 'full', {who}, boxes !== SISTER_BOXES);
            ok(vx <= b[0] && vx + vw >= b[1] && vy <= b[2], `${who} ${name} cut in a window`);
        }
    }
    for (const [key, c] of Object.entries(Cast.CAST)) {
        for (const who of ['noodle', 'sister']) {
            const b = c.prayer ? PRAYER_BOXES[who][c.pose] : who === 'sister' ? SISTER_BOXES[c.pose] : BOXES[c.pose];
            ok(b[0] >= x && b[1] <= x + w && b[2] >= y, `${who} ${key} is cut`);
        }
    }
});

test('the look: anything in, a valid look out, the stored default is the default', () => {
    eq(Cast.normalizeLook(null), {face: 'dots', top: 'bare', outfit: 'desk'});
    eq(Cast.normalizeLook('not json'), Cast.normalizeLook({}));
    eq(Cast.normalizeLook(BY_KEY.look.def), Cast.normalizeLook(null));
    eq(Cast.normalizeLook({face: 'eyes', top: 'curl', skin: 'ink', outfit: 'chef', hat: 'none', acc: 'x'}),
        {face: 'eyes', top: 'bare', skin: 'ink', outfit: 'desk', hat: 'none'});
    eq(Cast.normalizeLook([1, 2]), Cast.normalizeLook(null));
    eq(Cast.lookKey('{"outfit":"desk","top":"bare","face":"dots"}'), Cast.lookKey(null));
    eq(Cast.rigLook({hat: 'none'}).hat, null);
    eq(Cast.rigLook({hat: 'beanie'}).hat.style, 'beanie');
    ok(!('hat' in Cast.rigLook({})), 'no hat means the outfit\'s own');
    eq(Cast.LOOK_CHOICES.top, ['bare', 'bow', 'strands']);
});

// The plain outfit (shoes only) is gone: he is always dressed. A look saved while it existed comes back in the default
// outfit, in the app and in the rig.
test('a saved look with the old plain outfit comes back dressed in the default outfit', () => {
    ok(!('plain' in Rig.OUTFITS), 'the rig still has a plain outfit');
    ok(!Cast.LOOK_CHOICES.outfit.includes('plain'), 'plain is still a choice');
    for (const [k, o] of Object.entries(Rig.OUTFITS))
        ok(o.top && Rig.TOPS[o.top.style], `${k}: no top`);
    const saved = '{"face":"eyes","top":"bow","outfit":"plain"}';
    eq(Cast.normalizeLook(saved), {face: 'eyes', top: 'bow', outfit: 'desk'});
    eq(Cast.rigLook(saved).outfit, 'desk');
    eq(Cast.figureKey('fresh', saved), Cast.figureKey('fresh', {face: 'eyes', top: 'bow', outfit: 'desk'}));
    // the rig on its own (the website draws with it directly): an unknown outfit name is the desk outfit
    eq(Rig.resolveLook({outfit: 'plain'}).outfit, Rig.OUTFITS.desk);
    eq(Rig.resolveLook('plain').outfit, Rig.OUTFITS.desk);
    eq(Rig.render('neutral', {face: 'dots', outfit: 'plain'}, {idp: 't'}), Rig.render('neutral', {face: 'dots', outfit: 'desk'}, {idp: 't'}));
});

test('every moment draws in every look, framed by its viewBox', () => {
    for (const key of Object.keys(Cast.CAST)) {
        for (const look of LOOKS) {
            for (const h of [86, 160]) {
                const d = Cast.drawFigure(key, look, h);
                const vb = d.svg.match(/viewBox="([^"]+)"/)[1].split(' ').map(Number);
                ok(Math.abs(vb[2] / vb[3] - d.ratio) < 1e-9, `${key} ratio`);
                ok(!/NaN|undefined/.test(d.svg), `${key} ${JSON.stringify(look)} has NaN`);
            }
        }
        const t = Cast.drawTray(key, {face: 'eyes', top: 'bow', hat: 'chef'});
        ok(t.startsWith('<svg') && !/NaN/.test(t), `${key} tray`);
    }
});

test('the tray head ignores the head top, the hat and the outfit', () => {
    eq(Cast.drawTray('due', {top: 'bow', hat: 'chef', outfit: 'knit', skin: 'egg'}), Cast.drawTray('due', {skin: 'egg'}));
});

test('cache keys: equal for the same picture, different for another', () => {
    eq(Cast.figureKey('upright', null, 104), Cast.figureKey('fresh', null, 104));
    ok(Cast.figureKey('fresh', null, 104) !== Cast.figureKey('fresh', null, 104, {blink: 1}), 'blink');
    ok(Cast.figureKey('fresh', null, 104) !== Cast.figureKey('fresh', {face: 'eyes'}, 104), 'look');
    ok(Cast.figureKey('fresh', null, 104) !== Cast.figureKey('fresh', null, 200), 'frame');
    ok(Cast.trayKey('late', null) !== Cast.trayKey('fresh', null), 'tray');
});

test('a whole figure keeps the floor where it was and its sides inside the drawing', () => {
    for (const [name, b] of Object.entries(BOXES)) {
        const [x, y, w, h] = Cast.viewBoxOf(name, 'full');
        eq(y + h, 246, `${name} floor`);
        ok(x <= b[0] && x + w >= b[1] && y <= b[2], `${name} cut`);
        const [, yh] = Cast.viewBoxOf(name, 'full', {top: 'bow'});
        ok(yh <= b[3], `${name} head top cut`);
    }
    eq(Object.keys(BOXES).sort(), Object.keys(Rig.POSES).sort(), 'a pose without a box');
});

test('core/cast-boxes.js is what tools/make_cast_boxes.js writes (run it after changing a pose)', () => {
    const [, bytes] = GLib.file_get_contents(GLib.build_filenamev([root, 'core', 'cast-boxes.js']));
    ok(new TextDecoder().decode(bytes) === boxesJs(), 'core/cast-boxes.js is stale');
});

// The design folder is where the rig is edited (Noodle Studio); core/noodle/ is the copy both apps load.
// Copy it over with tools/sync_rig.sh after editing.
test('core/noodle/ is the same as design/f-character-25d/noodle/ (run tools/sync_rig.sh)', () => {
    const files = [];
    const walk = rel => {
        const dir = GLib.Dir.open(GLib.build_filenamev([root, 'core', 'noodle', rel]), 0);
        for (let f = dir.read_name(); f; f = dir.read_name()) {
            const r = rel ? `${rel}/${f}` : f;
            if (GLib.file_test(GLib.build_filenamev([root, 'core', 'noodle', r]), GLib.FileTest.IS_DIR))
                walk(r);
            else
                files.push(r);
        }
        dir.close();
    };
    walk('');
    ok(files.length > 20, 'too few rig files');
    const design = GLib.build_filenamev([root, 'design', 'f-character-25d', 'noodle']);
    if (!GLib.file_test(design, GLib.FileTest.IS_DIR))
        return; // a package without the design folder
    for (const f of files) {
        const a = GLib.file_get_contents(GLib.build_filenamev([root, 'core', 'noodle', f]))[1];
        const p = GLib.build_filenamev([design, f]);
        ok(GLib.file_test(p, GLib.FileTest.EXISTS), `${f} is not in the design rig`);
        ok(GLib.compute_checksum_for_bytes(GLib.ChecksumType.SHA1, a) ===
            GLib.compute_checksum_for_bytes(GLib.ChecksumType.SHA1, GLib.file_get_contents(p)[1]), `${f} differs`);
    }
    // and nothing the apps need is missing
    for (const f of ['index.js', 'anim.js', 'kit.js', 'poses/index.js', 'faces/index.js', 'tops/index.js'])
        ok(files.includes(f), `${f} missing`);
});

// His acts, the same way: edited in design/, copied with other import paths.
test('core/acting/ is the same as the acts in design/ (run tools/sync_rig.sh)', () => {
    const text = (...path) => new TextDecoder().decode(GLib.file_get_contents(GLib.build_filenamev([root, ...path]))[1]);
    for (const [from, to] of [['g-animation/motion.js', 'motion.js'], ['g-animation/anims.js', 'anims.js'], ['h-integration/takeover-anims.js', 'takeover-anims.js']]) {
        if (!GLib.file_test(GLib.build_filenamev([root, 'design', from]), GLib.FileTest.EXISTS))
            return; // a package without the design folder
        const want = text('design', from).replaceAll("'../f-character-25d/noodle/", "'../noodle/").replaceAll("'../g-animation/", "'./");
        ok(want === text('core', 'acting', to), `${to} differs`);
    }
});

test('every act the cast names exists', () => {
    for (const [key, c] of Object.entries(Cast.CAST))
        ok(!c.anim || ALL_ANIMS[c.anim], `${key}: no act ${c.anim}`);
});

done();
