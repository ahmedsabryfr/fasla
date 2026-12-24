// The pill above the taskbar: Noodle's home on Windows, which has no bar for him. His face, a line that fills through
// the hour, and a few letters only when they matter. A click opens the menu, a drag moves him.
// On macOS the menu bar item takes its place (menubar-item.js).
import {CHIP, PALETTE as C} from '../core/palette.js';
import {MOVES} from '../core/motion.js';
import * as M from '../core/moves.js';
import {calmMotion} from './actor.js';
import {act, emit, invoke, listen} from './bridge.js';
import {autoFit, h, head} from './dom.js';
import {wiggle} from './motion.js';

const DRAG_PX = 4;

const mini = head('fresh', 26);
const text = h('span', {class: 'pill-text'});
const fillBar = h('i');
const line = h('span', {class: 'pill-line'}, fillBar);
const dot = h('i', {class: 'pill-dot', hidden: true}); // a break that waits, or a newer version
const pill = h('div', {class: 'pill', role: 'button', tabindex: '0', title: 'Fasla'}, mini.el, line, text, dot);
const root = h('div', {id: 'root', class: 'pill-wrap'}, pill);
document.body.append(root);
autoFit(root);
let click = null;

const press = () => click ? act(click) : invoke('toggle_popover');

// A press that moves is a drag, a press that doesn't is a click.
let down = null;
pill.addEventListener('pointerdown', e => {
    if (e.button !== 0)
        return;
    down = {x: e.screenX, y: e.screenY};
    pill.setPointerCapture(e.pointerId);
});
pill.addEventListener('pointermove', e => {
    if (down && Math.hypot(e.screenX - down.x, e.screenY - down.y) > DRAG_PX) {
        down = null;
        pill.releasePointerCapture(e.pointerId);
        invoke('drag_pill');
    }
});
pill.addEventListener('pointerup', () => {
    if (down)
        press();
    down = null;
});
pill.addEventListener('keydown', e => {
    if (e.key === 'Enter' || e.key === ' ')
        press();
});

// Something came home, or a glass was counted: a bounce.
function bounce() {
    if (calmMotion())
        return;
    const frames = Array.from({length: 46}, (_, i) => {
        const [x, y] = M.bounce(i * 20);
        return {transform: `scale(${x}, ${y})`};
    });
    pill.animate(frames, {duration: 900});
}

let wiggled = 0, tone = null, busy = false;
listen('state', s => {
    if (!s.bar) {
        text.textContent = 'locked';
        text.hidden = false;
        line.hidden = dot.hidden = true;
        return;
    }
    const p = s.bar;
    if (p.wiggle && p.wiggle !== wiggled) {
        // the posture reminder: stand up straight for a moment, then shimmy
        wiggled = p.wiggle;
        pill.dataset.wiggles = Number(pill.dataset.wiggles ?? 0) + 1;
        mini.setPose('straighten');
        wiggle(mini.el);
    }
    mini.setPose(p.cast);
    const [bg, ink, fill] = CHIP[p.tone];
    pill.style.setProperty('--chip-ms', `${['eye', 'water'].includes(p.tone) || ['eye', 'water'].includes(tone) ? MOVES.chip.calmMs : MOVES.chip.ms}ms`);
    pill.style.background = bg;
    pill.style.color = ink;
    pill.dataset.tone = p.tone;
    text.textContent = p.text;
    text.hidden = !p.text;
    line.hidden = p.line === null || !!p.text;
    fillBar.style.width = `${100 * (p.line ?? 0)}%`;
    fillBar.style.background = fill ?? C.pasta;
    dot.hidden = !p.dot;
    dot.style.background = p.dot ? C[p.dot] : '';
    pill.title = p.tooltip;
    pill.setAttribute('aria-label', p.spoken);
    click = p.click;
    const up = !!(s.panel || s.take);
    if ((busy && !up) || (p.dot === 'pasta' && tone !== 'held' && p.tone === 'held') || (tone === 'water' && p.tone === 'eye'))
        setTimeout(bounce, busy && !up ? MOVES.tuck.lively.ms - 40 : 0);
    busy = up;
    tone = p.tone;
});

emit('hello');
