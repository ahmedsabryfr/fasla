// core/cast.js: every app moment has a figure the rig can draw, the look setting is always valid, and the rig in
// core/noodle/ is the one the design folder edits.
import GLib from 'gi://GLib';
import {App} from '../core/app.js';
import * as Cast from '../core/cast.js';
import {BOXES} from '../core/cast-boxes.js';
import * as Copy from '../core/copy.js';
import * as Rig from '../core/noodle/index.js';
import {BY_KEY} from '../core/settings.js';
import {Surfaces, statsHead} from '../core/surfaces.js';
import {boxesJs} from '../tools/cast_boxes.js';
import {done, eq, ok, test} from './harness.js';

const root = GLib.path_get_dirname(GLib.path_get_dirname(GLib.filename_from_uri(import.meta.url)[0]));
const MIN = 60000;
const LOOKS = [null, {face: 'eyes', top: 'bow'}, {face: 'dots', top: 'strands', outfit: 'knit'}, {face: 'eyes', hat: 'beanie', skin: 'tomato'}];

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
    eq(at('eye'), ['look', 'lookfar']);
    eq(at('intro'), ['wave', 'fresh']);
    eq(at('paused'), ['seated', 'sleepy']);
});

test('every old pose still gets a figure', () => {
    const [, bytes] = GLib.file_get_contents(GLib.build_filenamev([root, 'core', 'assets', 'manifest.json']));
    const old = Object.keys(JSON.parse(new TextDecoder().decode(bytes)).ratio);
    for (const name of old) {
        const f = Cast.figure(name, 200);
        ok(Cast.CAST[f.key], `${name} -> ${f.key}`);
        ok(f.key !== 'fresh' || ['upright', 'mini-upright'].includes(name), `${name} fell back to fresh`);
    }
    eq(Cast.figure('nope').key, 'fresh');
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
});

test('the stretches each have a figure, in the order of the break', () => {
    eq(Copy.stretches.map(s => s.cast), Cast.STEPS);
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
        for (const k of [p.bar.cast, p.popover.cast, p.card?.cast, p.alert?.cast, p.takeover?.cast.figure, p.takeover?.cast.tease])
            if (k) seen.add(k);
    };
    app.connect((name, data) => name === 'update' ? look(s.picture(app, {screens: 2})) : s.event(name, data, app));
    app.start();
    s.intro(app);
    for (let i = 0; i < 80 * 60; i++) {
        r.now += 1000;
        app.tick();
    }
    for (const k of seen)
        ok(Cast.CAST[k], `unknown moment ${k}`);
    for (const k of ['intro', 'fresh', 'lean', 'slump', 'headsUp', 'due', 'late', 'pressure', 'eye', 'step-stand', 'tease'])
        ok(seen.has(k), `never saw ${k}`);
    for (const ms of [0, 60 * MIN, 100 * MIN, 150 * MIN]) {
        const h = statsHead({sum: {longestSitMs: ms, total: 0, pct: null, skipped: 0, water: 0}, sits: [{start: 0, end: ms}],
            firstDay: false, streak: 0, waterGoal: 8, clock: () => '9:00'});
        ok(Cast.CAST[h.cast], `stats ${h.cast}`);
    }
});

test('every moment a surface shows is one its stage makes room for', () => {
    const r = {now: 1_000_000_000_000, quiet: []};
    const files = {};
    const app = new App({
        storage: {read: n => files[n] ?? null, write: (n, d) => { files[n] = d; }},
        sense: () => ({quietReasons: r.quiet, idleMs: 10000}), clock: () => r.now,
        config: {eyeEnabled: true, postureEnabled: true},
    });
    const s = new Surfaces({});
    const seen = {popover: new Set(), nudge: new Set(), nag: new Set(), pressure: new Set(), toast: new Set()};
    const look = p => {
        seen.popover.add(p.popover.cast);
        if (p.card?.kind === 'nudge')
            seen.nudge.add(p.card.cast);
        if (p.card?.kind === 'toast')
            seen.toast.add(p.card.cast);
        if (p.alert)
            seen[p.alert.kind].add(p.alert.cast);
    };
    app.connect((name, data) => name === 'update' ? look(s.picture(app, {screens: 2})) : s.event(name, data, app));
    app.start();
    s.intro(app);
    const run = sec => {
        for (let i = 0; i < sec; i++) {
            r.now += 1000;
            app.tick();
        }
    };
    run(80 * 60);
    // a held break, owed after the call, and a snooze, a hold and done for today
    r.quiet = ['mic'];
    run(60 * 60);
    r.quiet = [];
    run(5 * 60);
    s.act(app, 'snooze');
    run(60);
    s.act(app, 'hold', 30);
    run(60);
    s.act(app, 'pause');
    run(60);
    for (const k of ['popover', 'nudge', 'nag', 'pressure'])
        for (const key of seen[k])
            ok(Cast.STAGES[k].keys.includes(key), `${k} shows ${key}, its stage has no room for it`);
    for (const k of ['fresh', 'lean', 'slump', 'due', 'late', 'brk', 'paused'])
        ok(seen.popover.has(k), `the popover never showed ${k}`);
    ok(seen.nudge.has('due') && seen.nudge.has('owed'), `nudge: ${[...seen.nudge]}`);
    eq(Cast.toastStage('intro'), 'toastWhole');
    eq(Cast.toastStage('done'), 'toastWhole');
    for (const key of seen.toast)
        ok(['intro', 'done'].includes(key) === (Cast.toastStage(key) === 'toastWhole'), `${key}: only the hello and a finished break stand whole`);
    for (const ms of [0, 60 * MIN, 100 * MIN, 150 * MIN]) {
        const h = statsHead({sum: {longestSitMs: ms, total: 0, pct: null, skipped: 0, water: 0}, sits: [{start: 0, end: ms}],
            firstDay: false, streak: 0, waterGoal: 8, clock: () => '9:00'});
        ok(Cast.STAGES.stats.keys.includes(h.cast), `stats ${h.cast}`);
    }
});

test('the stages: the proposal\'s sizes, whole figures that fit their slot in every look', () => {
    const want = {popover: 164, nudge: 172, nag: 196, pressure: 170, toast: 72, toastWhole: 140, stats: 190};
    for (const [name, height] of Object.entries(want)) {
        const def = Cast.stage(name);
        eq(def.height, height, `${name} height in the default look`);
        for (const look of LOOKS) {
            const s = Cast.stage(name, look);
            if (name === 'toast') {
                eq(s, {height: 72, width: 72, frame: 'bust'}, 'toast');
                continue;
            }
            eq(s.frame, 'full', name);
            ok(s.width <= Cast.STAGES[name].maxWidth, `${name} ${JSON.stringify(look)} is ${s.width} wide`);
            ok(s.height >= Cast.FULL_MIN_PX, `${name} ${JSON.stringify(look)} is ${s.height} tall: the face would not read`);
            for (const key of Cast.STAGES[name].keys) {
                const w = s.height * Cast.ratioOf(key, look, s.height, {frame: 'full'});
                ok(w <= s.width + 0.5, `${key} is ${w} wide in the ${name} slot of ${s.width}`);
                eq(Cast.figure(key, s.height, {frame: s.frame}).frame, 'full', `${name} ${key}`);
            }
        }
    }
    // the slot does not change with the pose: the layout around him stays put
    eq(Cast.stage('popover', null), Cast.stage('popover', {face: 'eyes'}));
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

done();
