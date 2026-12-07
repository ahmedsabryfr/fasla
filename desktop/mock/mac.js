// The macOS desktop for mock.js: displays with a menu bar, a Dock, app windows, and a switch that
// puts a display into another app's fullscreen Space. There is no native Mac code yet: these are
// the rules it is to follow, written here once so the Rust side can be written to match.
//
// Where windows go, and the rules for levels and Spaces, are in ui/js/placement.js. This file
// measures what those rules need: the displays, the visible frames, the menu bar items.

let c; // what mock.js shares: native, desk, commands, create, place, setRect, ...

export const QUERY = '&os=mac';

const MENU_BAR = 24;
const MENU_BAR_NOTCH = 37;
const DOCK = 70;         // the Dock's band at the bottom of display 0, margin included

export function monitors(params) {
    return [
        {name: 'Built-in Retina Display 1512x982', x: 0, y: 0, w: 1512, h: 982, builtIn: true, dock: true},
        {name: 'Second display 1280x800', x: 1512, y: 0, w: 1280, h: 800},
    ].slice(0, Number(params.get('monitors') ?? 2));
}

export function setup(ctx) {
    c = ctx;
    const {native, params} = c;
    native.notch = params.get('notch') !== '0';
    native.active = 0;
    native.anchor = 0;
    native.frontApp = 'Notes';
    native.item = null;
    native.wiggleFrames = 0;
    for (const m of native.monitors)
        m.fs = false;
    for (const i of (params.get('fullscreen') ?? '').split(',').filter(Boolean).map(Number)) {
        if (native.monitors[i - 1])
            native.monitors[i - 1].fs = true;
    }
}

// ---- geometry

const bar = m => m.builtIn && c.native.notch ? MENU_BAR_NOTCH : MENU_BAR;

function visible(m) {
    if (m.fs)
        return {x: m.x, y: m.y, w: m.w, h: m.h};
    const top = bar(m);
    return {x: m.x, y: m.y + top, w: m.w, h: m.h - top - (m.dock ? DOCK : 0)};
}

// the Noodle item on display i, in desk coordinates
function item(i) {
    const el = c.desk.querySelector(`.monitor[data-monitor="${i}"] .noodle-item`);
    const d = c.desk.getBoundingClientRect();
    const r = el.getBoundingClientRect();
    return {x: r.left - d.left, w: r.width, right: r.right - d.left};
}

// what the Mac side is to measure for ui/js/placement.js, in points
export function geometry() {
    const {native} = c;
    return {
        monitors: native.monitors.map(m => ({...m, work: visible(m), scale: 1, menuBar: bar(m)})),
        primary: 0,
        active: native.active,
        anchor: native.anchor,
        items: native.monitors.map((_m, i) => item(i)),
    };
}

export const windowAt = () => [0, 0];

export const windowBar = title =>
    `<div class="bar mac-bar"><span class="lights"><button title="Close"></button><i></i><i></i></span><span>${title}</span></div>`;

// ---- the desktop

const ICON = {
    apple: '<svg viewBox="0 0 24 24"><path fill="currentColor" d="M16.4 12.6c0-2.2 1.8-3.3 1.9-3.3-1-1.5-2.6-1.7-3.2-1.7-1.4-.1-2.6.8-3.3.8-.7 0-1.8-.8-2.9-.8-1.5 0-2.9.9-3.6 2.2-1.5 2.7-.4 6.6 1.1 8.8.7 1.1 1.6 2.3 2.8 2.2 1.1 0 1.5-.7 2.9-.7 1.3 0 1.7.7 2.9.7 1.2 0 1.9-1.1 2.7-2.1.8-1.2 1.2-2.4 1.2-2.5 0 0-2.3-.9-2.5-3.6Zm-2.2-6.5c.6-.7 1-1.8.9-2.8-.9 0-1.9.6-2.6 1.3-.6.7-1.1 1.7-.9 2.7 1 .1 2-.5 2.6-1.2Z"/></svg>',
    battery: '<svg viewBox="0 0 30 14"><rect x="1" y="1" width="24" height="12" rx="3.5" fill="none" stroke="currentColor" stroke-opacity=".5"/><rect x="3" y="3" width="17" height="8" rx="1.8" fill="currentColor"/><path d="M27 5v4c.9-.3 1.5-1.1 1.5-2s-.6-1.7-1.5-2Z" fill="currentColor" fill-opacity=".5"/></svg>',
    wifi: '<svg viewBox="0 0 20 16"><path fill="currentColor" d="M10 13.6 12.2 11a3.2 3.2 0 0 0-4.4 0L10 13.6Zm-3.4-4a5 5 0 0 1 6.8 0l1.2-1.4a6.9 6.9 0 0 0-9.2 0l1.2 1.4ZM3.8 6.4a9 9 0 0 1 12.4 0l1.2-1.4a10.8 10.8 0 0 0-14.8 0l1.2 1.4Z"/></svg>',
    control: '<svg viewBox="0 0 18 16"><rect x="1" y="2" width="16" height="5" rx="2.5" fill="none" stroke="currentColor" stroke-width="1.4"/><circle cx="14.5" cy="4.5" r="1.6" fill="currentColor"/><rect x="1" y="9" width="16" height="5" rx="2.5" fill="none" stroke="currentColor" stroke-width="1.4"/><circle cx="3.5" cy="11.5" r="1.6" fill="currentColor"/></svg>',
    search: '<svg viewBox="0 0 16 16"><circle cx="6.5" cy="6.5" r="4.6" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="m10 10 4.2 4.2" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
};

const MENUS = {
    Notes: ['File', 'Edit', 'Format', 'View', 'Window', 'Help'],
    Safari: ['File', 'Edit', 'View', 'History', 'Bookmarks', 'Window', 'Help'],
    Keynote: ['File', 'Edit', 'Insert', 'Slide', 'Format', 'Arrange', 'View', 'Play', 'Window', 'Help'],
    Photos: ['File', 'Edit', 'Image', 'View', 'Window', 'Help'],
};

const DOCK_APPS = [
    ['finder', true], ['safari', true], ['notes', true], ['photos', true], ['keynote', true], ['terminal', false], ['settings', false], ['sep'], ['trash'],
];

const lights = '<span class="lights"><i></i><i></i><i></i></span>';

function notesWindow() {
    return `<div class="mac-app notes" data-app="Notes" style="left:110px;top:90px;width:760px;height:520px">
      <div class="tb">${lights}<b>Notes</b></div>
      <div class="notes-body">
        <div class="side"><p class="h">iCloud</p><p class="on">Notes</p><p>Work</p><p>Recipes</p><p>Trips</p></div>
        <div class="list"><p class="on"><b>Launch checklist</b><span>Today · Ship the build</span></p><p><b>Pasta, properly</b><span>Yesterday · Salt the water</span></p><p><b>Lisbon</b><span>Monday · Trams and tiles</span></p></div>
        <div class="note"><h2>Launch checklist</h2>
          <p class="tag t1">Release notes</p><p class="tag t2">Icons at every size</p><p class="tag t3">Signed and notarised</p><p class="tag t4">Tell the team</p>
          <p>Typing away, the way one does for hours. Noodle has been counting.</p></div>
      </div></div>`;
}

function photosWindow() {
    const tiles = ['#ff6b6b', '#ffd93d', '#6bcB77', '#4d96ff', '#c77dff', '#ff9f1c', '#2ec4b6', '#e71d36', '#f4a261', '#90be6d', '#577590', '#f15bb5']
        .map(col => `<i style="background:linear-gradient(135deg, ${col}, ${col}88)"></i>`).join('');
    return `<div class="mac-app photos" data-app="Photos" style="left:640px;top:330px;width:560px;height:400px">
      <div class="tb">${lights}<b>Photos</b></div><div class="grid">${tiles}</div></div>`;
}

function safariWindow() {
    return `<div class="mac-app safari" data-app="Safari" style="left:90px;top:70px;width:960px;height:600px">
      <div class="tb">${lights}<span class="url">pasta-weekly.example</span></div>
      <div class="page"><div class="hero"><h1>Forty shapes of pasta</h1><p>and the sauce each one wants</p></div>
        <div class="cards"><div class="pc" style="--c:#ff8a5b">Rigatoni</div><div class="pc" style="--c:#ffd166">Farfalle</div><div class="pc" style="--c:#06d6a0">Orecchiette</div><div class="pc" style="--c:#118ab2">Bucatini</div></div>
        <p class="txt">A long read about tubes, ridges and how sauce clings to them.</p></div></div>`;
}

function fullscreenApp() {
    return `<div class="fs-app" data-app="Keynote"><div class="slide"><h1>Q4 in one slide</h1>
      <div class="bars"><i style="height:40%;--c:#ff6f91"></i><i style="height:62%;--c:#ffc75f"></i><i style="height:78%;--c:#00c9a7"></i><i style="height:94%;--c:#4d8bff"></i></div>
      <p>Keynote, playing full screen in its own Space</p></div></div>`;
}

function menuBar(m) {
    return `<div class="hot"></div><div class="menubar">
      <span class="mb-left"><span class="apple">${ICON.apple}</span><b class="app-name"></b><span class="menus"></span></span>
      ${m.builtIn ? '<span class="notch"></span>' : ''}
      <span class="mb-right"><span class="mb-item noodle-item" title="Noodle"><canvas></canvas></span>
        <span class="mb-item">${ICON.battery}</span><span class="mb-item">${ICON.wifi}</span><span class="mb-item">${ICON.search}</span>
        <span class="mb-item">${ICON.control}</span><span class="mb-clock"></span></span></div>`;
}

function dock() {
    return `<div class="dock">${DOCK_APPS.map(([name, running]) => name === 'sep' ? '<span class="sep"></span>'
        : `<span class="tile ${name} ${running ? 'running' : ''}" title="${name}"></span>`).join('')}</div>`;
}

export function buildDesk() {
    const {desk, native} = c;
    const mons = native.monitors;
    desk.classList.add('mac');
    desk.style.width = `${Math.max(...mons.map(m => m.x + m.w))}px`;
    desk.style.height = `${Math.max(...mons.map(m => m.y + m.h))}px`;
    mons.forEach((m, i) => {
        const el = document.createElement('div');
        el.className = 'monitor mac-display';
        el.dataset.monitor = i;
        el.style.cssText = `left:${m.x}px;top:${m.y}px;width:${m.w}px;height:${m.h}px;--bar:${bar(m)}px`;
        el.innerHTML = `${i === 0 ? notesWindow() + photosWindow() : safariWindow()}${fullscreenApp()}
            ${m.dock ? dock() : ''}${menuBar(m)}<div class="name">${m.name}</div>`;
        desk.append(el);

        const it = el.querySelector('.noodle-item');
        it.addEventListener('click', () => {
            native.anchor = native.active = i;
            c.commands.toggle_popover('tray');
            paint();
        });
        it.addEventListener('contextmenu', e => {
            e.preventDefault();
            native.anchor = i;
            const r = it.getBoundingClientRect();
            c.trayMenu(`left:${r.left}px;top:${r.bottom + 2}px`);
            document.getElementById('tray-menu').classList.add('mac-menu');
        });
        // a click on a display makes it the active one, a click on a window brings its app forward
        el.addEventListener('pointerdown', e => {
            if (e.target.closest('.menubar'))
                return;
            native.active = i;
            const app = e.target.closest('[data-app]');
            if (app) {
                native.frontApp = app.dataset.app;
                for (const a of el.querySelectorAll('.mac-app'))
                    a.classList.toggle('front', a === app);
            }
            paint();
        });
    });
    controls();
    paint();
}

// What the menu bars show: the frontmost app, its menus, which display is active, the notch.
function paint() {
    const {desk, native} = c;
    native.monitors.forEach((m, i) => {
        const el = desk.querySelector(`.monitor[data-monitor="${i}"]`);
        el.classList.toggle('fs', m.fs);
        el.classList.toggle('active', i === native.active);
        el.classList.toggle('notched', !!m.builtIn && native.notch);
        el.style.setProperty('--bar', `${bar(m)}px`);
        const app = m.fs ? 'Keynote' : native.frontApp;
        el.querySelector('.app-name').textContent = app;
        el.querySelector('.menus').innerHTML = (MENUS[app] ?? MENUS.Notes).map(t => `<span>${t}</span>`).join('');
    });
    const pop = native.wins.get('popover');
    for (const [i, it] of desk.querySelectorAll('.noodle-item').entries())
        it.classList.toggle('open', !!pop?.visible && i === native.anchor);
}

// the extra row in the control strip: notch and fullscreen Spaces
function controls() {
    const {native, $} = c;
    const g = document.createElement('div');
    g.className = 'group';
    g.id = 'mac-controls';
    g.innerHTML = `<b>macOS</b><label><input type="checkbox" id="notch"> notch</label>${native.monitors.map((m, i) =>
        `<label><input type="checkbox" data-fullscreen="${i}"> app full screen on ${i + 1}</label>`).join('')}`;
    $('controls').insertBefore(g, $('status'));
    $('notch').checked = native.notch;
    $('notch').onchange = () => {
        native.notch = $('notch').checked;
        relayout();
    };
    for (const box of g.querySelectorAll('[data-fullscreen]')) {
        const i = Number(box.dataset.fullscreen);
        box.checked = native.monitors[i].fs;
        box.onchange = () => native.fullscreen(i, box.checked);
    }
}

// Put display i into (or out of) another app's fullscreen Space, as a green button would.
// Going full screen makes that app the one in front, so its display becomes the active one.
export function fullscreen(i, on) {
    const {native} = c;
    native.monitors[i].fs = on;
    if (on)
        native.active = i;
    document.querySelector(`[data-fullscreen="${i}"]`).checked = on;
    relayout();
}

// the menu bar changed height or went away: everything that hangs from it moves
function relayout() {
    paint();
    for (const [label, w] of c.native.wins) {
        if (!w.full && !w.frame && label !== 'brain')
            c.place(label, w);
    }
}

export function startWindows() {
    const {native, create} = c;
    native.fullscreen = fullscreen;
    native.setActive = i => {
        native.active = i;
        paint();
    };
    const pop = create('popover', 'popover');
    // the item stays highlighted while its popover is open, as macOS does
    new MutationObserver(paint).observe(pop.el, {attributes: true, attributeFilter: ['style']});
}

export const opensPopover = target => !!target.closest('.noodle-item');

export function clock(t) {
    const text = t.toLocaleDateString('en-GB', {weekday: 'short', day: 'numeric', month: 'short'}).replace(',', '') +
        '  ' + t.toLocaleTimeString('en-GB', {hour: '2-digit', minute: '2-digit'});
    for (const el of c.desk.querySelectorAll('.mb-clock'))
        el.textContent = text;
}

// ---- commands

export function dragPill() {
    c.note('drag_pill: there is no pill on macOS');
}

// The picture is drawn at 2x and macOS shows it 18 pt high.
export function setTray({tooltip, icon, title, frame}) {
    const {native, desk} = c;
    native.item = {tooltip, title, w: icon?.w ?? native.item?.w, h: icon?.h ?? native.item?.h};
    if (frame === 'wiggle')
        native.wiggleFrames++;
    for (const it of desk.querySelectorAll('.noodle-item')) {
        it.title = tooltip;
        it.setAttribute('aria-label', title);
        if (!icon)
            continue;
        const cv = it.querySelector('canvas');
        cv.width = icon.w;
        cv.height = icon.h;
        cv.style.width = `${icon.w / 2}px`;
        cv.style.height = `${icon.h / 2}px`;
        cv.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(icon.rgba), icon.w, icon.h), 0, 0);
    }
}
