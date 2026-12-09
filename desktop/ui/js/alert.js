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

function nag(a) {
    const knot = noodle(a.cast, 150);
    return h('div', {class: 'nag'},
        h('div', {class: 'card'}, knot.el,
            h('div', {class: 'nag-col'},
                h('div', {class: 'kicker hot', text: a.kicker}),
                h('div', {class: 'card-title big', text: a.title}),
                h('div', {class: 'card-body', text: a.body}),
                buttons(a.buttons),
                a.otherScreen && h('div', {class: 'card-foot line'}, h('span', {class: 'dim', text: a.otherScreen})))));
}

function pressure(a) {
    const drape = noodle(a.cast, 104, {breathe: false});
    counter = h('div', {class: 'counter', text: a.counter});
    // Noodle goes after the card so he stands in front of its top edge (head and chest)
    return h('div', {class: 'press'},
        h('div', {class: 'card'},
            h('div', {class: 'kicker hot', text: a.kicker}),
            h('div', {class: 'loud', text: a.title}),
            h('div', {class: 'card-body', text: a.body}),
            counter,
            buttons(a.buttons)),
        drape.el);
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
