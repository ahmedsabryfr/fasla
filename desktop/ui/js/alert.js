// One per monitor: the nag card in the corner (bottom right on Windows, top right under the menu
// bar on macOS), then the pressure card in the middle. The words come from the core/surfaces.js picture.
import {act, emit, listen} from './bridge.js';
import {autoFit, button, fill, h, noodle} from './dom.js';
import {dropIn} from './motion.js';

const root = h('div', {id: 'root'});
document.body.append(root);
autoFit(root);

let shownId = null;
let counter = null;

const buttons = list => h('div', {class: 'btns'}, list.map(b => button(b.label, b.style, () => act(b.action, b.arg))));

// He stands on the card's own floor at its left, hands on his head.
function nag(a) {
    const fig = noodle(a.cast, 0, {stage: 'nag'});
    return h('div', {class: 'nag'},
        h('div', {class: 'card'}, fig.el,
            h('div', {class: 'nag-col'},
                h('div', {class: 'kicker hot', text: a.kicker}),
                h('div', {class: 'card-title big', text: a.title}),
                h('div', {class: 'card-body', text: a.body}),
                buttons(a.buttons),
                a.otherScreen && h('div', {class: 'card-foot line'}, h('span', {class: 'dim', text: a.otherScreen})))));
}

function pressure(a) {
    // He stands on the card's top edge, hands on hips, looking down at you
    const fig = noodle(a.cast, 0, {stage: 'pressure', breathe: false});
    counter = h('div', {class: 'counter', text: a.counter});
    // Noodle goes after the card so his feet stand in front of its top edge
    return h('div', {class: 'press'},
        h('div', {class: 'card'},
            h('div', {class: 'kicker hot', text: a.kicker}),
            h('div', {class: 'loud', text: a.title}),
            h('div', {class: 'card-body', text: a.body}),
            counter,
            buttons(a.buttons)),
        fig.el);
}

listen('state', s => {
    const a = s.alert;
    if (!a) {
        shownId = null;
        counter = null;
        fill(root);
        return;
    }
    if (a.id !== shownId) {
        shownId = a.id;
        counter = null;
        fill(root, a.kind === 'nag' ? nag(a) : pressure(a));
        dropIn(root.firstElementChild, a.kind);
    }
    if (counter)
        counter.textContent = a.counter;
});

emit('hello');
