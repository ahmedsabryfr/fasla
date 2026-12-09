// The small card above the pill (Windows) or under the menu bar item (macOS): the nudge, the eye
// break, the one-liners after a break.
// None of them block anything. The toast is click-through, the native side sees to that.
// What they say comes from the card in the core/surfaces.js picture.
import {act, emit, listen} from './bridge.js';
import {autoFit, button, fill, h, noodle} from './dom.js';
import {dropIn} from './motion.js';

const root = h('div', {id: 'root'});
document.body.append(root);
autoFit(root);

let shownId = null;
let live = null; // the parts that change every second: {count} or {letGo}

const buttons = list => h('div', {class: 'btns'}, list.map(b => button(b.label, b.style, () => act(b.action, b.arg))));

function nudge(c) {
    // the whole figure beside the card: a bust would float with its chest cut off
    const peek = noodle(c.cast, 160, {breathe: false});
    const letGo = h('span', {class: 'dim', text: c.letGo});
    live = {letGo};
    const fuse = h('div', {class: 'fuse', style: `animation-duration:${c.seconds}s`});
    return h('div', {class: 'nudge'}, peek.el,
        h('div', {class: 'card'},
            h('div', {class: 'kicker', text: c.kicker}),
            h('div', {class: 'card-title', text: c.title}),
            h('div', {class: 'card-body', text: c.body}),
            buttons(c.buttons), fuse,
            h('div', {class: 'card-foot'}, letGo, c.snoozesLeft && h('span', {class: 'dim', text: c.snoozesLeft}))));
}

function toast(c) {
    const n = noodle(c.cast, 86);
    const count = c.count ? h('div', {class: 'toast-count', text: c.count}) : null;
    live = {count};
    return h('div', {class: 'toast'},
        h('div', {class: 'card'}, n.el,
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
        fill(root, c.kind === 'nudge' ? nudge(c) : toast(c));
        dropIn(root.firstElementChild);
        document.documentElement.dataset.card = c.kind;
    }
    if (live.count)
        live.count.textContent = c.count;
    if (live.letGo)
        live.letGo.textContent = c.letGo;
});

emit('hello');
