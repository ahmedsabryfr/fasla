// The Windows desktop for mock.js: two monitors with a taskbar and a tray, and the pill.
// Where windows go is ui/js/placement.js, asked through the brain as shell.rs asks it.

let c; // what mock.js shares: native, desk, commands, create, place, setRect, ...

export const QUERY = '';

export function monitors(params) {
    return [
        {name: 'Primary 1440x900', x: 0, y: 0, w: 1440, h: 900, work: {x: 0, y: 0, w: 1440, h: 852}},
        {name: 'Second 1280x800', x: 1440, y: 0, w: 1280, h: 800, work: {x: 1440, y: 0, w: 1280, h: 800}},
    ].slice(0, Number(params.get('monitors') ?? 2));
}

export function setup(ctx) {
    c = ctx;
}

export function buildDesk() {
    const {desk, native, $} = c;
    const mons = native.monitors;
    desk.style.width = `${Math.max(...mons.map(m => m.x + m.w))}px`;
    desk.style.height = `${Math.max(...mons.map(m => m.y + m.h))}px`;
    mons.forEach((m, i) => {
        const el = document.createElement('div');
        el.className = 'monitor';
        el.dataset.monitor = i;
        el.style.cssText = `left:${m.x}px;top:${m.y}px;width:${m.w}px;height:${m.h}px`;
        el.innerHTML = `<div class="name">${m.name}</div><div class="fake-app">typing...</div>`;
        if (i === 0)
            el.insertAdjacentHTML('beforeend', '<div class="taskbar"><span id="tray-tip"></span><canvas id="tray" width="32" height="32" title="Noodle"></canvas><span>12:00</span></div>');
        desk.append(el);
    });
    $('tray').addEventListener('click', () => c.commands.toggle_popover('tray'));
    $('tray').addEventListener('contextmenu', e => {
        e.preventDefault();
        const r = $('tray').getBoundingClientRect();
        c.trayMenu(`right:${innerWidth - r.right}px;bottom:${innerHeight - r.top + 4}px`);
    });
}

export function startWindows() {
    c.create('pill', 'pill');
    c.create('popover', 'popover');
}

export const opensPopover = target => target.id === 'tray';

export const windowAt = name => [name === 'stats' ? 300 : 240, 40];
export const windowBar = title => `<div class="bar"><span>${title}</span><button title="Close">×</button></div>`;

// ---- what shell.rs measures for ui/js/placement.js

export function geometry() {
    const {native} = c;
    const p = native.wins.get('pill');
    return {
        monitors: native.monitors.map(m => ({...m, scale: 1})),
        primary: 0,
        pill: p?.x === undefined ? null : {x: p.x, y: p.y, w: p.w, h: p.h},
        pillAt: native.pillPos,
    };
}

// ---- commands only Windows has

export function dragPill() {
    // The OS moves the window in the real app. Here the pill's own frame keeps the mouse
    // until the button comes up, so follow it there.
    const {native, place} = c;
    const w = native.wins.get('pill');
    const inner = w.el.contentWindow;
    let grab = null; // where in the pill the mouse holds it
    const move = e => {
        grab ??= [e.clientX, e.clientY];
        native.pillPos = [Math.round(w.x + e.clientX - grab[0]), Math.round(w.y + e.clientY - grab[1])];
        place('pill', w);
    };
    const up = () => {
        inner.removeEventListener('pointermove', move);
        inner.removeEventListener('pointerup', up);
    };
    inner.addEventListener('pointermove', move);
    inner.addEventListener('pointerup', up);
}

export function setTray({tooltip, icon}) {
    const {$} = c;
    $('tray').title = tooltip;
    $('tray-tip').textContent = tooltip;
    if (icon) {
        const ctx = $('tray').getContext('2d');
        ctx.putImageData(new ImageData(new Uint8ClampedArray(icon.rgba), icon.w, icon.h), 0, 0);
    }
}
