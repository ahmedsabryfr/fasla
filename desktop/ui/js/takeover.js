// The break itself, one window per monitor. ?kind=main gets the message, the countdown, water and
// the way out; kind=stretch gets Noodle at full length and something to do; kind=both is a single screen.
// Esc held for 3 seconds leaves. Other keys are not blocked, only teased.
// Every word and number comes from the takeover in the core/surfaces.js picture.
import {act, emit, listen, param} from './bridge.js';
import {button, currentLook, fill, h, noodle} from './dom.js';
import {STEPS, slot} from '../core/cast.js';

let escHoldMs = 3000; // the picture says
const RING_R = 113;
const RING_LEN = 2 * Math.PI * RING_R;
const kind = param('kind') ?? 'both';

const root = h('div', {class: `take kind-${kind}`}); // not `stretch`: that is the column's own class
document.body.append(root);

let built = false;
const el = {};

function buildMain(t) {
    const ring = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    ring.setAttribute('viewBox', '0 0 250 250');
    ring.innerHTML = `<circle cx="125" cy="125" r="${RING_R}" fill="none" stroke="rgba(26,8,20,.8)" stroke-width="14"/>
        <circle class="ring-arc" cx="125" cy="125" r="${RING_R}" fill="none" stroke="#7ef0c4" stroke-width="14" stroke-linecap="round" stroke-dasharray="${RING_LEN}"/>`;
    el.arc = ring.querySelector('.ring-arc');
    el.clock = h('div', {class: 'clock'});
    el.glasses = h('div', {class: 'glasses'});
    el.waterText = h('span', {class: 'watertext'});
    el.esc = h('div', {class: 'esc'});
    el.escText = h('div', {class: 'esc-text'});
    el.tease = h('div', {class: 'tease'});
    el.teaseText = h('div', {class: 'tease-text'});
    el.esc.append(h('div', {class: 'keycap', title: t.esc.name}, h('b', {text: t.esc.key}), h('div', {class: 'esc-track'}, h('div', {class: 'esc-fill'}))), el.escText);
    el.tease.append(noodle(t.cast?.tease ?? 'tease', 62).el, el.teaseText);

    return h('div', {class: 'take-main'},
        h('div', {class: `kicker ${t.hot ? 'hot' : 'mint'}`, text: t.kicker}),
        h('div', {class: t.shout ? 'shout' : 'take-title', text: t.title}),
        h('div', {class: 'take-sub', text: t.sub}),
        h('div', {class: 'clockrow'},
            h('div', {class: 'ring'}, ring,
                h('div', {class: 'ring-text'}, el.clock, h('div', {class: 'clockcap', text: t.clockCap}))),
            h('div', {class: 'side'},
                h('div', {class: 'water'}, button(t.water.button.label, 'go', () => act(t.water.button.action)), el.glasses, el.waterText),
                h('div', {class: 'dim', text: t.water.line}),
                el.esc)),
        el.tease);
}

function buildStretch(t) {
    const lines = t.stretch.lines;
    const portrait = innerHeight > innerWidth;
    // one slot for every step, at most 45% of the column wide, so the words keep their room as he moves
    const col = kind === 'both' ? Math.min(560, innerWidth * 0.38) : Math.min(640, innerWidth * 0.8);
    const s = slot([...STEPS, 'takeover'], currentLook(), Math.round(innerHeight * (portrait ? 0.36 : 0.46)), col * 0.45);
    const tall = noodle(t.cast?.figure ?? 'takeover', s.height);
    el.tall = tall;
    el.steps = t.stretch.steps.map(st => h('div', {class: 'step'},
        h('span', {class: 'step-n', text: st.n}),
        h('span', {class: 'step-text', text: st.text}),
        h('span', {class: 'dim', text: st.time})));
    const tile = ({big, cap}) => h('div', {class: 'tile'}, h('div', {class: 'tile-big', text: big}), h('div', {class: 'tile-cap', text: cap}));
    return h('div', {class: 'stretch'},
        h('div', {class: 'stretch-top'},
            h('div', {class: 'stretch-words'},
                h('div', {class: 'stretch-line', text: lines[0]}),
                h('div', {class: 'stretch-line', text: lines[1]}),
                h('div', {class: 'stretch-line mint', text: lines[2]}),
                h('div', {class: 'take-sub', text: lines[3]})),
            h('div', {class: 'stretch-stage', style: `width:${s.width}px`}, tall.el)),
        h('div', {class: 'steps'}, el.steps),
        h('div', {class: 'tiles'}, t.stretch.tiles.map(tile)));
}

function update(t) {
    if (el.clock) {
        el.clock.textContent = t.clock;
        el.arc.setAttribute('stroke-dashoffset', String(RING_LEN * (1 - t.left)));
        el.escText.textContent = t.esc.text;
        el.esc.classList.toggle('holding', !!t.holding);
        const water = t.water.glasses.join();
        if (el.water !== water) {
            el.water = water;
            fill(el.glasses, t.water.glasses.map(full => h('i', {class: full ? 'glass full' : 'glass'})));
            el.waterText.textContent = t.water.text;
        }
        if (t.tease) {
            el.teaseText.textContent = t.tease;
            el.tease.classList.add('on');
        }
    }
    // walk down the stretch list as the break goes on, Noodle doing the step
    if (t.cast)
        el.tall?.setPose(t.cast.figure);
    t.stretch.steps.forEach((st, i) => {
        el.steps?.[i]?.classList.toggle('done', st.state === 'done');
        el.steps?.[i]?.classList.toggle('on', st.state === 'on');
    });
}

listen('state', s => {
    const t = s.takeover;
    if (!t)
        return;
    if (!built) {
        built = true;
        escHoldMs = t.esc.holdMs;
        if (kind !== 'stretch')
            root.append(buildMain(t));
        if (kind !== 'main')
            root.append(buildStretch(t));
    }
    update(t);
});

// ---- keyboard

let escTimer = 0;

function cancelEsc() {
    if (!escTimer)
        return;
    clearTimeout(escTimer);
    escTimer = 0;
    act('escUp');
}

addEventListener('keydown', e => {
    e.preventDefault();
    if (e.key === 'Escape') {
        if (!escTimer) {
            act('escDown');
            escTimer = setTimeout(() => {
                escTimer = 0;
                act('escUp');
                act('leaveBreak');
            }, escHoldMs);
        }
        return;
    }
    if (!e.repeat && !['Shift', 'Control', 'Alt', 'Meta', 'AltGraph', 'CapsLock', 'OS'].includes(e.key))
        act('key');
});
addEventListener('keyup', e => {
    if (e.key === 'Escape')
        cancelEsc();
});
addEventListener('blur', cancelEsc);

focus();
emit('hello');
