// The presentation model: what every surface shows, scenario by scenario, on a clock the test moves.
import {App} from '../core/app.js';
import * as Copy from '../core/copy.js';
import {Surfaces, TIMES, statsHead} from '../core/surfaces.js';
import {done, eq, ok, test} from './harness.js';

const MIN = 60000;

// An App and its Surfaces, wired the way a platform wires them.
function rig({config = {eyeEnabled: false, postureEnabled: false}, caps = {}, settings = {}, screens = 2, now = 1_000_000_000_000} = {}) {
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
            r.p = r.s.picture(r.app, {screens});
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

const row = (p, id) => p.popover.rows.find(x => x.id === id);

print('surfaces');

test('calm: the bar counts down, the popover offers a break, nothing else is up', () => {
    const r = rig();
    r.run(60);
    eq([r.p.bar.text, r.p.bar.cls, r.p.bar.pose], ['49m', 'fresh', 'upright']);
    eq(r.p.bar.tooltip, 'Fasla · 49 min till you stand up');
    eq([r.p.card, r.p.alert, r.p.takeover], [null, null, null]);
    eq([r.p.popover.go.visible, r.p.popover.go.label], [true, "Break now, I'm standing"]);
    eq([row(r.p, 'snooze').visible, row(r.p, 'skip').visible, row(r.p, 'hold').visible, row(r.p, 'pause').visible], [false, false, true, true]);
    eq(row(r.p, 'pause').title, 'Done for today');
});

test('the popover footer: Stats, Make him yours (greyed until it has a screen), Settings; no stats or settings rows', () => {
    const r = rig();
    r.run(60);
    const f = r.p.popover.foot;
    eq(f.map(b => [b.id, b.title, b.enabled, b.action]), [
        ['stats', 'Stats', true, 'openStats'], ['look', 'Make him yours', false, 'openLook'], ['settings', 'Settings', true, 'openSettings']]);
    eq(f.map(b => b.icon), ['stats', 'look', 'settings']);
    ok(f.every(b => b.name), 'every footer button has a name for screen readers');
    eq(r.p.popover.rows.map(x => x.id), ['snooze', 'skip', 'hold', 'pause', 'update']);
});

test('due: the hour bar and the numbers step aside for Snooze and Skip', () => {
    const r = rig();
    r.run(60);
    eq([r.p.popover.cycle.visible, r.p.popover.tilesVisible], [true, true]);
    r.until(p => p.card?.kind === 'nudge');
    eq([r.p.popover.cycle.visible, r.p.popover.tilesVisible], [false, false]);
    ok(row(r.p, 'skip').visible && row(r.p, 'snooze').visible, 'snooze and skip');
    r.act('startBreak');
    eq(r.p.popover.tilesVisible, true, 'on a break');
});

test('due: the nudge, with its kicker, minutes on the button, snooze, and it lets go after 20 s', () => {
    const r = rig();
    r.until(p => p.card?.kind === 'nudge');
    const c = r.p.card;
    eq(c.kicker, 'MINUTE 50 · BREAK IS DUE');
    eq(c.buttons.map(b => b.label), ['Start break, 5 min', '5 more minutes']);
    eq(c.snoozesLeft, '2 snoozes left');
    eq(c.letGo, "I'll let go in 20 s");
    r.run(5);
    eq(r.p.card.letGo, "I'll let go in 15 s");
    r.run(TIMES.nudgeSec);
    eq(r.p.card, null, 'nudge after 20 s');
    eq(r.p.popover.go.label, "Start the break, I'm standing");
    ok(row(r.p, 'skip').visible && row(r.p, 'snooze').visible, 'skip and snooze rows when due');
});

test('ignored: the nag with its kicker and the other-screen line, then pressure, with a sound each', () => {
    const r = rig();
    r.run(50 * 60 + 3 * 60 + 1);
    const a = r.p.alert;
    eq([a.kind, a.kicker], ['nag', 'IGNORED FOR 3 MINUTES']);
    eq(a.buttons.map(b => b.label), ['Start break, 5 min', 'Last 5 min', 'Skip']);
    eq(a.otherScreen, Copy.cards.otherScreen);
    r.run(5 * 60);
    eq([r.p.alert.kind, r.p.alert.kicker, r.p.glow, r.p.grey], ['pressure', 'LEVEL 4 OF 5 · 8 MIN OVERDUE', true, true]);
    ok(/^Takeover in \d:\d\d$/.test(r.p.alert.counter), r.p.alert.counter);
    eq(r.sounds, ['dialog-warning', 'dialog-warning']);
});

test('one screen: no other-screen line', () => {
    const r = rig({screens: 1});
    r.run(50 * 60 + 3 * 60 + 1);
    eq(r.p.alert.otherScreen, null);
});

test('the colour line only where the screen loses its colour', () => {
    const first = caps => {
        const r = rig(caps);
        r.run(50 * 60 + 8 * 60 + 1);
        return r;
    };
    ok(/colour is leaving/.test(first({caps: {grey: 'always'}}).p.alert.body), 'GNOME');
    const mac = first({caps: {grey: 'never'}});
    ok(!/colour/.test(mac.p.alert.body) && !mac.p.grey && mac.p.glow, 'macOS');
    ok(!/colour/.test(first({caps: {grey: 'setting'}}).p.alert.body), 'Windows, grey off');
    const win = first({caps: {grey: 'setting'}, settings: {grayscale: true}});
    ok(/colour is leaving/.test(win.p.alert.body) && win.p.grey, 'Windows, grey on');
});

test('the takeover: words, the clock, the Esc line, teasing, and the steps', () => {
    const r = rig();
    r.until(p => p.takeover);
    const t = r.p.takeover;
    ok(t && t.forced, 'forced takeover');
    eq([t.kicker, t.title, t.clock, t.clockCap], ['TAKEOVER · IGNORED FOR 15 MINUTES', 'GET UP.', '5:00', 'of your 5 minutes']);
    eq(t.esc.text, Copy.takeover.escForced(0));
    eq([r.p.card, r.p.alert], [null, null]);
    for (let i = 0; i < 3; i++)
        r.s.key(r.app);
    ok(/keystrokes/.test(r.s.picture(r.app).takeover.tease), 'tease after 3 keys');
    eq(t.stretch.steps.map(s => s.state), ['on', '', '', '', '']);
    r.run(25);
    eq(r.p.takeover.stretch.steps.map(s => s.state), ['done', 'on', '', '', '']);
    r.run(150);
    eq(r.p.takeover.esc.text, Copy.takeover.escHalf);
    ok(r.sounds.includes('dialog-warning'), 'warning sound at the takeover');
});

test('a chosen break that ends: the taken toast and the complete sound', () => {
    const r = rig();
    r.run(60);
    r.act('startBreak');
    eq(r.p.takeover.title, 'Go. Be vertical.');
    eq(r.p.popover.go.visible, false);
    r.run(5 * 60 + 1);
    eq(r.p.takeover, null);
    ok(Copy.ended.taken.includes(r.p.card.title), r.p.card.title);
    eq(r.sounds, ['complete']);
});

test('an early break left at once is cancelled, and says so', () => {
    const r = rig();
    r.run(60);
    r.act('startBreak');
    r.act('leaveBreak');
    eq(r.p.card.title, Copy.ended.cancelled[0]);
    eq(r.p.card.pose, 'upright');
});

test('feedback toasts after snooze, hold, release, pause and resume, and none with the setting off', () => {
    const r = rig();
    r.run(50 * 60 + 1);
    r.act('snooze');
    eq([r.p.card.kind, r.p.card.title, r.p.card.pose, r.p.card.cast], ['toast', Copy.said.snoozed(5), 'slump', 'snoozed']);
    r.act('hold', 30);
    eq(r.p.card.title, Copy.said.held(30));
    r.act('releaseHold');
    eq(r.p.card.title, Copy.said.released);
    r.act('pause');
    eq([r.p.card.title, r.p.card.body], [Copy.said.paused, Copy.said.pausedBody]);
    r.act('resume');
    eq(r.p.card.title, Copy.said.resumed);
    r.run(TIMES.saidSec + 1);
    eq(r.p.card, null, 'toast after its time');

    const q = rig({settings: {'feedback-toasts': false}});
    q.run(60);
    q.act('hold', 30);
    eq(q.p.card, null);
});

test('done for today: no ladder, the bar says off, the popover offers to come back', () => {
    // "Done for today" ends at 4 in the morning, local time, so start at noon wherever the test runs.
    const noon = new Date(1_000_000_000_000);
    noon.setHours(12, 0, 0, 0);
    const r = rig({now: noon.getTime()});
    r.run(60);
    r.act('pause');
    r.run(3 * 60 * 60);
    eq([r.p.bar.text, r.p.card, r.p.alert, r.p.popover.go.visible], ['off', null, null, false]);
    eq([row(r.p, 'pause').title, row(r.p, 'pause').action, row(r.p, 'hold').visible], ['Back on duty', 'resume', false]);
    eq(r.p.popover.cycle.visible, false);
});

test('the hold row says when it is used, instead of vanishing', () => {
    const r = rig();
    r.run(60);
    r.act('hold', 30);
    eq([row(r.p, 'hold').title, row(r.p, 'hold').chips.map(c => c.visible)], ['Holding, 30 min left', [false, false, true]]);
    r.act('releaseHold');
    eq([row(r.p, 'hold').title, row(r.p, 'hold').hint, row(r.p, 'hold').dim], ['Hold used this cycle', 'back after the break', true]);
});

test('a call holds the break; afterwards the owed nudge', () => {
    const r = rig();
    r.quiet = ['mic'];
    r.run(51 * 60);
    eq([r.p.bar.text, r.p.card, r.p.popover.kicker], ['held', null, 'HELD · MIC IS LIVE']);
    r.quiet = [];
    r.run(61);
    eq([r.p.card.kind, r.p.card.kicker], ['nudge', Copy.cards.oweKicker]);
});

test('the eye break: a toast that counts down, and the bar counts with it', () => {
    const r = rig({config: {postureEnabled: false}});
    r.run(20 * 60);
    eq([r.p.card.kind, r.p.card.count, r.p.card.hint], ['toast', '20 s', Copy.cards.eyeHint]);
    eq([r.p.bar.text, r.p.bar.cls], ['eyes 20', 'eye']);
    r.run(20);
    eq(r.p.card.count, Copy.cards.countDone);
    r.run(1);
    eq(r.p.card, null);
});

test('the posture wiggle: a new id, and he stands up straight for a moment', () => {
    const r = rig({config: {eyeEnabled: false}});
    r.run(10 * 60);
    ok(r.p.bar.wiggle > 0 && r.p.bar.wiggling && r.p.bar.pose === 'upright' && r.p.bar.cast === 'straighten', 'wiggle');
    r.run(2);
    eq(r.p.bar.wiggling, false);
});

test('the intro points at where Noodle lives', () => {
    const say = home => {
        const r = rig({caps: {home}});
        ok(r.s.intro(r.app), 'intro shown');
        r.app.refresh();
        return r.p.card.body;
    };
    ok(say('bar').startsWith('I live up here and copy your spine. Every 50 minutes'), say('bar'));
    ok(say('pill').startsWith('I live down here'), say('pill'));
    ok(say('menubar').startsWith('I live up here in the menu bar'), say('menubar'));
});

test('the water goal gets a toast', () => {
    const r = rig();
    r.app.waterGoal = 2;
    r.act('water');
    eq(r.p.card, null);
    r.act('water');
    eq(r.p.card.title, Copy.said.waterGoal(2));
});

test('the stats headline', () => {
    const h = statsHead({sum: {longestSitMs: 100 * MIN, total: 3, taken: 2, pct: 2 / 3, skipped: 1, water: 2},
        sits: [{start: 0, end: 100 * MIN}], firstDay: false, streak: 2, waterGoal: 8, clock: () => '9:00'});
    eq([h.pose, h.cast, h.quip, h.when], ['knot', 'sit-late', "That one hurt. Don't beat it.", '9:00 to 9:00']);
    eq(h.tiles.map(t => t.cap), ['breaks · 67%', 'streak, 80%+', 'skipped', 'water glasses']);
    eq(Copy.verdict(30 * 1000), 'Nothing on record yet. A clean sheet.');
    eq(Copy.verdict(55 * MIN), 'Under an hour. Your spine sends its regards.');
});

done();
