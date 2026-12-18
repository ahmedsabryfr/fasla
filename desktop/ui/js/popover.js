// The popover above the pill (Windows) or under the menu bar item (macOS),
// as extension/lib/indicator.js draws it under the top bar item. Every word and which rows show
// come from the popover in the core/surfaces.js picture.
import {act, emit, invoke, listen} from './bridge.js';
import {autoFit, button, h, noodle} from './dom.js';

const ICONS = {
    snooze: 'M12 7v5l3 2M5 4 2 7m17-3 3 3M12 21a8 8 0 1 0 0-16 8 8 0 0 0 0 16Z',
    skip: 'M5 5l9 7-9 7V5Zm13 0v14',
    hold: 'M4 15v-3a8 8 0 0 1 16 0v3M4 15h3v5H5a1 1 0 0 1-1-1v-4Zm16 0h-3v5h2a1 1 0 0 0 1-1v-4Z',
    pause: 'M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5Z',
    update: 'M12 4v11m0 0-4-4m4 4 4-4M5 20h14',
    stats: 'M3 12h4l3-7 4 14 3-7h4',
    look: 'M20.4 6.6 16 4a4 4 0 0 1-8 0L3.6 6.6a1 1 0 0 0-.5 1.2l1 3a1 1 0 0 0 1.2.6L7 11v9a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1v-9l1.7.4a1 1 0 0 0 1.2-.6l1-3a1 1 0 0 0-.5-1.2Z',
    settings: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm7.4-3a7.4 7.4 0 0 0-.1-1.3l2-1.6-2-3.4-2.4 1a7.6 7.6 0 0 0-2.2-1.3L14.3 3h-4l-.4 2.4a7.6 7.6 0 0 0-2.2 1.3l-2.4-1-2 3.4 2 1.6a7.4 7.4 0 0 0 0 2.6l-2 1.6 2 3.4 2.4-1a7.6 7.6 0 0 0 2.2 1.3l.4 2.4h4l.4-2.4a7.6 7.6 0 0 0 2.2-1.3l2.4 1 2-3.4-2-1.6c.1-.4.1-.9.1-1.3Z',
};

function icon(name) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.innerHTML = `<path d="${ICONS[name]}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>`;
    return svg;
}

// Close first, then do it, like the GNOME menu.
function run(name, arg) {
    invoke('hide_popover');
    if (name === 'openStats' || name === 'openSettings')
        invoke('open_window', {name: name === 'openStats' ? 'stats' : 'settings'});
    else
        act(name, arg);
}

// the whole figure on a small lit stage; his pose follows the hour (core/cast.js STAGES.popover)
const big = noodle('fresh', 0, {stage: 'popover'});
const stageBox = h('div', {class: 'stage'}, big.el);
const kicker = h('div', {class: 'kicker'});
const title = h('div', {class: 'pop-title'});
const quip = h('div', {class: 'pop-quip'});

const track = h('div', {class: 'cycle-track'});
const move = h('div', {class: 'cycle-move'});
const fillBar = h('div', {class: 'cycle-fill'});
track.append(move, fillBar);
const cycle = h('div', {class: 'cycle'}, track);
const barLeft = h('span', {class: 'dim'});
const barRight = h('span', {class: 'dim'});
const cycleBox = h('div', {}, cycle, h('div', {class: 'cycle-labels'}, barLeft, barRight));

const tiles = h('div', {class: 'tiles'});
const rows = h('div', {class: 'rows'});
const foot = h('div', {class: 'foot-btns'});
let tile = null, row = null, footBtn = null; // made on the first picture, by id
let current = null;          // the popover picture the buttons act on

const go = button('', 'go', () => run(current.go.action));

const root = h('div', {id: 'root', class: 'pop'},
    h('div', {class: 'pop-in'},
        h('div', {class: 'pop-head'}, stageBox, h('div', {class: 'pop-headcol'}, kicker, title, quip)),
        cycleBox, tiles, go, rows, foot));
document.body.append(root);
autoFit(root);

document.addEventListener('keydown', e => {
    if (e.key === 'Escape')
        invoke('hide_popover');
});

function build(pop) {
    tile = {};
    for (const t of pop.tiles) {
        const b = h('div', {class: 'tile-big'});
        const cap = h('span');
        const extra = t.button && button(t.button.label, 'chip', () => act(t.button.action));
        extra?.setAttribute('aria-label', t.button.name);
        tiles.append(h('div', {class: 'tile'}, b, h('div', {class: 'tile-cap'}, cap, extra)));
        tile[t.id] = {b, cap};
    }
    row = {};
    pop.rows.forEach((r, ri) => {
        const t = h('span', {class: 'row-title'});
        const hint = h('span', {class: 'dim'});
        let el, chips = null;
        if (r.chips) {
            // a row of its own buttons, not one big one
            chips = r.chips.map((c, i) => button('', 'chip', () => {
                const now = current.rows[ri].chips[i];
                run(now.action, now.arg);
            }));
            el = h('div', {class: 'row'}, icon(r.icon), t, hint, h('span', {class: 'chips'}, chips));
        } else {
            el = h('button', {class: 'row', onclick: () => run(current.rows[ri].action, current.rows[ri].arg)}, icon(r.icon), t, hint);
        }
        rows.append(el);
        row[r.id] = {el, t, hint, chips};
    });
    footBtn = {};
    pop.foot.forEach((f, fi) => {
        const t = h('span', {text: f.title});
        const b = h('button', {class: 'fb', 'data-id': f.id, onclick: () => current.foot[fi].enabled && run(current.foot[fi].action)}, icon(f.icon), t);
        foot.append(b);
        footBtn[f.id] = {b, t};
    });
}

let eyeKey = '';
function drawCycle(c) {
    move.style.width = `${100 * (1 - c.move)}%`;
    fillBar.style.width = `${100 * c.progress}%`;
    const key = c.eyes.join();
    if (key !== eyeKey) {
        eyeKey = key;
        for (const e of cycle.querySelectorAll('.cycle-eye'))
            e.remove();
        for (const at of c.eyes)
            cycle.append(h('i', {class: 'cycle-eye', 'data-at': at, style: `left:${100 * at}%`}));
    }
    for (const e of cycle.querySelectorAll('.cycle-eye'))
        e.classList.toggle('done', Number(e.dataset.at) <= c.progress);
}

listen('state', s => {
    const pop = s.popover;
    if (!pop)
        return;
    current = pop;
    if (!tile)
        build(pop);
    big.setPose(pop.cast);
    quip.textContent = pop.quip;
    kicker.textContent = pop.kicker;
    title.textContent = pop.title;

    cycleBox.hidden = !pop.cycle.visible;
    drawCycle(pop.cycle);
    barLeft.textContent = pop.cycle.left;
    barRight.textContent = pop.cycle.right;

    tiles.hidden = !pop.tilesVisible;
    for (const t of pop.tiles) {
        tile[t.id].b.textContent = t.big;
        tile[t.id].cap.textContent = t.cap;
    }

    go.hidden = !pop.go.visible;
    go.textContent = pop.go.label;

    for (const r of pop.rows) {
        const made = row[r.id];
        made.el.hidden = !r.visible;
        made.t.textContent = r.title;
        made.hint.textContent = r.hint;
        made.el.classList.toggle('dim-row', !!r.dim);
        r.chips?.forEach((c, i) => {
            made.chips[i].textContent = c.label;
            made.chips[i].setAttribute('aria-label', c.name);
            made.chips[i].hidden = !c.visible;
        });
    }

    for (const f of pop.foot) {
        const made = footBtn[f.id];
        made.t.textContent = f.title;
        made.b.disabled = !f.enabled;
        made.b.title = f.name;
        made.b.setAttribute('aria-label', f.name);
    }
});

emit('hello');
