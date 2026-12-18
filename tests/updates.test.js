// The update check: versions, the manifest, when to look, when to ask, and what the surfaces show.
import {App} from '../core/app.js';
import * as Copy from '../core/copy.js';
import {Surfaces, TIMES} from '../core/surfaces.js';
import {MANIFEST_MAX_BYTES, MANIFEST_URL, RELEASES_URL, UPDATES, Updates, calm, cleanVersion, isNewer, isSkipped, noteLines,
    offerFrom, offerFromText, parseVersion, releaseUrl} from '../core/updates.js';
import {done, eq, ok, test} from './harness.js';

const MIN = 60000, DAY = 24 * 60 * MIN;
const T0 = 1_000_000_000_000;

print('updates');

// ---- versions

test('a version is X.Y.Z with an optional v, and nothing else', () => {
    eq(parseVersion('0.2.0'), [0, 2, 0]);
    eq(parseVersion('v1.20.3'), [1, 20, 3]);
    for (const bad of ['', 'v', '1.2', '1.2.3.4', '1.2.3-beta', '1.2.3+4', ' 1.2.3', '1.2.3\n', 'V1.2.3', 'vv1.2.3', '01.2.3', '1.2.x',
        '1.2.3 ', '１.2.3', '1.2.-3', '1e2.0.0', '9999999.0.0', null, undefined, 123, {}, ['1.2.3']])
        eq(parseVersion(bad), null, JSON.stringify(bad));
    eq(cleanVersion('v0.2.0'), '0.2.0');
    eq(cleanVersion('latest'), null);
});

test('newer is compared number by number, and never true for something that is not a version', () => {
    ok(isNewer('0.2.0', '0.1.9'), '0.2.0 > 0.1.9');
    ok(isNewer('0.10.0', '0.9.0'), '0.10.0 > 0.9.0, not as text');
    ok(isNewer('v1.0.0', '0.99.99'), 'major');
    ok(isNewer('0.1.2', 'v0.1.1'), 'patch');
    ok(!isNewer('0.1.1', '0.1.1') && !isNewer('0.1.0', '0.1.1') && !isNewer('0.9.0', '0.10.0'), 'same or older');
    ok(!isNewer('99.0.0-rc1', '0.1.0') && !isNewer('0.2.0', '1') && !isNewer(null, '0.1.0') && !isNewer('0.2.0', undefined), 'not versions');
});

test('a skipped version is that version only', () => {
    ok(isSkipped('0.2.0', 'v0.2.0') && isSkipped('v0.2.0', '0.2.0'), 'with or without the v');
    ok(!isSkipped('0.2.1', '0.2.0') && !isSkipped('0.2.0', '') && !isSkipped('', '') && !isSkipped('x', 'x'), 'others');
});

test('the release link can only point at our releases', () => {
    eq(releaseUrl('v0.2.0'), 'https://github.com/ahmedsabryfr/fasla/releases/tag/v0.2.0');
    eq(releaseUrl('0.2.0/../../evil'), null);
    eq(releaseUrl('0.2.0?x=https://evil.example'), null);
    ok(releaseUrl('1.2.3').startsWith(RELEASES_URL) && MANIFEST_URL.startsWith(`${RELEASES_URL}latest/download/`), 'the fixed place');
    ok(MANIFEST_URL.startsWith('https://'), 'https');
});

// ---- the manifest

test('notes become a few short plain lines', () => {
    eq(noteLines('- I stand next to the card now.\n* Eye breaks wait.\n\n## Fixed\n1. Sundays.\nmore\nand more'),
        ['I stand next to the card now.', 'Eye breaks wait.', 'Fixed']);
    eq(noteLines('<b>bold</b> [link](https://evil.example)'), ['<b>bold</b> [link](https://evil.example)'], 'kept as text, never read as markup');
    eq(noteLines(`a\u0007b‮c\u0000`), ['a b c']);
    const long = noteLines('x'.repeat(500))[0];
    ok(long.length === UPDATES.noteChars && long.endsWith('…'), 'cut');
    eq([noteLines(null), noteLines(42), noteLines(''), noteLines(['a'])], [[], [], [], []]);
});

test('an offer comes only from a sound manifest with a newer version', () => {
    eq(offerFrom({version: '0.2.0', notes: '- New.', pub_date: 'x', platforms: {}}, '0.1.2'), {version: '0.2.0', notes: ['New.']});
    eq(offerFrom({version: 'v0.2.0'}, '0.1.2'), {version: '0.2.0', notes: []});
    for (const bad of [null, undefined, 'x', 7, [], [{version: '9.9.9'}], {}, {version: 9}, {version: '9.9'}, {version: '9.9.9-evil'},
        {version: {toString: () => '9.9.9'}}, {version: '0.1.2'}, {version: '0.1.1'}])
        eq(offerFrom(bad, '0.1.2'), null, JSON.stringify(bad));
    eq(offerFrom({version: '0.2.0'}, null), null, 'no running version');
});

test('the manifest text is parsed defensively', () => {
    eq(offerFromText('{"version":"0.3.0","notes":"One.\\nTwo."}', '0.2.0'), {version: '0.3.0', notes: ['One.', 'Two.']});
    eq(offerFromText('<html>Not Found</html>', '0.2.0'), null);
    eq(offerFromText('', '0.2.0'), null);
    eq(offerFromText(null, '0.2.0'), null);
    eq(offerFromText(`{"version":"9.9.9","notes":"${'x'.repeat(MANIFEST_MAX_BYTES)}"}`, '0.2.0'), null, 'too long');
    eq(offerFromText('{"__proto__":{"version":"9.9.9"}}', '0.2.0'), null);
});

// ---- when to look

test('the first check waits a minute, then it is once a day however often he restarts', () => {
    const u = new Updates('0.1.2');
    u.load(null, T0);
    ok(!u.checkDue(T0), 'not at the instant of start');
    ok(!u.checkDue(T0 + UPDATES.firstCheckMs - 1000), 'not yet');
    ok(u.checkDue(T0 + UPDATES.firstCheckMs), 'a minute in');
    u.checked(T0 + MIN, null);
    ok(!u.checkDue(T0 + 2 * MIN) && !u.checkDue(T0 + DAY), 'done for today');
    ok(u.checkDue(T0 + DAY + MIN), 'a day later');

    // restarted ten times the same day
    for (let i = 1; i <= 10; i++) {
        const again = new Updates('0.1.2');
        again.load(u.doc(), T0 + i * 60 * MIN);
        ok(!again.checkDue(T0 + i * 60 * MIN + 5 * MIN), `restart ${i}`);
    }
});

test('no check when it is turned off, or when the running version is unknown', () => {
    const u = new Updates('0.1.2');
    u.load(null, T0);
    ok(!u.checkDue(T0 + DAY, false), 'off');
    const blind = new Updates(undefined);
    blind.load(null, T0);
    ok(!blind.checkDue(T0 + DAY), 'no version');
});

test('a failed check is silent, keeps what was known and waits for tomorrow', () => {
    const u = new Updates('0.1.2');
    u.load(null, T0);
    u.checked(T0 + MIN, {version: '0.2.0', notes: 'New.'});
    u.checkFailed(T0 + DAY + MIN);
    eq(u.waiting(), {version: '0.2.0', notes: ['New.']});
    ok(!u.checkDue(T0 + DAY + 2 * MIN) && u.checkDue(T0 + 2 * DAY + MIN), 'tomorrow');
});

test('a clock that went back does not stop the checks', () => {
    const u = new Updates('0.1.2');
    u.load({lastCheck: T0 + 5 * DAY, askedAt: T0 + 5 * DAY}, T0);
    eq([u.lastCheck, u.askedAt], [0, 0]);
    ok(u.checkDue(T0 + MIN), 'checks again');
});

test('the saved document is taken up defensively and round-trips', () => {
    const u = new Updates('0.1.2');
    u.load({lastCheck: 'yesterday', askedAt: -5, skipped: '<script>', offer: {version: '0.2.0', notes: ['- A.', 7, 'B']}, seen: 'x'}, T0);
    eq(u.doc(), {lastCheck: 0, askedAt: 0, skipped: '', offer: {version: '0.2.0', notes: ['A.', '7', 'B']}, seen: '0.1.2'});
    const again = new Updates('0.1.2');
    again.load(JSON.parse(JSON.stringify(u.doc())), T0);
    eq(again.doc(), u.doc());
    for (const junk of [null, undefined, 'x', 3, [], {offer: 'x'}, {offer: {version: 'nope'}}, {offer: []}]) {
        const j = new Updates('0.1.2');
        j.load(junk, T0);
        eq(j.offer, null, JSON.stringify(junk));
    }
});

test('an offer that is no longer newer is dropped, and skipping hides only that version', () => {
    const u = new Updates('0.2.0');
    u.load({offer: {version: '0.2.0', notes: []}}, T0);
    eq(u.offer, null);
    u.checked(T0, {version: '0.3.0'});
    u.skip();
    eq([u.skipped, u.waiting()], ['0.3.0', null]);
    u.checked(T0 + DAY, {version: '0.3.0'});
    eq(u.waiting(), null, 'still skipped');
    u.checked(T0 + 2 * DAY, {version: '0.3.1'});
    eq(u.waiting()?.version, '0.3.1', 'the next one is offered');
});

test('the first run after an update is noticed once, with the notes he was offered', () => {
    const before = new Updates('0.1.2');
    before.load(null, T0);
    eq(before.updated, null, 'a fresh install is not an update');
    before.checked(T0, {version: '0.2.0', notes: '- One.\n- Two.'});

    const after = new Updates('0.2.0');
    after.load(before.doc(), T0 + DAY);
    eq(after.updated, {from: '0.1.2', to: '0.2.0', notes: ['One.', 'Two.']});
    eq(after.offer, null);
    eq(after.takeUpdated().to, '0.2.0');
    eq(after.takeUpdated(), null);

    const next = new Updates('0.2.0');
    next.load(after.doc(), T0 + 2 * DAY);
    eq(next.updated, null, 'only once');
    const down = new Updates('0.1.0');
    down.load(after.doc(), T0 + 2 * DAY);
    eq(down.updated, null, 'an older version is not an update');
});

// ---- when to ask: an App and its Surfaces, as a platform wires them

function rig({config = {eyeEnabled: false, postureEnabled: false}, can = 'install', running = '0.1.2', doc = null} = {}) {
    const r = {now: T0, quiet: [], idle: 10000};
    const files = {};
    r.app = new App({
        storage: {read: n => files[n] ?? null, write: (n, d) => { files[n] = d; }},
        sense: () => ({quietReasons: r.quiet, idleMs: r.idle}),
        clock: () => r.now, config,
    });
    r.s = new Surfaces({update: can});
    r.u = r.s.updates = new Updates(running);
    r.u.load(doc, r.now);
    r.app.connect((name, data) => {
        if (name === 'update')
            r.p = r.s.picture(r.app);
        else
            r.s.event(name, data, r.app);
    });
    r.app.start();
    r.run = seconds => {
        for (let i = 0; i < seconds; i++) {
            r.now += 1000;
            r.app.tick();
        }
    };
    r.act = (name, arg) => {
        const done = r.s.act(r.app, name, arg);
        r.app.refresh();
        return done;
    };
    r.found = (version = '0.2.0', notes = '- I stand next to the card now.') => {
        r.u.checked(r.now, {version, notes});
        r.app.refresh();
    };
    return r;
}

const row = p => p.popover.rows.find(x => x.id === 'update');

test('calm means working, nothing due, held or snoozed, and the break still far off', () => {
    const r = rig();
    r.run(60);
    ok(calm(r.app.view()), 'early in the stretch');
    ok(!calm(r.app.view(), r.now - 10000), 'not right after a break');
    ok(calm(r.app.view(), r.now - UPDATES.afterBreakMs), '30 s after a break');
    r.quiet = ['mic'];
    r.run(2);
    ok(!calm(r.app.view()), 'on a call');
    r.quiet = ['dnd'];
    r.run(2);
    ok(!calm(r.app.view()), 'Do Not Disturb');
    r.quiet = [];
    r.run(2);
    ok(calm(r.app.view()), 'quiet again');
    r.act('hold', 30);
    ok(!calm(r.app.view()), 'a manual hold');
    r.act('releaseHold');
    r.run(41 * 60);
    ok(!calm(r.app.view()), 'under 10 minutes to the break');
    r.run(9 * 60);
    ok(!calm(r.app.view()), 'due');
    r.act('startBreak');
    ok(!calm(r.app.view()), 'in a break');
});

test('without an Updates, or without a newer version, nothing shows', () => {
    const bare = rig();
    bare.s.updates = null;
    bare.run(120);
    eq([bare.p.card, bare.p.bar.dot, row(bare.p).visible], [null, false, false]);
    ok(!bare.act('updateShow') && !bare.act('updateNow'), 'nothing to act on');
    const r = rig();
    r.run(120);
    eq([r.p.card, r.p.bar.dot, row(r.p).visible], [null, false, false]);
});

test('install: the card at a calm moment, with Update now, Not now and Skip this version', () => {
    const r = rig();
    r.run(90);
    r.found();
    const c = r.p.card;
    eq([c.kind, c.phase, c.kicker, c.cast], ['update', 'ask', 'VERSION 0.2.0 IS OUT', 'due']);
    eq([c.title, c.body], [Copy.updates.title.install, Copy.updates.body.install]);
    eq(c.notes, ['I stand next to the card now.']);
    eq(c.buttons.map(b => [b.label, b.action]), [['Update now', 'updateNow'], ['Not now', 'updateLater']]);
    eq(c.foot, {label: 'Skip this version', action: 'updateSkip'});
    eq([r.p.bar.dot, row(r.p).visible, row(r.p).title, row(r.p).action], [true, true, 'Update to 0.2.0', 'updateShow']);
    ok(!/Noodle|Fasla/.test(JSON.stringify(c)), 'the update text does not name the app');
});

test('notice: the same card says where to get it and that it loads after logging in again', () => {
    const r = rig({can: 'notice'});
    r.run(90);
    r.found();
    const c = r.p.card;
    eq(c.buttons.map(b => b.label), ['See the release', 'Not now']);
    ok(c.body.includes('git pull && ./install.sh') && c.body.includes('release page') && c.body.includes('log out and back in'), 'how to get it');
    ok(r.act('updateNow'), 'the platform opens the page');
    eq(r.p.card, null, 'and the card is done');
    eq([r.p.bar.dot, row(r.p).visible], [true, true], 'still waiting');
});

test('Not now: gone, back tomorrow, the row and the dot stay', () => {
    const r = rig();
    r.run(90);
    r.found();
    r.act('updateLater');
    eq([r.p.card, r.p.bar.dot, row(r.p).visible], [null, true, true]);
    r.run(20 * 60);
    eq(r.p.card, null, 'not twice on the same day');
    // tomorrow, in a calm stretch
    r.now += DAY;
    r.app.tick();
    let seen = false;
    for (let i = 0; i < 120 && !seen; i++) {
        r.run(1);
        seen = r.p.card?.kind === 'update';
    }
    ok(seen, 'asks again');
});

test('left alone, the card goes away by itself and counts as Not now', () => {
    const r = rig();
    r.run(90);
    r.found();
    r.run(TIMES.updateSec - 1);
    eq(r.p.card?.kind, 'update');
    r.run(2);
    eq(r.p.card, null);
    r.run(600);
    eq(r.p.card, null);
});

test('Skip this version: never again for it, card, row and dot', () => {
    const r = rig();
    r.run(90);
    r.found();
    r.act('updateSkip');
    eq([r.p.card, r.p.bar.dot, row(r.p).visible, r.u.doc().skipped], [null, false, false, '0.2.0']);
    r.now += 2 * DAY;
    r.app.tick();
    r.run(6 * 60);
    eq(r.p.card, null);
    r.found('0.2.1');
    eq(r.p.card?.kicker, 'VERSION 0.2.1 IS OUT', 'a later version is offered');
});

test('never during a call, Do Not Disturb, a hold, a pause, a due break or the break itself', () => {
    for (const reason of ['mic', 'camera', 'share', 'video', 'dnd']) {
        const r = rig();
        r.quiet = [reason];
        r.run(90);
        r.found();
        r.run(120);
        eq(r.p.card, null, reason);
        eq(r.p.bar.dot, true, 'the dot is quiet enough');
        r.quiet = [];
        r.run(5);
        eq(r.p.card?.kind, 'update', `${reason} over`);
    }
    const held = rig();
    held.run(90);
    held.act('hold', 30);
    held.s.clearToast();
    held.found();
    held.run(60);
    eq(held.p.card, null, 'manual hold');

    const paused = rig();
    paused.run(90);
    paused.act('pause');
    paused.s.clearToast();
    paused.found();
    paused.run(60);
    eq(paused.p.card, null, 'done for today');

    const due = rig();
    due.run(45 * 60);
    due.found();
    due.run(4 * 60);
    eq(due.p.card, null, 'close to the break');
    due.run(60 + 5);
    eq(due.p.card.kind, 'nudge', 'the nudge, not the update');
    due.act('startBreak');
    due.run(30);
    eq(due.p.card, null, 'in the break');
    ok(!due.act('updateShow'), 'not even when asked');
});

test('lowest priority: a toast or the nudge takes the spot, and the card does not come back that day', () => {
    const r = rig({config: {eyeEnabled: true, eyeEveryMin: 5, postureEnabled: false}});
    r.run(90);
    r.found();
    eq(r.p.card.kind, 'update');
    r.run(4 * 60);
    eq(r.p.card?.kind ?? null, null, 'timed out before the eye break');
    const again = rig({config: {eyeEnabled: true, eyeEveryMin: 5, postureEnabled: false}});
    again.run(5 * 60 - 20);
    again.found();
    eq(again.p.card.kind, 'update');
    again.run(25);
    eq(again.p.card.kind, 'toast', 'the eye break wins');
    again.run(120);
    eq(again.p.card, null, 'and the update card is gone for today');
});

test('after a taken break it waits 30 seconds', () => {
    const r = rig();
    r.run(50 * 60 + 5);
    r.found();
    r.act('startBreak');
    r.run(5 * 60 + 2);
    eq(r.app.view().mode, 'work');
    r.run(TIMES.toastSec + 3);
    eq(r.p.card, null, 'too soon');
    r.run(UPDATES.afterBreakMs / 1000);
    eq(r.p.card?.kind, 'update', 'the best moment');
});

test('the popover row brings the card up at once, whatever the moment', () => {
    const r = rig();
    r.quiet = ['mic'];
    r.run(90);
    r.found();
    eq(r.p.card, null);
    ok(r.act('updateShow'), 'shown');
    eq([r.p.card.kind, r.p.card.phase], ['update', 'ask']);
    r.run(10);
    eq(r.p.card?.kind, 'update', 'stays though it is not calm: the user asked');
});

test('install: working with progress, then a plain failure that leaves him running', () => {
    const r = rig();
    r.run(90);
    r.found();
    ok(r.act('updateNow'), 'the platform installs');
    let c = r.p.card;
    eq([c.kind, c.phase, c.kicker, c.title, c.buttons.length, c.foot, c.progress], ['update', 'working', 'UPDATING TO 0.2.0', "Hold still. I'm changing.", 0, null, '']);
    ok(!r.act('updateNow') && !r.act('updateSkip'), 'no second install, no skipping halfway');
    r.s.updateProgress(1258291, 2097152);
    r.app.refresh();
    eq([r.p.card.progress, r.p.card.id === c.id], ['1.2 of 2.0 MB', true]);
    r.s.updateProgress(1258291, null);
    r.app.refresh();
    eq(r.p.card.progress, '1.2 MB');
    r.run(TIMES.updateSec + 60);
    eq(r.p.card.phase, 'working', 'stays while it works');

    r.s.updateFailed(r.app);
    r.app.refresh();
    c = r.p.card;
    eq([c.phase, c.title], ['failed', "That didn't take. I'm still the old me."]);
    eq(c.buttons.map(b => [b.label, b.action]), [['Try again', 'updateNow'], ['Not now', 'updateLater']]);
    eq(r.app.view().mode, 'work', 'still running');
    ok(r.act('updateNow'), 'try again');
    eq(r.p.card.phase, 'working');
    r.s.updateFailed(r.app);
    r.run(TIMES.updateFailedSec + 2);
    eq(r.p.card, null, 'the failure leaves by itself');
    eq([r.p.bar.dot, row(r.p).visible], [true, true], 'and the update still waits');
});

test("what's new: one note on the first run after an update", () => {
    const r = rig({running: '0.2.0', doc: {seen: '0.1.2', offer: {version: '0.2.0', notes: ['One.', 'Two.']}}});
    r.run(1);
    eq(r.p.card, null, 'lets the bar settle');
    r.run(TIMES.introDelaySec);
    const c = r.p.card;
    eq([c.kind, c.title, c.body, c.hint, c.cast], ['toast', 'New me. Same spine.', 'One.\nTwo.', 'Updated · 0.1.2 → 0.2.0', 'done']);
    r.run(TIMES.updatedSec + 2);
    eq(r.p.card, null);
    eq(r.u.doc().seen, '0.2.0');
    const bare = rig({running: '0.2.0', doc: {seen: '0.1.2'}});
    bare.run(5);
    eq([bare.p.card.title, bare.p.card.body], ['New me. Same spine.', null], 'no notes: just the line');
});

done();
