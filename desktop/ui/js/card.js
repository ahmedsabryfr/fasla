// The small card above the pill (Windows) or under the menu bar item (macOS): the nudge, the eye
// break, the one-liners after a break.
// None of them block anything. The toast is click-through, the native side sees to that.
// What they say comes from the card in the core/surfaces.js picture.
import {act, emit, listen} from './bridge.js';
import {autoFit, button, fill, h, noodle} from './dom.js';
import {dropIn} from './motion.js';
import {toastStage} from '../core/cast.js';

const root = h('div', {id: 'root'});
document.body.append(root);
autoFit(root);

let shownId = null;
let live = null; // the parts that change every second: {count} or {letGo}

const buttons = list => h('div', {class: 'btns'}, list.map(b => button(b.label, b.style, () => act(b.action, b.arg))));

function nudge(c) {
    // He stands beside the card, whole, at its right: under the menu bar item on macOS, above the pill on Windows
    const fig = noodle(c.cast, 0, {stage: 'nudge'});
    const letGo = h('span', {class: 'dim', text: c.letGo});
    live = {letGo};
    const fuse = h('div', {class: 'fuse', style: `animation-duration:${c.seconds}s`});
    return h('div', {class: 'nudge'},
        h('div', {class: 'card'},
            h('div', {class: 'kicker', text: c.kicker}),
            h('div', {class: 'card-title', text: c.title}),
            h('div', {class: 'card-body', text: c.body}),
            buttons(c.buttons), fuse,
            h('div', {class: 'card-foot'}, letGo, c.snoozesLeft && h('span', {class: 'dim', text: c.snoozesLeft}))),
        fig.el);
}

// A newer version: laid out as the nudge, in mint, with no fuse. Asking, working (the download's progress
// instead of buttons) or failed. Notes are plain text, as everything here.
function update(c) {
    const fig = noodle(c.cast, 0, {stage: 'nudge'});
    const progress = c.phase === 'working' ? h('div', {class: 'update-progress', text: c.progress}) : null;
    live = {progress};
    return h('div', {class: 'nudge update', 'data-phase': c.phase},
        h('div', {class: 'card'},
            h('div', {class: 'kicker mint', text: c.kicker}),
            h('div', {class: 'card-title', text: c.title}),
            h('div', {class: 'card-body', text: c.body}),
            c.notes.length > 0 && h('ul', {class: 'update-notes'}, c.notes.map(n => h('li', {text: n}))),
            progress,
            c.buttons.length > 0 && buttons(c.buttons),
            c.foot && h('div', {class: 'card-foot'}, h('button', {class: 'link', text: c.foot.label, onclick: () => act(c.foot.action)}))),
        fig.el);
}

// Most notes show his head and chest in a rounded tile; the ones that celebrate show him whole (core/cast.js).
function toast(c) {
    const on = toastStage(c.cast);
    const n = noodle(c.cast, 0, {stage: on});
    const count = c.count ? h('div', {class: 'toast-count', text: c.count}) : null;
    live = {count};
    return h('div', {class: 'toast'},
        h('div', {class: `card ${on === 'toastWhole' ? 'whole' : ''}`}, n.el,
            h('div', {class: 'toast-col'},
                h('div', {class: 'card-title', text: c.title}),
                c.body && h('div', {class: 'card-body', text: c.body}),
                (count || c.hint) && h('div', {class: 'card-foot'}, count, c.hint && h('span', {class: 'dim', text: c.hint})))));
}

listen('state', s => {
    const c = s.card;
    if (!c) {
        shownId = null;
        fill(root);
        return;
    }
    if (c.id !== shownId) {
        shownId = c.id;
        fill(root, c.kind === 'nudge' ? nudge(c) : c.kind === 'update' ? update(c) : toast(c));
        dropIn(root.firstElementChild);
        document.documentElement.dataset.card = c.kind === 'toast' ? 'toast' : 'nudge';
    }
    if (live.count)
        live.count.textContent = c.count;
    if (live.letGo)
        live.letGo.textContent = c.letGo;
    if (live.progress)
        live.progress.textContent = c.progress;
});

emit('hello');
