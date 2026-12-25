// The presentation model: what every surface shows, scenario by scenario, on a clock the test moves.
import {App} from '../core/app.js';
import * as Copy from '../core/copy.js';
import {PANELS} from '../core/panels.js';
import {Surfaces, TIMES, statsHead, stretchPlan} from '../core/surfaces.js';
import {Updates} from '../core/updates.js';
import {done, eq, ok, test} from './harness.js';

const MIN = 60000;

// An App and its Surfaces, wired the way a platform wires them.
function rig({config = {eyeEnabled: false, postureEnabled: false}, caps = {}, settings = {}, now = 1_000_000_000_000} = {}) {
    const r = {now, quiet: [], idle: 10000};
    const files = {};
    r.app = new App({
        storage: {read: n => files[n] ?? null, write: (n, d) => { files[n] = d; }},
        sense: () => ({quietReasons: r.quiet, idleMs: r.idle}),
        clock: () => r.now, config,
    });
    r.s = new Surfaces(caps);
    Object.assign(r.s.settings, settings);
    r.sounds = [];
    r.app.connect((name, data) => {
        if (name === 'update') {
            r.p = r.s.picture(r.app);
            r.sounds.push(...r.p.sounds);
        } else {
            r.s.event(name, data, r.app);
        }
    });
    r.app.start();
    r.run = seconds => {
        for (let i = 0; i < seconds; i++) {
            r.now += 1000;
            r.app.tick();
        }
    };
    // tick until the picture has what pred wants
    r.until = (pred, max = 7200) => {
        for (let i = 0; i < max && !pred(r.p); i++)
            r.run(1);
        ok(pred(r.p), 'never happened');
    };
    r.act = (name, arg) => {
        r.s.act(r.app, name, arg);
        r.app.refresh();
    };
    return r;
}

const labels = list => list.map(b => b.label);

print('surfaces');

test('most of the hour: his face and a line, no number, nothing on screen', () => {
    const r = rig();
    r.run(25 * 60);
    eq([r.p.bar.text, r.p.bar.tone, r.p.bar.cast, r.p.bar.line], ['', 'rest', 'lean', .5]);
    eq(r.p.bar.tooltip, 'Fasla · 25 min, then we both stand up');
    eq([r.p.panel, r.p.hang, r.p.take, r.p.dim], [null, null, null, false]);
});

test('the minutes show up for the last ten, or always with the setting', () => {
    const r = rig();
    r.run(39 * 60);
    eq(r.p.bar.text, '');
    r.run(3 * 60);
    eq([r.p.bar.text, r.p.bar.cast], ['8m', 'slump']);
    const all = rig({settings: {'bar-number': true}});
    all.run(60);
    eq(all.p.bar.text, '49m');
});

test('two minutes before: he looks out of the bar and goes back up; not in a call', () => {
    const r = rig();
    r.until(p => p.hang);
    eq([r.p.hang.stay, r.p.hang.cast, r.p.bar.text, r.p.bar.tone, r.p.panel], [false, 'hang', '2m', 'soon', null]);
    r.run(TIMES.peekSec);
    eq([r.p.hang, r.p.bar.text], [null, '2m']);
    const q = rig();
    q.quiet = ['mic'];
    let seen = 0;
    for (let i = 0; i < 50 * 60; i++) {
        q.run(1);
        seen += q.p.hang ? 1 : 0;
    }
    eq(seen, 0, 'he looked out during a call');
});

test('due: six words, a button, a snooze with its dots, a line that drains', () => {
    const r = rig();
    r.until(p => p.panel);
    const c = r.p.panel;
    eq([c.kind, c.title, c.sub, c.every, c.middle, c.calm], ['due', 'Up. Both of us.', 'That was 50 minutes.', false, false, false]);
    eq(labels(c.buttons), ['Stand up', '5 min']);
    eq(c.buttons[1].dots, {left: 2, total: 2});
    eq([r.p.bar.text, r.p.bar.tone], ['now', 'due']);
    r.run(11);
    ok(Math.abs(r.p.panel.fuse.share - .5) < .01, `half the line left, ${r.p.panel.fuse.share}`);
    eq(r.p.panel.fuse.seconds, 10);
    eq(r.p.panel.id, c.id, 'the same card all along');
});

test('ignored: the card folds and he stays hanging, until he comes out bigger on every screen', () => {
    const r = rig();
    r.until(p => p.panel);
    r.run(TIMES.dueSec + 1);
    eq([r.p.panel, r.p.hang.stay, r.p.hang.cast], [null, true, 'wait']);
    r.until(p => p.panel);
    const c = r.p.panel;
    eq([c.kind, c.every, r.p.hang, r.p.bar.text, r.p.bar.tone], ['late', true, null, '3m late', 'late']);
    eq([labels(c.buttons), c.link.label, c.fuse], [['Stand up', '5 min'], 'Skip', null]);
    eq(r.sounds, [], 'nothing knocks unless it is asked to');
});

test('the last call: the same panel, in the middle, the room dims; then ten seconds of warning', () => {
    const r = rig();
    r.until(p => p.panel?.kind === 'late');
    const stage = r.p.panel.stage;
    r.until(p => p.panel?.kind === 'final');
    let c = r.p.panel;
    eq([c.stage, c.middle, r.p.dim, r.p.grey, labels(c.buttons), c.link.label], [stage, true, true, false, ['Stand up'], 'Skip it']);
    r.until(p => p.panel?.kind === 'warning');
    c = r.p.panel;
    eq([c.stage, c.big, r.p.dim, labels(c.buttons)], [stage, '10', true, ['Go now', 'In a call']]);
    r.run(4);
    eq([r.p.panel.big, r.p.panel.id], ['6', c.id]);
    r.run(6);
    eq([r.p.panel, r.p.take.forced, r.p.dim], [null, true, false]);
});

test('"In a call" on the warning holds the break, and it is owed after', () => {
    const r = rig();
    r.until(p => p.panel?.kind === 'warning');
    r.act('hold', 30);
    r.run(1);
    eq([r.p.panel, r.p.take, r.p.bar.tone, r.p.bar.dot], [null, null, 'held', 'pasta']);
});

test('snooze: the card goes, the chip counts, one dot is used up', () => {
    const r = rig();
    r.until(p => p.panel);
    r.act('snooze');
    eq([r.p.panel, r.p.hang, r.p.bar.text, r.p.bar.tone, r.p.bar.cast], [null, null, '5m', 'soon', 'snoozed']);
    r.until(p => p.panel);
    eq(r.p.panel.buttons[1].dots, {left: 1, total: 2});
    r.act('snooze');
    r.until(p => p.panel);
    eq(labels(r.p.panel.buttons), ['Stand up']);
});

test('gentle: a card, twice, on one screen, and never the screen itself', () => {
    const r = rig({config: {eyeEnabled: false, postureEnabled: false, strictness: 'gentle'}});
    r.until(p => p.panel?.kind === 'late');
    eq([r.p.panel.every, !!r.p.panel.fuse], [false, true]);
    r.run(TIMES.dueSec + 1);
    for (let i = 0; i < 60 * 60; i++) {
        r.run(1);
        ok(!r.p.panel && !r.p.take && !r.p.dim, 'something else came up');
    }
    eq([r.p.hang.stay, r.p.bar.tone], [true, 'late']);
});

test('strict: no snooze, and no way out of the break before it ends', () => {
    const r = rig({config: {eyeEnabled: false, postureEnabled: false, strictness: 'strict'}});
    r.until(p => p.panel);
    eq(labels(r.p.panel.buttons), ['Stand up']);
    r.act('startBreak');
    r.run(60);
    ok(!r.p.take.dock.some(b => b.id === 'leave'), 'a leave button');
    eq([r.p.take.esc.holdMs, r.p.take.esc.text], [0, Copy.stage.locked]);
    r.act('leaveBreak');
    ok(r.p.take, 'left all the same');
    // a break nobody asked for yet can be left
    const early = rig({config: {strictness: 'strict'}});
    early.run(60);
    early.act('startBreak');
    early.act('leaveBreak');
    eq(early.p.take, null);
});

test('the colour drains only where the setting is on and works', () => {
    const grey = (caps, settings) => {
        const r = rig({caps, settings});
        r.until(p => p.panel?.kind === 'final');
        return r.p.grey;
    };
    eq([grey({}, {}), grey({}, {grayscale: true}), grey({grey: 'never'}, {grayscale: true})], [false, true, false]);
});

test('knocks when a card grows, with the setting', () => {
    const r = rig({settings: {'sound-grow': true}});
    r.until(p => p.panel?.kind === 'warning');
    eq(r.sounds, ['dialog-warning', 'dialog-warning']);
});

test('the break: one stretch at a time, the ring fills, then a walk with a big clock', () => {
    const r = rig();
    r.run(60);
    r.act('startBreak');
    let t = r.p.take;
    eq([t.step.title, t.step.cast, t.step.ring, t.clock, r.p.bar.tone, r.p.bar.text], [['Stand', 'up.'], 'step-stand', 0, '5:00', 'brk', '']);
    r.run(10);
    eq(r.p.take.step.ring, .5);
    r.run(11);
    eq([r.p.take.step.title, r.p.take.clock], [['Reach', 'up.'], '4:39']);
    r.act('nextStretch');
    eq(r.p.take.step.title, ['Lean', 'over.']);
    r.until(p => p.take.step.clock);
    t = r.p.take;
    eq([t.step.title, t.step.colour, t.clock], [['Now', 'walk.'], 'sky', '']);
    ok(!t.dock.some(b => b.id === 'next'), 'nothing after the walk');
    r.until(p => p.take?.step.id === 'end');
    eq([r.p.take.step.title, r.p.take.dock], [['You look', 'taller.'], []]);
});

test('how the stretches fill a break', () => {
    const cast = min => stretchPlan(min * 60).map(s => s.cast);
    eq(cast(1), ['step-stand', 'step-reach', 'step-lean']);
    eq(cast(2), ['step-stand', 'step-reach', 'step-lean']);
    eq(cast(5), ['step-stand', 'step-reach', 'step-lean', 'step-cross', 'step-neck', 'step-walk']);
    for (const min of [1, 2, 3, 5, 6, 30])
        ok(Math.abs(stretchPlan(min * 60).reduce((a, s) => a + s.sec, 0) - min * 60) < .01, `${min} min does not add up`);
});

test('the break over: the done sound, the panel does not repeat it, the streak on the day it grows', () => {
    const r = rig();
    r.run(60);
    r.act('startBreak');
    r.until(p => p.take?.step.id === 'end');
    eq(r.p.take.step.sub, 'Day one of a streak.');
    r.until(p => !p.take);
    eq([r.p.panel, r.sounds], [null, ['complete']]);
    r.run(60);
    r.act('startBreak');
    r.until(p => p.take?.step.id === 'end');
    eq(r.p.take.step.sub, 'Your screen is back.');
    const quiet = rig({settings: {sounds: false}});
    quiet.run(60);
    quiet.act('startBreak');
    quiet.until(p => !p.take);
    eq(quiet.sounds, []);
});

test('leaving: a skip before halfway says nothing, after it counts and says so', () => {
    const r = rig();
    r.until(p => p.panel);
    r.act('startBreak');
    eq(r.p.take.dock.find(b => b.id === 'leave').label, 'Leave early');
    r.act('leaveBreak');
    eq([r.p.panel, r.p.take, r.app.day().skipped], [null, null, 1]);
    r.run(60);
    r.act('startBreak');
    r.run(151);
    eq(r.p.take.dock.find(b => b.id === 'leave').label, 'Finish now');
    r.act('leaveBreak');
    eq([r.p.panel.kind, r.p.panel.title, r.app.day().taken], ['done', ['You look', 'taller.'], 1]);
    r.run(TIMES.noteSec + 1);
    eq(r.p.panel, null);
});

test("I'm in a meeting: the break folds, and is owed when it is over", () => {
    const r = rig();
    r.until(p => p.panel);
    r.act('startBreak');
    r.run(5);
    r.act('meeting');
    r.run(1);
    eq([r.p.take, r.p.bar.tone, r.p.bar.dot], [null, 'held', 'pasta']);
    r.act('releaseHold');
    r.until(p => p.panel);
    eq([r.p.panel.kind, r.p.panel.title], ['owed', "Call's over.\nYou owe me one."]);
});

test('typing during the break gets a word now and then', () => {
    const r = rig();
    r.run(60);
    r.act('startBreak');
    for (let i = 0; i < 3; i++)
        r.s.key(r.app);
    r.app.refresh();
    eq(r.p.take.tease, "3 keys. Your hands aren't on a break either.");
});

test('a call: he whispers in the bar, one dot when a break waits, and the panel only after', () => {
    const r = rig();
    r.run(60);
    r.quiet = ['mic'];
    r.run(60);
    eq([r.p.bar.tone, r.p.bar.text, r.p.bar.dot, r.p.menu.line], ['held', '', null, 'your mic is live, so I whisper']);
    r.run(50 * 60);
    eq([r.p.bar.dot, r.p.panel, r.p.menu.big], ['pasta', null, 'Shh.']);
    r.quiet = [];
    r.until(p => p.panel);
    eq([r.p.panel.kind, r.p.panel.cast], ['owed', 'owed']);
});

test('eyes: calm, nothing to click, the chip counts', () => {
    const r = rig({config: {postureEnabled: false}});
    r.until(p => p.panel);
    const c = r.p.panel;
    eq([c.kind, c.calm, c.title, c.buttons, r.p.bar.tone, r.p.bar.text], ['eye', true, c.title, [], 'eye', '20']);
    r.run(12);
    eq(r.p.bar.text, '8');
    r.run(10);
    eq([r.p.panel, r.p.bar.tone], [null, 'rest']);
});

test('water: off until it is turned on, then only the chip asks, and a click counts a glass', () => {
    const off = rig();
    let asked = 0;
    for (let i = 0; i < 49 * 60; i++) {
        off.run(1);
        asked += off.p.bar.tone === 'water' ? 1 : 0;
    }
    eq([asked, off.p.menu.rows.some(x => x.id === 'water')], [0, false]);

    const r = rig({config: {eyeEnabled: false, postureEnabled: false, waterEnabled: true, waterEveryMin: 30}});
    r.until(p => p.bar.click);
    eq([r.p.bar.text, r.p.bar.tone, r.p.bar.click, r.p.panel], ['water?', 'water', 'water', null]);
    r.act(r.p.bar.click);
    eq([r.p.bar.text, r.p.bar.click, r.app.day().water], ['1 of 8', null, 1]);
    r.run(TIMES.drankSec);
    eq(r.p.bar.tone, 'rest');
});

test('the first run: hello, then the switches, and only what was changed is saved', () => {
    const r = rig();
    const saved = [];
    r.s.save = c => saved.push(c);
    r.run(3);
    ok(r.s.intro(r.app));
    r.app.refresh();
    eq([r.p.panel.kind, r.p.panel.title, r.p.panel.sub], ['hello', ["Hi. I'm", 'Noodle.'], 'I live up here\nand copy your spine.']);
    const stage = r.p.panel.stage;
    r.act('firstNext');
    eq([r.p.panel.kind, r.p.panel.stage === stage, r.p.panel.tiles.map(t => [t.label, t.on])],
        ['watch', true, [['Breaks', true], ['Eyes', true], ['Water', false], ['Prayer', true]]]);
    r.act('firstToggle', 'water-enabled');
    eq(r.p.panel.tiles[2].on, true);
    r.act('firstDone');
    eq([r.p.panel, saved], [null, [{'water-enabled': true}]]);
    const pill = rig({caps: {home: 'pill'}});
    pill.s.intro(pill.app);
    pill.app.refresh();
    ok(pill.p.panel.sub.startsWith('I live down here'), pill.p.panel.sub);
});

test('the posture wiggle: a new id, and he stands up straight for a moment', () => {
    const r = rig({config: {eyeEnabled: false}});
    r.run(10 * 60);
    ok(r.p.bar.wiggle > 0 && r.p.bar.wiggling && r.p.bar.cast === 'straighten', 'wiggle');
    r.run(2);
    eq(r.p.bar.wiggling, false);
});

// ---- the menu

test('the menu leads with what is next, sorted by when', () => {
    const r = rig({config: {postureEnabled: false, waterEnabled: true}});
    r.run(31 * 60);
    const m = r.p.menu;
    eq([m.big, m.line, m.go.label], ['19 min', 'then we both stand up', 'Stand up now']);
    eq(m.rows.map(x => [x.id, x.value, x.first]), [['eyes', '9 min', true], ['up', '19 min', false], ['water', '0 of 8', false]]);
    eq([labels(m.quick), labels(m.foot)], [['In a call', 'Done today'], ['Today', 'Noodle', 'Settings']]);
    r.run(15 * 60);
    eq(r.p.menu.rows.map(x => [x.id, x.value]).slice(0, 2), [['up', '4 min'], ['eyes', 'after the break']]);
});

test('the menu when a break is due, on hold, and done for today', () => {
    // "Done for today" ends at 4 in the morning, local time, so start at noon wherever the test runs.
    const noon = new Date(1_000_000_000_000);
    noon.setHours(12, 0, 0, 0);
    const r = rig({now: noon.getTime()});
    r.until(p => p.panel);
    eq([r.p.menu.big, r.p.menu.go.label, labels(r.p.menu.quick)], ['Now', 'Stand up', ['5 min', 'Skip']]);
    r.act('skip');
    r.act('hold');
    eq([r.p.menu.big, r.p.menu.line, r.p.menu.quick[0].label], ['30 min', 'of quiet. I heard you.', "Call's over"]);
    r.act('releaseHold');
    eq([r.p.menu.quick[0].label, r.p.menu.quick[0].enabled], ['In a call', false]);
    r.act('pause');
    r.run(3 * 60 * 60);
    eq([r.p.bar.text, r.p.bar.tone, r.p.panel, r.p.menu.big, r.p.menu.go, r.p.menu.rows.length],
        ['', 'off', null, 'Done', {label: "I'm back", action: 'resume'}, 0]);
});

test('breaks switched off: the eyes go on, nothing is ever due', () => {
    const r = rig({config: {postureEnabled: false, moveEnabled: false}});
    let eyes = 0;
    r.app.connect(name => { eyes += name === 'eye' ? 1 : 0; });
    r.run(125 * 60);
    eq([eyes, r.p.take, r.p.menu.go, r.p.menu.line, r.p.bar.line], [6, null, null, 'then we look out of a window', null]);
});

test('Today: in the same menu, how often, the day as hills, the week', () => {
    const r = rig();
    r.until(p => p.panel);
    r.act('startBreak');
    r.until(p => !p.take);
    r.run(30 * 60);
    eq(r.p.menu.today, null);
    r.act('page', 'today');
    const t = r.p.menu.today;
    eq([t.big, t.line, t.hills.length, t.hills[0].taken, t.hills[1].open, t.week.length], ['Once', 'you stood up today', 2, true, true, 7]);
    eq([t.hills[0].longest, t.hills[0].label, t.hills[0].hot], [true, '50 min', false]);
    ok(t.hills[0].x0 === 0 && t.hills[0].x1 < t.hills[1].x0 && t.hills[1].x1 === 1, JSON.stringify(t.hills));
    eq([t.week[6].day, t.week[6].n, t.week[6].met, t.week[0].empty], ['Now', 1, true, true]);
    r.s.menuOpened();
    r.app.refresh();
    eq(r.p.menu.page, 'main', 'it opens on the first page');
});

test('a sit over an hour and a half gets a word', () => {
    const r = rig({config: {eyeEnabled: false, postureEnabled: false}});
    r.quiet = ['video'];
    r.run(112 * 60);
    r.act('page', 'today');
    eq([r.p.menu.today.hills[0].label, r.p.menu.today.hills[0].hot, r.p.menu.today.big], ['1 h 52, ouch', true, 'Not yet']);
});

// ---- a new version

function newer(caps) {
    const r = rig({caps});
    r.s.updates = new Updates('0.1.3');
    r.s.updates.load(null, r.now);
    r.s.updates.checked(r.now, {version: '0.1.4', notes: 'One\nTwo'});
    r.run(60);
    return r;
}

test('a new version: a dot, a row, one calm panel that turns; GNOME stops at the first step', () => {
    const r = newer({update: 'install'});
    eq([r.p.bar.dot, r.p.menu.rows.at(-1).id], ['mint', 'update']);
    r.act('updateShow');
    let c = r.p.panel;
    eq([c.kind, c.calm, c.kicker, c.title, labels(c.buttons)], ['update', true, 'Version 0.1.4', "There's a newer me.", ["See what's new", 'Later']]);
    r.act('updateSee');
    eq([r.p.panel.stage === c.stage, r.p.panel.kind, r.p.panel.notes, r.p.panel.buttons[0].label], [true, 'notes', ['One', 'Two'], 'Update now']);
    r.act('updateNow');
    r.s.updateProgress(5e6, 1e7);
    r.app.refresh();
    c = r.p.panel;
    eq([c.phase, c.fuse.share, c.buttons], ['working', .5, []]);
    r.s.updateFailed(r.app);
    r.app.refresh();
    eq([r.p.panel.phase, labels(r.p.panel.buttons)], ['failed', ['Try again', 'Later']]);

    const g = newer({update: 'notice'});
    g.act('updateShow');
    eq([g.p.panel.buttons[0].action, g.p.panel.link.label], ['updateNow', 'Skip this version']);
    ok(g.s.act(g.app, 'updateNow'), 'opens the release page');
    g.app.refresh();
    eq(g.p.panel, null);
});

test('every panel has a size, every word fits a line that exists', () => {
    for (const k of ['due', 'owed', 'late', 'final', 'warning', 'done', 'away', 'eye', 'hello', 'watch', 'update', 'notes', 'menu'])
        ok(PANELS[k].w > 0 && PANELS[k].h > PANELS[k].text[1], k);
    for (const list of [Copy.due, Copy.owed, Copy.late, Copy.final])
        for (const c of list)
            ok(c.title.split('\n').every(l => l.length <= 16), c.title);
});

test('the history headline', () => {
    const h = statsHead({sum: {longestSitMs: 100 * MIN, total: 3, taken: 2, pct: 2 / 3, skipped: 1, water: 2},
        sits: [{start: 0, end: 100 * MIN}], firstDay: false, streak: 2, waterGoal: 8, clock: () => '9:00'});
    eq([h.cast, h.quip, h.when], ['sit-late', "That one hurt. Don't beat it.", '9:00 to 9:00']);
    eq(h.tiles.map(t => t.cap), ['times up', 'streak', 'skipped', 'glasses']);
    eq(Copy.verdict(30 * 1000), 'Nothing on record yet. A clean sheet.');
    eq(Copy.verdict(55 * MIN), 'Under an hour. Your spine sends its regards.');
});

test('a break that waits for a call to end comes before the eyes in the menu', () => {
    const r = rig({config: {eyeEnabled: true, postureEnabled: false}});
    r.quiet = ['mic'];
    r.until(p => p.menu.big === 'Shh.');
    r.run(60);
    eq(r.p.menu.rows.map(x => [x.id, x.value, x.first]), [['up', 'now', true], ['eyes', Copy.menu.after, false]]);
});

test('the bigger card says it when one snooze is left', () => {
    const r = rig();
    const say = () => r.p.panel.buttons.find(b => b.action === 'snooze')?.label;
    r.until(p => p.panel?.kind === 'late');
    eq(say(), '5 min');
    r.act('snooze');
    r.until(p => p.panel?.kind === 'late');
    eq(say(), 'Last 5');
});

done();
