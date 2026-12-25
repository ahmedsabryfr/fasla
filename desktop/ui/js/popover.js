// The menu: the same panel, hanging from the menu bar item (macOS) or standing on the pill (Windows). What is next,
// one button, and the Today and prayer pages behind a turn. Every word and row comes from the menu in the core/surfaces.js picture.
// It opens fast and he does not flip: a thing done often should not perform.
import {PALETTE as C} from '../core/palette.js';
import {MOVES} from '../core/motion.js';
import * as M from '../core/moves.js';
import * as Panels from '../core/panels.js';
import {Actor, calmMotion, idle} from './actor.js';
import {act, emit, invoke, listen, os} from './bridge.js';
import {currentLook, fill, h} from './dom.js';
import {icon} from './icons.js';
import {Sheet, local, pill} from './panel.js';
import {homeMonitor, spot} from './placement.js';

const {MENU} = Panels;
const root = h('div', {class: 'scene'});
document.body.append(root);
const sheet = new Sheet(root);
const actor = new Actor(root);
const page = h('div', {class: 'menu'});
sheet.inner.append(page);

let menu = null, geo = null, built = '', click = null;
let shape = null;            // {from, to, t0}: the panel's height, moving when the rows or the page change
let openT = -Infinity, open = false, fitted = '';
let pageT = -Infinity;       // since when this page is up
let castNow = null, castBefore = null; // who he is on this page, and on the one before
let raf = 0;

const STAY = ['page', 'water', 'prayPause', 'prayResume'];
// Close first, then do it, like the GNOME menu. The page switch, the glass and the prayer pause stay in the menu.
function run(name, arg) {
    if (!STAY.includes(name))
        close();
    act(name, arg);
}
function close() {
    open = false;
    act('menuOpened'); // next time it starts on its first page
    invoke('hide_popover');
}

document.addEventListener('keydown', e => {
    if (e.key === 'Escape')
        close();
});

// ---- it opened. The native side shows the window and gives it focus

function opened() {
    if (open)
        return;
    open = true;
    openT = performance.now();
    act('menuOpened');
    if (os === 'mac' && click)
        act(click); // macOS opens the menu whatever the chip asks, so the glass he asked for is counted here
    wake();
}
addEventListener('focus', opened);
addEventListener('blur', () => {
    open = false;
});

// ---- the two pages

const at = (y, ...kids) => h('div', {class: 'line', style: `top:${y}px;left:${MENU.side}px;right:${MENU.side}px`}, kids);

function road(r, i) {
    const kids = [h('b', {style: `color:${C[r.colour]}`}, icon(r.icon)), h('span', {text: r.title}), h('small', {text: r.value}),
        r.button && h('button', {class: 'plus', text: r.button.label, 'aria-label': r.button.name, onclick: () => run(r.button.action)})];
    return h(r.action ? 'button' : 'div', {class: `road ${r.first ? 'first' : ''}`, 'data-id': r.id, style: `top:${MENU.rows + i * MENU.row}px`,
        onclick: r.action ? () => run(r.action, r.arg) : null}, kids);
}

const foot = (y, list) => at(y, h('div', {class: 'mfoot'}, list.map(f =>
    h('button', {'data-id': f.id, 'aria-label': f.name, title: f.name, onclick: () => run(f.action, f.arg)}, f.icon && icon(f.icon), h('span', {text: f.label})))));

const heading = (big, line) => h('div', {class: 'mhead', style: `top:${MENU.head}px`}, h('div', {class: 'mbig', text: big}), h('div', {class: 't2', text: line}));

function mainPage(m) {
    const l = Panels.menuLayout(m);
    return [heading(m.big, m.line), m.rows.map(road),
        m.go && at(l.go, pill({...m.go, style: 'go'}, run)),
        m.quick.length > 0 && at(l.quick, h('div', {class: 'quick'}, m.quick.map(b => pill({...b, style: 'soft'}, run)))),
        foot(l.foot, m.foot)];
}

const clock = ts => new Date(ts).toLocaleTimeString([], {hour: '2-digit', minute: '2-digit'});

// The day as sitting hills: the longer the sit, the higher the hill. A mint dot where he stood up.
const HILL_W = 332, HILL_H = 88;
export function hills(t) {
    const x = v => v * HILL_W;
    const parts = t.hills.map(o => {
        const a = x(o.x0), w = Math.max(6, x(o.x1 - o.x0)), high = 12 + o.h * 66;
        return `<path d="M${a} ${HILL_H} C${a + w * .25} ${HILL_H - high * 1.25} ${a + w * .75} ${HILL_H - high * 1.25} ${a + w} ${HILL_H}Z" fill="${o.hot ? C.tomato : C.pasta}" opacity="${o.open ? .55 : 1}"/>` +
            (o.taken ? `<circle cx="${a + w + 3}" cy="${HILL_H}" r="4.5" fill="${C.mint}"/>` : '') +
            (o.label ? `<text x="${Math.max(44, Math.min(HILL_W - 44, a + w / 2))}" y="${HILL_H - high * .94 - 9}" text-anchor="middle" class="hill-say ${o.hot ? 'hot' : ''}">${o.label}</text>` : '');
    });
    const el = document.createElement('template');
    el.innerHTML = `<svg class="hills" width="${HILL_W}" height="112" viewBox="0 0 ${HILL_W} 112" role="img" aria-label="Today, sit by sit">${parts.join('')}
        <path d="M0 ${HILL_H}H${HILL_W}" stroke="rgba(255, 242, 224, .25)" stroke-width="2"/>
        <g class="hill-time"><text x="0" y="108">${t.from === null ? '' : clock(t.from)}</text><text x="${HILL_W}" y="108" text-anchor="end">${t.now}</text></g></svg>`;
    return el.content.firstElementChild;
}

function todayPage(m) {
    const t = m.today, l = Panels.menuLayout(m);
    return [heading(t.big, t.line),
        h('div', {class: 'line', style: `left:24px;top:${MENU.hills}px;width:${HILL_W}px`}, hills(t)),
        h('div', {class: 'line days', style: `left:24px;top:${MENU.week}px;width:${HILL_W}px`},
            t.week.map(d => h('span', {}, h('i', {class: d.met ? 'met' : '', text: d.n}), d.day))),
        foot(l.foot, [{...t.back, id: 'back', name: t.back.label}, {...t.history, id: 'history', name: t.history.label}])];
}

// Today's prayer times in the city they are for, and the pause.
function prayerPage(m) {
    const p = m.prayer, l = Panels.menuLayout(m);
    const time = (r, i) => h('div', {class: `ptime ${r.now ? 'now' : r.next ? 'next' : ''} ${r.dim || r.small ? 'dim' : ''} ${r.small ? 'small' : ''}`, 'data-prayer': r.key,
        style: `top:${MENU.rows + i * MENU.time}px`}, h('span', {text: r.names[0]}), h('span', {class: 'ar', text: r.names[1] ?? ''}), h('b', {text: r.clock}));
    return [heading(p.big, p.line), p.rows.map(time),
        h('button', {class: 'place', 'data-id': 'place', style: `top:${MENU.place}px`, onclick: () => run(p.place.action)}, icon(p.place.icon), h('b', {text: p.place.label}), h('span', {text: p.place.sub})),
        p.pauseTitle && h('div', {class: 'line pause-title', style: `left:24px;top:${MENU.pause}px`, text: p.pauseTitle}),
        at(MENU.pause + (p.pauseTitle ? 22 : 12), h('div', {class: 'quick'}, p.pause.map(b => pill(b, run)))),
        foot(l.foot, [{...p.back, id: 'back', name: p.back.label}, {...p.settings, id: 'settings', name: p.settings.label}])];
}

function build() {
    const m = menu, turned = page.dataset.page && page.dataset.page !== m.page;
    if (turned)
        castBefore = castNow;
    page.dataset.page = m.page;
    const focused = document.activeElement?.closest?.('[data-action], [data-id]');
    const keep = focused && (focused.dataset.action ? `[data-action="${focused.dataset.action}"]` : `[data-id="${focused.dataset.id}"]`);
    fill(page, ...(m.page === 'today' ? todayPage(m) : m.page === 'prayer' ? prayerPage(m) : mainPage(m)).flat());
    if (keep)
        page.querySelector(keep)?.focus();
    if (turned) {
        pageT = performance.now();
        page.classList.toggle('from-right', m.page !== 'main');
    }
}

listen('state', s => {
    geo = s.geo ?? geo;
    // The screens are only measured when a window asks for its place, and every page waits for them. This window is
    // there from the start, so it asks first.
    if (!geo && !fitted) {
        fitted = 'first';
        invoke('fit', {w: Panels.PANELS.menu.w, h: MENU.prayer});
    }
    if (!s.menu || !geo)
        return;
    menu = s.menu;
    click = s.bar?.click ?? null;
    if (document.hasFocus() && !open)
        opened(); // should the focus event not have come
    const key = JSON.stringify([menu, menu.today && Math.floor(s.now / 60000)]);
    if (key !== built) {
        built = key;
        build();
    }
    const want = Panels.menuLayout(menu).h;
    if (shape?.to !== want)
        shape = {from: shape && open ? height(performance.now()) : want, to: want, t0: performance.now()};
    fit();
    wake();
});

const where = () => spot('menu', os === 'mac' ? geo.anchor : homeMonitor(geo), geo, Panels, {h: shape.to, room: Math.max(MENU.prayer, shape.to)});

function fit() {
    const {win} = where(), key = `${win.w}x${win.h}`;
    if (key === fitted)
        return;
    fitted = key;
    invoke('fit', {w: win.w, h: win.h});
}

const height = now => M.mix(shape.from, shape.to, calmMotion() ? 1 : M.at(now - shape.t0, 0, 260, 'inOut'));

// ---- every frame while it is open

function wake() {
    if (!raf)
        raf = requestAnimationFrame(frame);
}

function frame() {
    raf = 0;
    if (!menu || !geo)
        return;
    const now = performance.now(), calm = calmMotion(), t = now - openT;
    const {panel, home} = local(where());
    const k = calm ? 1 : M.at(t, 0, MOVES.menu.ms), tall = height(now);
    const up = home.home === 'pill', bottom = panel.y + panel.h;
    const box = {...panel, h: tall, y: up ? bottom - tall : panel.y};
    const r = M.mixRect(M.closedRect({nx: panel.nx, edge: home.edge, home: home.home}), box, k);
    const floor = box.y + MENU.floor;
    sheet.set(r, {opacity: calm ? M.at(t, 0, MOVES.reducedMs) : k > .01 ? 1 : 0, joined: home.joined ? 1 : 0, loose: up,
        light: {x: panel.nx - r.x, y: MENU.floor - 2, r: 120, colour: menu.prayer ? C.lilac : C.pasta, k}});
    // the words belong to the open panel, whatever size the sheet has on the way
    page.style.transform = `translate(${(box.x - r.x).toFixed(1)}px, ${(box.y - r.y).toFixed(1)}px)`;
    page.style.width = `${box.w}px`;
    page.style.height = `${tall}px`;
    page.style.opacity = calm ? 1 : M.at(t, 120, 300);
    const turn = calm ? 1 : M.at(now - pageT, 0, 300, 'inOut');
    for (const el of page.children)
        el.style.translate = turn < 1 ? `${((page.classList.contains('from-right') ? 26 : -26) * (1 - turn)).toFixed(1)}px 0` : '';
    page.style.setProperty('--turn', turn.toFixed(3));
    castNow = menu.today?.cast ?? menu.prayer?.cast ?? menu.cast;
    actor.set({x: panel.nx, y: M.mix(home.edge, floor, calm ? 1 : M.at(t, 60, 320, 'back')), h: Panels.PANELS.menu.fig, rot: 0,
        sx: turn < 1 ? Math.abs(1 - 2 * turn) * .9 + .1 : 1, sy: idle(now).sy, opacity: k},
    turn < .5 ? castBefore ?? castNow : castNow, currentLook(), {blink: idle(now).blink});
    if (open)
        wake();
}

emit('hello');
