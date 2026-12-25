// What Noodle's home shows for a given moment: his face, the few letters next to him, the line that fills; and the
// words at the top of the menu. Pure functions over app.view(), so every desktop shows the same for the same state.
import {Level} from './engine.js';
import {REASON_LABEL, bar as B, head as H} from './copy.js';

export const NUMBER_MIN = 10; // the minutes show up when this few are left

export function mmss(ms) {
    const s = Math.max(0, Math.ceil(ms / 1000));
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export function ceilMin(ms) {
    return Math.max(0, Math.ceil(ms / 60000));
}

const lateMin = v => Math.max(1, Math.floor(v.overdueMs / 60000));

// His face through the working hour.
export const sitting = v => v.workFraction < .45 ? 'fresh' : v.workFraction < .8 ? 'lean' : 'slump';

// The chip: {tone, cast, text, line, tally}.
//   tone  its colours: rest, soon, due, late, brk, eye, water, held, off (core/palette.js CHIP)
//   cast  the moment for his face (core/cast.js)
//   text  a few letters, or ''. While there are none the line is shown instead: how much of the hour is gone, 0 to
//         1, or null for no line
//   tally true: one break is waiting (a small dot)
// Eyes, water and new versions are laid over this by core/surfaces.js. One thing at a time: whatever is nearest.
export function barState(v, {number = false} = {}) {
    const say = (tone, cast, text = '', line = null, tally = false) => ({tone, cast, text, line, tally});
    if (v.paused)
        return say('off', 'paused');
    if (v.mode === 'break')
        return say('brk', 'brk');
    if (v.heldDue)
        return say('held', 'held', '', null, true);
    if (v.level >= Level.NAG)
        return say('late', 'late', B.late(lateMin(v)));
    if (v.level === Level.NUDGE)
        return say('due', 'due', B.now);
    if (v.snoozedUntil)
        return say('soon', 'snoozed', B.left(ceilMin(v.snoozedUntil - v.now)));
    if (v.leftMs <= 0)
        return say('due', 'due', B.now);
    if (v.held)
        return say('held', 'held');
    if (!v.moveEnabled)
        return say('rest', 'fresh');
    const left = ceilMin(v.leftMs);
    if (v.level === Level.HEADSUP)
        return say('soon', 'headsUp', B.left(left));
    return say('rest', sitting(v), number || left <= NUMBER_MIN ? B.left(left) : '', v.workFraction);
}

const why = v => REASON_LABEL[v.quietReasons[0]] ?? 'It is quiet';
const lower = s => s[0].toLowerCase() + s.slice(1);

// The top of the menu: {big, line}.
export function headline(v) {
    const words = ([big, line], n = '', w = '') => ({big: big.replace('{n}', n), line: line.replace('{why}', w)});
    if (v.paused) {
        const left = v.pausedUntil - v.now;
        return left > 3 * 60 * 60000 ? words(H.paused) : words(H.pausedShort, ceilMin(left));
    }
    if (v.mode === 'break')
        return words(H.brk, mmss(v.breakLeftMs));
    if (v.heldDue)
        return words(H.waiting, '', why(v));
    if (v.holdLeftMs > 0)
        return words(H.hold, ceilMin(v.holdLeftMs));
    if (v.snoozedUntil)
        return words(H.snoozed, ceilMin(v.snoozedUntil - v.now));
    if (v.level >= Level.NAG)
        return words(H.late, lateMin(v));
    if (v.leftMs <= 0)
        return words(H.due);
    if (!v.moveEnabled) {
        if (v.eyeInMs !== null)
            return words(H.eyes, ceilMin(v.eyeInMs));
        return v.waterInMs !== null ? words(H.water, ceilMin(v.waterInMs)) : words(H.nothing);
    }
    return v.held ? words(H.held, ceilMin(v.leftMs), lower(why(v))) : words(H.calm, ceilMin(v.leftMs));
}
