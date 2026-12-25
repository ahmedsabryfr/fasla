// The break: the panel opens until it is the whole screen, Noodle in the middle doing the stretch, a ring round his
// feet that fills, one line of words under him. One window per monitor. The others follow in step, smaller; a click
// on one brings the main one there.
// The buttons come with the mouse and go when it rests. Esc held for 3 seconds leaves. Other keys are not blocked,
// only teased. Every word and number comes from the take in the core/surfaces.js picture.
import {PALETTE as C} from '../core/palette.js';
import {MOTION, MOVES} from '../core/motion.js';
import * as M from '../core/moves.js';
import * as Panels from '../core/panels.js';
import {Actor, calmMotion, idle} from './actor.js';
import {act, emit, label, listen} from './bridge.js';
import {currentLook, fill, h} from './dom.js';
import {Sheet, title} from './panel.js';
import {homeMonitor, roleOf, spot} from './placement.js';

const {i} = roleOf(label);
const root = h('div', {class: 'scene take'});
document.body.append(root);
const sheet = new Sheet(root);
const actor = new Actor(root);
const RING = 'M100 5 A94 25 0 1 1 99.9 5';
const ring = (() => {
    const t = document.createElement('template');
    t.innerHTML = `<svg class="ring" viewBox="0 0 200 60" aria-hidden="true"><ellipse cx="100" cy="30" rx="94" ry="25" fill="none" stroke="rgba(255, 242, 224, .16)" stroke-width="5"/>
        <path d="${RING}" pathLength="100" fill="none" stroke-width="6" stroke-linecap="round"/></svg>`;
    return t.content.firstElementChild;
})();
const arc = ring.lastElementChild;
const top = h('div', {class: 'take-top'});
const line = h('div', {class: 'take-title'});
const sub = h('div', {class: 'take-sub'});
const dock = h('div', {class: 'dock'});
const tease = h('div', {class: 'tease', role: 'status'});
root.append(ring, top, line, sub, dock, tease);

let take = null, geo = null, at = 0;     // the state it draws; at: the clock when it came
let step = null, stepT = 0;              // the step on screen, and since when
let t0 = 0, shutT = 0, from = null;      // opening and shutting
let companion = false, sized = '', L = null;
let raf = 0, buttons = {};

const place = (el, o) => Object.assign(el.style, Object.fromEntries(Object.entries(o).map(([k, v]) => [k, `${v}px`])));

function layout() {
    const key = `${innerWidth}x${innerHeight}${companion}`;
    if (key === sized)
        return;
    sized = key;
    L = Panels.stageLayout({w: innerWidth, h: innerHeight}, companion);
    root.classList.toggle('companion', companion);
    place(ring, {width: L.ring.w, height: L.ring.h, left: L.x - L.ring.w / 2, top: L.ring.y});
    place(line, {top: L.title.y, fontSize: L.title.size});
    place(sub, {top: L.sub.y, fontSize: L.sub.size});
    place(tease, {top: L.sub.y - 6});
    place(top, {top: L.top.y, fontSize: L.top.size});
}

// Where the panel was that this opens out of, and he on it; else his home, or the bottom of a screen he only visits.
function origin(s) {
    const f = s.take.from;
    if (f && (f.every || i === homeMonitor(geo))) {
        const {panel} = spot(f.kind, i, geo, Panels), size = Panels.sizeOf(f.kind);
        return {rect: panel, fig: {x: panel.nx, floor: panel.floor, h: size.fig}, colour: size.ground ? C[size.ground] : C.card};
    }
    if (i !== homeMonitor(geo))
        return {rect: {x: innerWidth / 2 - 20, y: innerHeight, w: 40, h: 0, r: 8}, fig: null, colour: C.stage};
    return {rect: homeRect(), fig: null, colour: C.stage};
}
function homeRect() {
    const {panel, home} = spot('hang', i, geo, Panels);
    return M.closedRect({nx: home.nx ?? panel.nx, edge: home.edge, home: home.home});
}

listen('state', s => {
    geo = s.geo ?? geo;
    if (!geo?.monitors[i])
        return;
    if (!s.take) {
        if (take && !shutT)
            shutT = performance.now();
        wake();
        return;
    }
    if (!take || take.id !== s.take.id) {
        from = origin(s);
        t0 = performance.now();
        shutT = 0;
        step = null;
        act('takeOpen');
    }
    take = s.take;
    at = performance.now();
    companion = take.at !== i;
    // while a prayer waits for an answer the buttons stay, and nothing is counted
    root.classList.toggle('prayer', !!take.prayer);
    ring.style.display = take.step.ring === null ? 'none' : '';
    layout();
    if (step?.id !== take.step.id) {
        step = take.step;
        stepT = performance.now();
        words();
    }
    step = take.step;
    if (step.clock)
        line.textContent = step.clock;
    top.textContent = companion ? '' : take.clock;
    tease.textContent = take.tease ?? '';
    tease.classList.toggle('on', !!take.tease && !companion);
    drawDock();
    wake();
});

// On the walk nobody is near the screen, so the time left is the big thing and the words go under it.
function words() {
    const s = take.step, walk = s.clock !== null;
    line.classList.toggle('mint', s.id === 'end');
    line.classList.toggle('lilac', take.light === 'lilac');
    fill(line, walk ? s.clock : [...title(s.title).childNodes]);
    fill(sub, companion && !walk ? '' : walk ? `${s.title.join(' ')} ${companion ? '' : s.sub}` : s.sub);
}

function drawDock() {
    const key = companion ? 'companion' : JSON.stringify(take.dock);
    if (dock.dataset.key === key)
        return;
    dock.dataset.key = key;
    if (companion) {
        fill(dock, h('span', {class: 'dock-hint', text: take.companion}));
        return;
    }
    buttons = {};
    fill(dock, take.dock.map(b => {
        const hold = b.holdMs ? h('i', {class: 'hold'}) : null;
        const el = h('button', {class: `b ${b.style === 'lilac' ? 'b-lilac' : 'b-soft'}`, 'data-id': b.id, 'aria-label': b.name},
            hold, h('span', {text: b.label}), b.value && h('small', {text: b.value}));
        if (hold)
            holdDown(el, b);
        else
            el.addEventListener('click', () => act(b.action));
        buttons[b.id] = el;
        return el;
    }), h('span', {class: 'dock-hint', text: take.esc.text}));
}

// ---- leaving: the button or Esc, held

let holding = 0;

function press(ms) {
    if (holding || !ms)
        return;
    act('escDown');
    root.style.setProperty('--hold-ms', `${ms}ms`);
    root.classList.add('holding');
    awake();
    holding = setTimeout(() => {
        letGo();
        act('leaveBreak');
    }, ms);
}
function letGo() {
    if (!holding)
        return;
    clearTimeout(holding);
    holding = 0;
    root.classList.remove('holding');
    act('escUp');
}
function holdDown(el, b) {
    el.addEventListener('pointerdown', () => press(b.holdMs));
    for (const e of ['pointerup', 'pointerleave', 'pointercancel'])
        el.addEventListener(e, letGo);
}

addEventListener('keydown', e => {
    if (!take || shutT)
        return;
    if (e.key === 'Escape') {
        e.preventDefault();
        press(take.esc.holdMs);
        return;
    }
    // Tab, Enter and the space bar reach the buttons
    if (['Tab', 'Enter', ' '].includes(e.key)) {
        awake();
        return;
    }
    e.preventDefault();
    if (!e.repeat && !['Shift', 'Control', 'Alt', 'Meta', 'AltGraph', 'CapsLock', 'OS'].includes(e.key))
        act('key');
});
addEventListener('keyup', e => {
    if (e.key === 'Escape')
        letGo();
});
addEventListener('blur', letGo);

// ---- the mouse brings the buttons, and a click on a companion brings the break there

let rest = 0, seen = null;
function awake() {
    root.classList.add('awake');
    clearTimeout(rest);
    rest = setTimeout(() => {
        if (!holding && !dock.contains(document.activeElement))
            root.classList.remove('awake');
    }, MOTION.dock.restMs);
}
addEventListener('pointermove', e => {
    // a window that opens under a still mouse is told of a move too
    if (seen && (seen[0] !== e.screenX || seen[1] !== e.screenY))
        awake();
    seen = [e.screenX, e.screenY];
});
root.addEventListener('click', () => {
    if (companion && take)
        act('takeHere', i);
});

// ---- every frame

function wake() {
    if (!raf)
        raf = requestAnimationFrame(frame);
}

function frame() {
    raf = 0;
    if (!take || !L)
        return;
    layout();
    const now = performance.now(), calm = calmMotion(), look = currentLook();
    const full = {x: 0, y: 0, w: innerWidth, h: innerHeight, r: 0};
    const k = calm ? 1 : M.open(now - t0), z = shutT && !calm ? 1 - M.shut(now - shutT) : 0;
    const gone = shutT && now - shutT >= (calm ? MOVES.reducedMs : MOVES.shut.ms);
    const appear = calm ? M.at(now - t0, 0, MOVES.reducedMs) * (shutT ? 1 - M.at(now - shutT, 0, MOVES.reducedMs) : 1) : 1;
    const homed = i === homeMonitor(geo);
    const rect = z > 0 ? M.mixRect(full, homed ? homeRect() : {x: innerWidth / 2 - 20, y: innerHeight, w: 40, h: 0, r: 8}, z) : M.mixRect(from.rect, full, k);
    const f0 = from.fig ?? {x: rect.x + rect.w / 2, floor: rect.y + rect.h, h: 20};
    const fig = {x: L.x, floor: L.floor, h: L.fig};
    sheet.set(rect, {
        opacity: gone ? 0 : appear, joined: 0, colour: k < .5 ? from.colour : C.stage, alpha: M.mix(1, .95, k),
        light: {x: M.mix(f0.x - rect.x, L.x, k), y: M.mix(f0.floor - rect.y, L.floor, k), r: M.mix(f0.h * .85, innerHeight * .62, k), colour: C[take.light], k: 1 - z},
    });
    // he is somewhere between two states of the clock: the ring moves on by itself
    const ringNow = step.id === 'end' || step.ring === null ? 1 : M.clamp(step.ring + (now - at) / 1000 / step.seconds);
    if (gone)
        actor.hide();
    else if (shutT)
        actor.set(calm ? {x: L.x, y: L.floor, h: L.fig, rot: 0, sx: 1, sy: 1, opacity: appear}
            : M.leave(now - shutT, {...fig, edge: homed ? homeEdge() : innerHeight, home: homed ? spot('hang', i, geo, Panels).home.home : 'pill', tox: homed ? homeRect().x + 29 : L.x}), step.cast, look, {ground: 1 - z});
    else if (k < 1)
        actor.set({...M.glide(k, f0, fig, 24), opacity: from.fig ? 1 : k}, k < .5 && take.from ? take.prayer ? step.cast : take.from.kind : take.prayer ? step.cast : 'step-stand', look, {ground: 1 - Math.sin(k * Math.PI)});
    else
        actor.set({x: L.x, y: L.floor, h: L.fig, rot: 0, sx: 1, sy: idle(now).sy, opacity: appear}, step.cast, look, {ms: now - stepT + 200, blink: idle(now).blink});

    const o = (k < 1 ? 0 : M.at(now - Math.max(stepT, t0 + (calm ? 0 : MOVES.open.ms) - 80), 0, 240)) * (shutT ? 1 - M.at(now - shutT, 0, 120) : 1);
    for (const e of [ring, line, sub, top, dock, tease])
        e.style.setProperty('--on', o.toFixed(3));
    root.style.setProperty('--dy', `${((1 - o) * 10).toFixed(1)}px`);
    arc.setAttribute('stroke', C[step.colour]);
    arc.setAttribute('stroke-dasharray', `${(100 * ringNow).toFixed(2)} 200`);
    if (!gone)
        wake();
}
const homeEdge = () => spot('hang', i, geo, Panels).home.edge;

focus();
emit('hello');
