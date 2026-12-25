import {App} from '../core/app.js';
import {barState, ceilMin, headline, mmss} from '../core/look.js';
import {done, eq, test} from './harness.js';

const MIN = 60000;

function rig(config = {}) {
    const r = {now: 1_000_000_000_000, quiet: []};
    const files = {};
    r.app = new App({
        storage: {read: n => files[n] ?? null, write: (n, d) => { files[n] = d; }},
        sense: () => ({quietReasons: r.quiet, idleMs: 10000}),
        clock: () => r.now, config,
    });
    r.app.start();
    r.run = minutes => {
        const end = r.now + minutes * MIN;
        while (r.now < end) {
            r.now += 1000;
            r.app.tick();
        }
    };
    return r;
}

print('look');

test('time formats', () => {
    eq([mmss(0), mmss(61000), mmss(299500)], ['0:00', '1:01', '5:00']);
    eq([ceilMin(1), ceilMin(60000), ceilMin(-5)], [1, 1, 0]);
});

const bare = {eyeEnabled: false, postureEnabled: false};
const chip = (r, o) => {
    const s = barState(r.app.view(), o);
    return [s.tone, s.cast, s.text];
};

test('Noodle slumps as the cycle goes on, and the line fills', () => {
    const r = rig(bare);
    const casts = [], lines = [];
    for (const m of [1, 24, 16, 10]) {
        r.run(m);
        casts.push(barState(r.app.view()).cast);
        lines.push(barState(r.app.view()).line);
    }
    eq(casts, ['fresh', 'lean', 'slump', 'due']);
    eq(lines, [.02, .5, .82, null]);
});

test('the ladder shows in his face, the tone and the text', () => {
    const r = rig(bare);
    r.run(48.5);
    eq(chip(r), ['soon', 'headsUp', '2m']);
    r.run(1.6);
    eq(chip(r), ['due', 'due', 'now']);
    r.run(4);
    eq(chip(r), ['late', 'late', '4m late']);
    eq(headline(r.app.view()), {big: '4 min late', line: 'I am still hanging here'});
});

test('a held break and a break in progress', () => {
    const r = rig(bare);
    r.quiet = ['mic'];
    r.run(51);
    eq([chip(r), barState(r.app.view()).tally], [['held', 'held', ''], true]);
    eq(headline(r.app.view()), {big: 'Shh.', line: 'Your mic is live. One break is waiting.'});
    r.quiet = [];
    r.app.startBreak();
    r.run(1);
    eq(chip(r), ['brk', 'brk', '']);
    eq(headline(r.app.view()).big, '4:00');
});

test('the headline counts down', () => {
    const r = rig();
    r.run(31);
    eq(headline(r.app.view()), {big: '19 min', line: 'then we both stand up'});
});

test('a paused Noodle is off duty', () => {
    const r = rig();
    r.run(10);
    r.app.pause();
    eq(chip(r), ['off', 'paused', '']);
    r.app.resume();
    r.app.pause(30);
    eq(headline(r.app.view()), {big: '30 min', line: 'till I am back'});
});

test('nothing to watch: he says what is left', () => {
    const r = rig({...bare, moveEnabled: false});
    r.run(1);
    eq(headline(r.app.view()).big, 'Hi.');
});

done();
