// Noodle and his sister, and their prayer clothes (core/noodle/characters.js): both draw in everything they wear, no hair
// shows under the hood, and nothing here has become a choice in the look settings yet.
import * as Cast from '../core/cast.js';
import * as Rig from '../core/noodle/index.js';
import {arm, leg} from '../core/noodle/pose.js';
import {done, eq, ok, test} from './harness.js';

const FACES = Object.keys(Rig.FACES);
const CLEAN = /NaN|undefined|Infinity/;
// the standing poses prayer clothes are for: arms at the sides, hands behind the back, one hand up, one hand out.
// (the prayer poses themselves are still a design file, design/i-prayer/prayer-poses.js, not part of the app)
const base = {spine: [[100, 64], [100, 96], [100, 130], [100, 160]], head: [100, 41], pelvis: {tilt: 0}, shoulders: {tilt: 0},
    legs: [leg('L', [92, 200], [91, 233]), leg('R', [109, 200], [110, 233])], face: 'neutral'};
const STANDING = {
    sides: {...base, arms: [arm('L', null, [71, 116], [73, 148]), arm('R', null, [130, 116], [128, 148])]},
    behind: {...base, turn: .62, pitch: -.06, tilt: 4, arms: [arm('L', null, [76, 118], [93, 150], {z: 8}), arm('R', null, [127, 118], [108, 151], {z: 9})]},
    up: {...base, turn: .12, arms: [arm('L', null, [67, 117], [72, 148]), arm('R', null, [148, 104], [156, 72], {hand: 'wave', rot: -76, flip: 1})]},
    out: {...base, turn: -.28, arms: [arm('L', null, [62, 108], [42, 126], {hand: 'open', view: 'palm', rot: 158, flip: -1}), arm('R', null, [137, 115], [132, 146])]},
    wave: Rig.POSES.wave,
};

print('characters');

test('both characters draw their everyday look in every pose, both faces', () => {
    for (const who of Object.keys(Rig.CHARACTERS)) {
        for (const face of FACES) {
            for (const pose of Object.keys(Rig.POSES))
                ok(!CLEAN.test(Rig.render(pose, {who, face})), `${who} ${face} ${pose}`);
            for (const state of Rig.TRAY_STATES)
                ok(!CLEAN.test(Rig.renderTray(state, {who, face})), `${who} ${face} tray ${state}`);
        }
    }
});

test('all prayer clothes draw in the standing poses, both sides, both sizes, eyes shut', () => {
    for (const [who, c] of Object.entries(Rig.CHARACTERS)) {
        ok(Object.keys(c.prayer).length >= 3, `${who}: colours`);
        for (const prayer of Object.keys(c.prayer)) {
            for (const face of FACES) {
                for (const [name, pose] of Object.entries(STANDING)) {
                    for (const opts of [{}, {side: 'R'}, {lod: 'small'}, {blink: 1}])
                        ok(!CLEAN.test(Rig.render(pose, {who, face, prayer}, opts)), `${who} ${prayer} ${face} ${name} ${JSON.stringify(opts)}`);
                }
            }
        }
    }
});

test('a move between two standing poses draws all the way in prayer clothes', () => {
    for (const who of Object.keys(Rig.CHARACTERS)) {
        for (const [a, b] of [['out', 'sides'], ['sides', 'behind'], ['sides', 'up']]) {
            for (let t = 0; t <= 1; t += .1)
                ok(!CLEAN.test(Rig.render(Rig.tween(STANDING[a], STANDING[b], t), {who, prayer: true})), `${who} ${a} to ${b} at ${t}`);
        }
    }
});

test('no hair shows under the hood, whatever the head top', () => {
    const at = (top, opts) => Rig.render(STANDING.behind, {who: 'sister', prayer: 'a', ...(top ? {top} : {})}, {idp: 't', ...opts});
    for (const opts of [{}, {side: 'R'}, {lod: 'small'}]) {
        for (const top of [null, 'bow', 'strands'])
            ok(at(top, opts) === at('bare', opts), `${top} shows ${JSON.stringify(opts)}`);
    }
    // and she does have hair without it
    const day = top => Rig.render(STANDING.sides, {who: 'sister', ...(top ? {top} : {})}, {idp: 't'});
    ok(day() !== day('bare'), 'no hair in the everyday look');
});

test('prayer clothes replace the hat too, so the hood cannot be taken off by a saved hat', () => {
    for (const hat of [null, {style: 'chef'}])
        eq(Rig.resolveLook({who: 'sister', prayer: true, hat}).hat.style, 'isdal');
    eq(Rig.resolveLook({prayer: true}).hat.style, 'taqiyah');
});

test('the chosen pair is what prayer clothes mean: white galabeya, cream isdal with lilac flowers, on Noodle and Noona', () => {
    eq(Object.values(Rig.CHARACTERS).map(c => c.name), ['Noodle', 'Noona']);
    eq(Rig.resolveLook({prayer: true}).outfit.name, 'White galabeya');
    eq(Rig.resolveLook({who: 'sister', prayer: true}).outfit.name, 'Cream isdal, lilac flowers');
});

test('an unknown character is Noodle, unknown prayer clothes are the default ones', () => {
    for (const who of [undefined, null, 'nobody', 'constructor', 7]) {
        eq(Rig.resolveLook({who}).who, 'noodle');
        ok(Rig.render('neutral', {who}, {idp: 't'}) === Rig.render('neutral', {}, {idp: 't'}), `${who}`);
    }
    eq(Rig.resolveLook({prayer: 'toString'}).outfit, Rig.CHARACTERS.noodle.prayer.a);
    eq(Rig.resolveLook({who: 'sister', prayer: 'cap'}).outfit, Rig.CHARACTERS.sister.prayer.a);
});

test('the look settings offer what they did before', () => {
    eq(Cast.LOOK_CHOICES.outfit, ['desk', 'hoodie', 'knit', 'rain', 'dungas']);
    eq(Cast.LOOK_CHOICES.top, ['bare', 'bow', 'strands']);
    eq(Cast.LOOK_CHOICES.hat, ['none', 'beanie', 'chef']);
    ok(!('who' in Cast.LOOK_CHOICES) && !('prayer' in Cast.LOOK_CHOICES), 'the picker is a later pass');
});

done();
