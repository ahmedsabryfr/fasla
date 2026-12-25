// The prayer reminders, through the whole core: the clock, what the user does, and what every surface shows.
import {App} from '../core/app.js';
import * as Cast from '../core/cast.js';
import {timesFor} from '../core/prayer.js';
import {PRAYER_TIMES as T, prayerConfig} from '../core/prayers.js';
import {Surfaces, prayerToday} from '../core/surfaces.js';
import {defaults} from '../core/settings.js';
import {done, eq, ok, test} from './harness.js';

const MIN = 60000;
const CAIRO = {name: 'Cairo', ar: 'القاهرة', country: 'EG', lat: 30.06, lon: 31.25, tz: 'Africa/Cairo'};
const SISTER = '{"who":"sister"}';
const day = (d, place = CAIRO, opts) => timesFor(place, d, opts);
const WED = '2026-12-16', D = day(WED), THU = day('2026-12-17');

// An App and its Surfaces, wired the way a platform wires them. at: where the clock starts.
function rig(at, {settings = {}, config = {eyeEnabled: false, postureEnabled: false, moveEnabled: false}, files = {}} = {}) {
    const r = {now: at, reasons: [], idle: 1000, tz: 'Africa/Cairo', files, events: []};
    r.settings = {...defaults('gnome'), 'intro-shown': true, 'prayer-place': JSON.stringify(CAIRO), ...settings};
    r.start = () => {
        r.app = new App({
            storage: {read: n => r.files[n] ? JSON.parse(JSON.stringify(r.files[n])) : null, write: (n, d) => { r.files[n] = JSON.parse(JSON.stringify(d)); }},
            sense: () => ({quietReasons: r.reasons, reasons: r.reasons, idleMs: r.idle, tz: r.tz}),
            clock: () => r.now, config,
        });
        r.s = new Surfaces({home: 'bar'});
        r.s.settings = {...r.settings};
        r.s.save = v => Object.assign(r.settings, v);
        r.app.setPrayers(r.settings);
        r.app.connect((name, data) => {
            r.events.push(name);
            if (name === 'update')
                r.p = r.s.picture(r.app);
            else
                r.s.event(name, data, r.app);
        });
        r.app.start();
        r.app.refresh();
    };
    r.start();
    r.tick = () => r.app.tick();
    r.run = seconds => {
        for (let i = 0; i < seconds; i++) {
            r.now += 1000;
            r.app.tick();
        }
    };
    r.to = ms => r.run(Math.round((ms - r.now) / 1000));  // second by second
    r.jump = ms => {                                       // asleep, or a new clock
        r.now = ms;
        r.app.tick();
    };
    r.act = (name, arg) => {
        r.s.act(r.app, name, arg);
        r.app.refresh();
    };
    r.set = v => {
        Object.assign(r.settings, v);
        r.s.settings = {...r.settings};
        r.app.setPrayers(r.settings);
        r.app.refresh();
    };
    r.kind = () => r.p.take?.prayer ? 'full' : r.p.panel?.kind ?? null;
    r.title = () => [r.p.panel.title].flat().join(' ');
    r.names = () => r.p.panel.buttons.map(b => b.label);
    return r;
}
const before = (t, min = 1) => t - min * MIN;

print('prayers');

test('the heads-up: ten minutes before, once, for eight seconds, and the chip counts down', () => {
    const r = rig(before(D.asr, 11));
    eq([r.kind(), r.p.bar.text], [null, '']);
    r.run(61);
    eq([r.kind(), r.title(), r.p.bar.text, r.p.bar.tone], ['praysoon', 'Asr in 10 minutes.', 'Asr 10m', 'prayNear']);
    r.run(T.noteSec + 2);
    eq(r.kind(), null);
    r.to(before(D.asr));
    eq([r.kind(), r.p.bar.text], [null, 'Asr 1m']);
    eq(r.events.filter(e => e === 'pray-soon').length, 1);
});

test('the ladder: the card stays, every screen after 10 minutes, the whole screen after 20, and there it waits', () => {
    const r = rig(before(D.asr));
    r.to(D.asr + 1000);
    eq([r.kind(), r.title(), r.names(), r.p.panel.link.label], ['pray', "It's time for Asr.", ['Going now', 'In 10 minutes'], 'Dismiss']);
    eq([r.p.panel.every, r.p.panel.fuse, r.p.panel.cast], [false, null, 'pray-still']);
    const stage = r.p.panel.stage;
    r.to(D.asr + 9.8 * MIN);
    eq(r.kind(), 'pray');
    r.to(D.asr + 10.2 * MIN);
    eq([r.kind(), r.p.panel.every, r.p.panel.stage === stage], ['praybig', true, true]);
    r.to(D.asr + 20.2 * MIN);
    eq([r.kind(), r.p.panel, r.p.take.light, r.p.take.step.ring], ['full', null, 'lilac', null]);
    eq(r.p.take.dock.map(b => b.action), ['prayGo', 'prayLater', 'prayDismiss']);
    r.to(D.asr + 60 * MIN);
    eq(r.kind(), 'full');
    r.act('prayGo');
    eq([r.kind(), r.p.take], [null, null]);
});

test('Gentle never grows, Firm is the whole screen at once', () => {
    const g = rig(before(D.asr), {settings: {'prayer-strictness': 'gentle'}});
    g.to(D.asr + 45 * MIN);
    eq(g.kind(), 'pray');
    const f = rig(before(D.asr), {settings: {'prayer-strictness': 'firm'}});
    f.to(D.asr + 1000);
    eq(f.kind(), 'full');
});

test('a call, a film or Do Not Disturb do not hold it back; in a call it stays small, and grows after', () => {
    for (const reason of ['mic', 'camera', 'dnd', 'video']) {
        const r = rig(before(D.asr));
        r.reasons = [reason];
        r.to(D.asr + 1000);
        eq(r.kind(), 'pray', reason);
        r.to(D.asr + 25 * MIN);
        eq(r.kind(), reason === 'mic' || reason === 'camera' ? 'pray' : 'full', reason);
        r.reasons = [];
        r.run(T.callClearSec + 5);
        eq(r.kind(), 'full', reason);
    }
});

test('a shared screen: a wave and the name, no card; the card when the sharing ends', () => {
    const r = rig(before(D.asr));
    r.reasons = ['share', 'mic'];
    r.to(D.asr + 1000);
    eq([r.kind(), r.p.bar.text, r.p.bar.tone], [null, 'Asr 14:39', 'pray']);
    const wave = r.p.bar.wave;
    ok(wave > 0, 'no wave');
    r.run(5 * 60);
    eq([r.kind(), r.p.bar.wave], [null, wave]); // it waves once
    r.reasons = [];
    r.run(2);
    eq([r.kind(), r.title()], ['pray', 'Asr began at 14:39.']);
});

test('"In 10 minutes" comes back ten minutes later, small again, twice at most', () => {
    const r = rig(before(D.asr));
    r.to(D.asr + 12 * MIN);
    eq(r.kind(), 'praybig');
    for (let i = 0; i < 2; i++) {
        r.act('prayLater');
        eq([r.kind(), r.p.bar.text], [null, 'Asr 14:39']);
        r.run(T.laterMin * 60 - 5);
        eq(r.kind(), null);
        r.run(10);
        eq(r.kind(), 'pray');
    }
    eq(r.names(), ['Going now']);
});

test('Dismiss is the end of it: no second card, no last call', () => {
    const r = rig(before(D.asr));
    r.to(D.asr + 1000);
    r.act('prayDismiss');
    r.to(before(D.maghrib, 11));
    eq(r.kind(), null);
    ok(!r.events.includes('pray-back'), 'a welcome back for nobody');
});

test('gone and back: silence, a short welcome, and one welcome only', () => {
    const r = rig(before(D.asr), {config: {eyeEnabled: false, postureEnabled: false}});
    r.to(D.asr + 30 * 1000);
    r.act('prayGo');
    r.idle = 0;
    for (let i = 0; i < 8 * 60; i++) {
        r.idle += 1000;
        r.run(1);
        eq(r.kind(), null);
    }
    r.idle = 0;
    r.run(1);
    eq([r.kind(), r.title()], ['prayback', 'Welcome back.']);
    ok(!r.events.includes('welcome-back'), 'the breaks said it too');
    r.run(10);
    eq(r.kind(), null);
});

test('the last call: 20 minutes before Maghrib for who walked away without a word', () => {
    const r = rig(before(D.asr));
    r.to(D.asr + 60 * 1000);
    r.jump(D.asr + 20 * MIN); // locked for a while: most likely that was the prayer
    r.run(60);
    eq(r.kind(), null);
    r.to(before(D.maghrib, T.lastMin) + 1000);
    eq([r.kind(), r.title(), r.names()], ['pray', 'Asr ends at 16:57.', ['Going now']]);
    r.to(D.maghrib + 1000);
    eq([r.kind(), r.title()], ['pray', "It's time for Maghrib."]);
});

test('Fajr ends at sunrise, and Isha has no last call', () => {
    const f = rig(before(D.fajr));
    f.to(D.fajr + 1000);
    f.jump(D.fajr + 30 * MIN);
    f.to(before(D.sunrise, 19));
    eq(f.title(), 'Fajr ends at 06:44.');
    f.to(D.sunrise + 1000);
    eq(f.kind(), null);
    const i = rig(before(D.isha));
    i.to(D.isha + 1000);
    i.jump(D.isha + 30 * MIN);
    i.jump(before(THU.fajr, 15));
    i.run(60);
    ok(!i.p.panel || i.p.panel.kind === 'praysoon', i.p.panel?.kind);
});

test('Isha to Fajr over midnight: an open card stays through it and gives way to Fajr', () => {
    const r = rig(before(D.isha), {settings: {'prayer-strictness': 'gentle'}});
    r.to(D.isha + 60 * 1000);
    const id = r.p.panel.id;
    for (let t = r.now; t < THU.fajr - 60 * 1000; t += 20 * 1000)
        r.jump(t);
    eq([r.kind(), r.p.panel.id], ['pray', id]);
    r.to(THU.fajr + 1000);
    eq(r.title(), "It's time for Fajr.");
    eq(r.p.menu.rows.find(x => x.id === 'pray').title, 'Fajr');
});

test('the day turns in the city, not on the computer, and the page has the new times', () => {
    const r = rig(Date.UTC(2026, 11, 16, 21, 58)); // 23:58 in Cairo
    r.act('page', 'prayer');
    const clocks = () => r.p.menu.prayer.rows.map(x => x.clock).join(' ');
    const wed = clocks();
    eq(r.p.menu.prayer.rows.length, 6);
    r.run(4 * 60);
    ok(clocks() !== wed, 'the page stayed on Wednesday');
    eq(r.p.menu.prayer.rows[0].clock, '05:12');
});

test('asleep across a prayer: the card is there on waking, says when it began, and climbs from there', () => {
    const r = rig(before(D.asr, 30));
    r.run(5);
    r.jump(D.asr + 40 * MIN);
    r.run(2);
    eq([r.kind(), r.title()], ['pray', 'Asr began at 14:39.']);
    r.run(10 * 60);
    eq(r.kind(), 'praybig');
});

test('asleep across two: only the one whose time it is', () => {
    const r = rig(before(D.dhuhr, 30));
    r.run(5);
    r.jump(D.asr + 5 * MIN);
    r.run(2);
    eq(r.title(), 'Asr began at 14:39.');
});

test('a fresh start well into a prayer says nothing; one in its first minutes does; a restart does not ask twice', () => {
    const late = rig(D.asr + 60 * MIN);
    late.run(5);
    eq(late.kind(), null);
    const soon = rig(D.asr + 4 * MIN);
    soon.run(5);
    eq(soon.kind(), 'pray');
    soon.act('prayDismiss');
    soon.now += 60 * 1000;
    soon.start();
    soon.run(60);
    eq(soon.kind(), null);
});

test('the lock screen restarts the app: an open card is still open after it', () => {
    const r = rig(before(D.asr));
    r.to(D.asr + 30 * 1000);
    r.app.stop();
    r.now += 60 * 1000;
    r.start();
    r.run(2);
    eq(r.kind(), 'pray');
});

test('the clock is put back: nothing is asked twice, nothing gets stuck', () => {
    const r = rig(before(D.asr));
    r.to(D.asr + 60 * 1000);
    r.act('prayDismiss');
    r.jump(before(D.asr, 30));
    r.to(D.asr + 5 * MIN);
    eq(r.kind(), null);
    // "in 10 minutes" and then an hour back is not seventy minutes
    const l = rig(before(D.maghrib));
    l.to(D.maghrib + 45 * MIN);
    l.act('prayLater');
    l.jump(D.maghrib + 5 * MIN);
    l.run(5);
    eq(l.kind(), 'pray');
});

test('the clock is put forward over a prayer: its card comes', () => {
    const r = rig(before(D.asr, 45));
    r.run(5);
    r.jump(D.asr + 3 * MIN);
    r.run(2);
    eq(r.title(), 'Asr began at 14:39.');
});

test('summer time in Cairo begins between Isha and Fajr: Fajr comes at its new time on the wall', () => {
    const fri = day('2026-04-24');
    const r = rig(before(fri.fajr, 120));
    r.to(fri.fajr + 1000);
    eq([r.kind(), r.p.panel.kicker.includes('04:46')], ['pray', true]);
});

test('a trip: a panel says whose times these are, once; a zone that is nobody\'s says nothing', () => {
    const r = rig(before(D.asr, 120));
    r.run(5);
    r.tz = 'Europe/Istanbul';
    r.run(2);
    eq([r.kind(), r.p.panel.sub, r.names()], ['prayzone', 'Prayer times are still for Cairo.', ['Change city', 'Keep Cairo']]);
    r.act('prayKeep');
    r.run(60);
    eq(r.kind(), null);
    r.tz = 'NOODLE0';
    r.run(5);
    r.tz = 'Europe/Istanbul';
    r.run(5);
    eq(r.kind(), null);
    r.to(D.asr + 1000);
    eq(r.kind(), 'pray');
});

test('Friday: Jumu\'ah, half an hour ahead; without the setting it is Dhuhr', () => {
    const f = day('2026-12-18');
    const r = rig(before(f.dhuhr, 31));
    r.run(62);
    eq(r.title(), "Jumu'ah in 30 minutes.");
    r.to(f.dhuhr + 1000);
    eq(r.title(), "It's time for Jumu'ah.");
    const p = rig(before(f.dhuhr, 31), {settings: {'prayer-jumuah': false}});
    p.run(62);
    eq(p.kind(), null);
    p.to(f.dhuhr + 1000);
    eq(p.title(), "It's time for Dhuhr.");
});

test('one prayer switched off is quiet, and stays in the list', () => {
    const r = rig(before(D.asr, 12), {settings: {'prayer-on-asr': false}});
    r.to(D.asr + 60 * 1000);
    ok(!r.events.includes('pray-soon') && r.kind() === null, 'it spoke');
    r.act('page', 'prayer');
    eq(r.p.menu.prayer.rows.find(x => x.key === 'asr').dim, true);
    eq(r.p.menu.prayer.big, 'Maghrib');
});

test('"Done today" stops the breaks and not the prayer', () => {
    const r = rig(before(D.asr, 30), {config: {eyeEnabled: false, postureEnabled: false}});
    r.act('pause');
    r.to(D.asr + 1000);
    eq([r.app.view().paused, r.kind()], [true, 'pray']);
});

test('paused for three days: silence, and it comes back with a Fajr', () => {
    const r = rig(before(D.asr, 30));
    r.act('prayPause', 3);
    r.to(D.asr + 60 * 1000);
    eq([r.kind(), r.p.bar.text], [null, '']);
    eq(r.p.menu.rows.find(x => x.id === 'pray').value, 'paused');
    r.act('page', 'prayer');
    eq(r.p.menu.prayer.line, 'until Saturday');
    const sat = day('2026-12-19');
    r.jump(before(sat.fajr, 5));
    r.jump(sat.fajr + 1000);
    r.run(2);
    eq(r.title(), "It's time for Fajr.");
    r.act('prayDismiss');
    r.act('prayPause', 0);
    r.act('prayResume');
    eq(r.p.menu.prayer.pauseTitle, 'Pause reminders');
});

test('a break and a prayer do not stand on each other: no new break card near one, and it comes after', () => {
    // the break falls due four minutes before Asr
    const r = rig(before(D.asr, 54), {config: {eyeEnabled: false, postureEnabled: false}});
    for (let i = 0; i < 53 * 60; i++) {
        r.run(1);
        ok(![ 'due', 'late', 'final', 'warning'].includes(r.kind()), `a break card at ${i} s`);
    }
    r.to(D.asr + 1000);
    eq(r.kind(), 'pray');
    r.to(D.asr + 2 * MIN);
    r.act('prayDismiss');
    const came = [];
    for (let i = 0; i < 8 * 60; i++) {
        r.run(1);
        if (r.kind() && came.at(-1)?.[0] !== r.kind())
            came.push([r.kind(), Math.round(i / 60)]);
    }
    eq(came, [['due', 2], ['late', 5]]); // from its first step, not at once and not the last
});

test('a prayer that begins during a break: a line on the break screen, and the card after', () => {
    const r = rig(before(D.asr, 3), {config: {eyeEnabled: false, postureEnabled: false}});
    r.act('startBreak');
    r.run(5);
    ok(/Asr in 3 minutes/.test(r.p.take.clock), r.p.take.clock);
    r.to(D.asr + 30 * 1000);
    ok(/Asr began at 14:39/.test(r.p.take.clock) && !r.p.take.prayer, r.p.take.clock);
    r.to(D.asr + 3 * MIN);
    eq(r.kind(), 'pray');
});

test('nobody at the desk: it does not climb to an empty chair', () => {
    const r = rig(before(D.asr));
    r.idle = 20 * MIN;
    r.to(D.asr + 30 * MIN);
    eq(r.kind(), 'pray');
});

test('no city: no time anywhere, a row that asks for one, and one question for who had Fasla before', () => {
    const r = rig(before(D.asr), {settings: {'prayer-place': ''}});
    eq([r.p.menu.rows.find(x => x.id === 'pray').value, prayerToday(r.settings, r.now)], ['choose a city', null]);
    r.s.cities = [CAIRO, {...CAIRO, name: 'Alexandria'}];
    r.run(70);
    eq([r.kind(), r.p.panel.choices.map(c => c.label)], ['city', ['Cairo', 'Alexandria']]);
    r.act('firstCity', 0);
    eq([r.kind(), r.title(), r.p.panel.times.length], ['times', 'Today in Cairo', 6]);
    r.act('firstEnd');
    eq(JSON.parse(r.settings['prayer-place']).name, 'Cairo');
    // and a "no" is final
    const n = rig(before(D.dhuhr), {settings: {'prayer-place': ''}});
    n.s.cities = [CAIRO];
    n.run(70);
    n.act('firstNoPrayer');
    n.run(120);
    eq([n.kind(), n.settings['prayer-enabled'], n.p.menu.rows.some(x => x.id === 'pray')], [null, false, false]);
});

test('a city chosen in the middle of a prayer starts with the next one', () => {
    const r = rig(D.asr + 60 * MIN, {settings: {'prayer-place': ''}});
    r.run(5);
    r.set({'prayer-place': JSON.stringify(CAIRO)});
    r.run(60);
    eq(r.kind(), null);
    r.to(D.maghrib + 1000);
    eq(r.kind(), 'pray');
});

test('nothing is kept: two days later the answers are gone', () => {
    const r = rig(before(D.asr));
    r.to(D.asr + 1000);
    r.act('prayGo');
    ok(Object.keys(r.files.prayer.seen).length > 0, 'nothing saved');
    r.jump(D.asr + 60 * MIN * 60);
    r.app.prayers.save();
    ok(!Object.keys(r.files.prayer.seen).some(k => k.endsWith(WED)), JSON.stringify(r.files.prayer));
    ok(!JSON.stringify(r.files.log ?? {}).includes('pray'), 'a prayer in the history');
});

test('names: both, English or Arabic', () => {
    const say = names => {
        const r = rig(before(D.asr), {settings: {'prayer-names': names}});
        r.to(D.asr + 1000);
        return [r.p.panel.kicker.replace(/\u200e/g, ''), r.p.bar.text];
    };
    eq([say('both'), say('en'), say('ar')], [['Asr · العصر · 14:39', 'Asr'], ['Asr · 14:39', 'Asr'], ['العصر · 14:39', 'العصر']]);
});

test('settings anyone may have broken still make a working day', () => {
    const c = prayerConfig({'prayer-place': '{bad', 'prayer-strictness': 'loud', 'prayer-heads-up-min': 'x'});
    eq([c.place, c.strictness, c.headsUpMin], [null, 'ladder', 10]);
    const r = rig(before(D.asr), {files: {prayer: {seen: 'no'}}});
    r.to(D.asr + 1000);
    eq(r.kind(), 'pray');
});

test('prayer clothes on the prayer surfaces only, for him and for her', () => {
    for (const look of ['', SISTER]) {
        const r = rig(before(D.asr, 11), {settings: {look: look || defaults('gnome').look}, config: {eyeEnabled: false, postureEnabled: false}});
        const dressed = cast => !!Cast.CAST[cast]?.prayer;
        eq(dressed(r.p.menu.cast) || dressed(r.p.bar.cast), false);
        r.to(D.asr + 1000);
        ok(dressed(r.p.panel.cast) && dressed(r.p.bar.cast), 'not dressed');
        r.to(D.asr + 21 * MIN);
        ok(dressed(r.p.take.step.cast), 'not dressed on the full screen');
        r.act('prayDismiss');
        r.act('startBreak');
        ok(!dressed(r.p.take.step.cast), 'dressed for a break');
    }
});

test('with Noona, a whole day of pictures never says he or Noodle', () => {
    const r = rig(before(D.fajr), {settings: {look: SISTER, 'water-enabled': true}, config: {}});
    const bad = /Noodle|\b(he|him|his|himself|brother)\b/i;
    const seen = new Set();
    for (let i = 0; i < 6 * 60 * 24; i++) {
        r.now += 10000;
        r.app.tick();
        for (const page of i % 180 === 0 ? ['today', 'prayer', 'main'] : [])
            r.act('page', page);
        const said = JSON.stringify(r.p, (k, v) => k === 'cast' || k === 'id' || k === 'stage' ? undefined : v);
        ok(!bad.test(said), said.match(bad)?.input.slice(0, 400));
        seen.add(r.kind());
        if (r.kind()?.startsWith('pray') && i % 7 === 0 && r.p.panel?.buttons.length)
            r.act('prayGo');
    }
    ok(['due', 'late', 'final', 'pray', 'praysoon'].every(k => seen.has(k)), [...seen].join(' '));
});

done();
