// The mock desktop plays the native side (src-tauri/) for the web side, in an ordinary browser.
// Monitors are divs, windows are iframes, the sensors and the clock are the controls at the top.
// It answers the same commands and sends the same events as the Rust code, see desktop/README.md.
//
// This file is the part both systems share. The desktop itself, and where each window goes, is in
// win.js (follows src-tauri/src/shell.rs) or mac.js (the rules the macOS side is to follow).
// ?os=mac picks the Mac.

const params = new URLSearchParams(location.search);
const OS = params.get('os') === 'mac' ? 'mac' : 'windows';
const plat = await import(OS === 'mac' ? './mac.js' : './win.js');
const placement = await import('/js/placement.js');
const panels = await import('/core/panels.js');
const MONITORS = plat.monitors(params);
const Z = {glow: 10, alert: 20, card: 30, pill: 40, popover: 50, take: 60};

const desk = document.getElementById('desk');
const $ = id => document.getElementById(id);

const native = {
    os: OS,
    offset: 0,
    locked: false,
    docs: {log: null, state: null, settings: null, updates: null, prayer: null},
    version: '0.1.2',        // the version this pretend app is; "offer an update" offers a later one
    update: null,            // what update_check finds: {version, notes} or null
    wins: new Map(),         // label -> {el, frame, role, m, w, h, visible}
    listeners: [],           // {label, name, fn, win}
    want: {},
    gray: false,
    pillPos: null,
    popoverHiddenAt: 0,
    after: new Map(),        // label -> 'show' or 'focus', done once the brain has placed it
    zone: null,              // the computer's time zone, for a trip; null is the browser's own
    lastState: null,
    log: [],
    monitors: MONITORS,
};
window.__noodleMock = native;

// ---- what a window sees: the same four calls as bridge.js gets from Tauri

native.port = (label, win) => ({
    invoke: (cmd, args = {}) => new Promise((resolve, reject) => {
        queueMicrotask(() => {
            try {
                const out = commands[cmd] ? commands[cmd](label, args) : reject(new Error(`mock: no command ${cmd}`));
                // a command may take its time (update_install), as an async Rust command does
                Promise.resolve(out).then(v => resolve(v === undefined || v === null ? null : win.JSON.parse(JSON.stringify(v))), reject);
            } catch (e) {
                reject(e);
            }
        });
    }),
    emit: (name, data) => queueMicrotask(() => deliver(name, JSON.stringify(data ?? {}))),
    listen: (name, fn) => {
        const l = {label, name, fn, win};
        native.listeners.push(l);
        return Promise.resolve(() => native.listeners.splice(native.listeners.indexOf(l), 1));
    },
    now: () => Date.now() + native.offset,
    zone: () => native.zone,
});

// json in, a fresh copy per window, made in that window's own realm
function deliver(name, json, onlyLabel = null) {
    for (const l of [...native.listeners]) {
        if (l.name !== name || (onlyLabel && l.label !== onlyLabel))
            continue;
        try {
            l.fn(l.win.JSON.parse(json));
        } catch (e) {
            console.error(`mock: ${l.label} failed on ${name}`, e);
        }
    }
    if (name === 'state')
        native.lastState = JSON.parse(json);
}

const emitTo = (label, name, data) => deliver(name, JSON.stringify(data ?? {}), label);
const emitAll = (name, data) => deliver(name, JSON.stringify(data ?? {}));

// ---- the tray menu (Windows: right click on the tray icon; macOS: right click on the menu bar item)

// the same items as src-tauri/src/tray.rs
const TRAY_ITEMS = [
    ['break', 'Stand up now'], ['hold30', 'Hold for 30 min'], ['hold60', 'Hold for 60 min'], ['release', 'Release the hold'],
    ['settings', 'Settings'], ['stats', 'All history'], ['quit', 'Quit Fasla'],
];

// css places the menu, in page coordinates
function trayMenu(css) {
    $('tray-menu')?.remove();
    const menu = document.createElement('div');
    menu.id = 'tray-menu';
    menu.style.cssText = `${css};position:fixed`;
    for (const [id, text] of TRAY_ITEMS) {
        const b = document.createElement('button');
        b.textContent = text;
        b.dataset.item = id;
        b.onclick = () => {
            menu.remove();
            onTrayItem(id);
        };
        menu.append(b);
    }
    document.body.append(menu);
    setTimeout(() => addEventListener('click', () => menu.remove(), {once: true}));
}

function onTrayItem(id) {
    const action = name => emitTo('brain', 'action', {name, arg: null});
    switch (id) {
    case 'break': action('startBreak'); break;
    case 'hold30': emitTo('brain', 'action', {name: 'hold', arg: 30}); break;
    case 'hold60': emitTo('brain', 'action', {name: 'hold', arg: 60}); break;
    case 'release': action('releaseHold'); break;
    case 'settings': case 'stats': commands.open_window('tray', {name: id}); break;
    case 'quit': emitTo('brain', 'quit', {}); note('quit asked; a real app exits here'); break;
    }
}

// ---- windows

function create(label, role, {m = 0, extra = '', full = false, through = false} = {}) {
    if (native.wins.has(label))
        return native.wins.get(label);
    const el = document.createElement('iframe');
    el.className = `win ${through ? 'through' : ''}`;
    el.dataset.label = label;
    el.src = `/index.html?w=${role}&label=${label}${extra}${plat.QUERY}`;
    el.style.zIndex = Z[role] ?? 1;
    el.setAttribute('allowtransparency', 'true');
    const w = {el, role, m, w: 10, h: 10, visible: false, full};
    native.wins.set(label, w);
    desk.append(el);
    if (full) {
        const mon = MONITORS[m];
        Object.assign(w, {w: mon.w, h: mon.h});
        setRect(w, mon.x, mon.y);
        show(w);
    } else {
        hide(w);
    }
    return w;
}

function destroy(label) {
    const w = native.wins.get(label);
    if (!w)
        return;
    native.listeners = native.listeners.filter(l => l.label !== label);
    (w.frame ?? w.el).remove();
    native.wins.delete(label);
}

function setRect(w, x, y) {
    Object.assign(w, {x, y});
    Object.assign(w.el.style, {left: `${x}px`, top: `${y}px`, width: `${w.w}px`, height: `${w.h}px`});
}

function show(w) {
    w.visible = true;
    w.el.style.visibility = 'visible';
}

function hide(w) {
    w.visible = false;
    w.el.style.visibility = 'hidden';
}

const clamp = (v, lo, hi) => Math.max(lo, Math.min(v, hi));

function monitorAt(x, y) {
    return MONITORS.findIndex(m => x >= m.x && x < m.x + m.w && y >= m.y && y < m.y + m.h);
}

// What the native side measures, for ui/js/placement.js: the screens, and where the pill is.
function geometry() {
    return {os: OS, alert: native.want.alert ?? null, card: native.want.card ?? null, ...plat.geometry()};
}

// Ask the brain where the window goes, as shell.rs does; it answers with put.
function place(label, w) {
    if (!w.full && !w.frame && w.sized)
        emitTo('brain', 'place', {label, size: [w.w, w.h], g: geometry()});
}

function after(label, w) {
    const then = native.after.get(label);
    native.after.delete(label);
    show(w);
    if (then === 'focus')
        w.el.focus();
}

// ---- commands, as in src-tauri/src/main.rs

const commands = {
    load: () => ({...native.docs, version: native.version}),

    write_doc: (_l, {name, data}) => {
        native.docs[name] = JSON.parse(JSON.stringify(data));
    },

    save_settings: (_l, {settings}) => {
        native.docs.settings = JSON.parse(JSON.stringify(settings));
        emitAll('settings', native.docs.settings);
    },

    surfaces: (_l, {want}) => {
        const was = native.want;
        native.want = want;
        // the panel where he lives; a 'toast' lets clicks through
        if (want.card) {
            const w = create('card', 'card');
            w.el.classList.toggle('through', want.card === 'toast');
            if (was.card && was.card !== want.card)
                place('card', w);
        } else {
            destroy('card');
        }
        MONITORS.forEach((m, i) => {
            if (want.alert) {
                const w = create(`alert-${i}`, 'alert', {m: i});
                if (was.alert && was.alert !== want.alert)
                    place(`alert-${i}`, w);
            } else {
                destroy(`alert-${i}`);
            }
            if (want.glow)
                create(`glow-${i}`, 'glow', {m: i, full: true, through: true});
            else
                destroy(`glow-${i}`);
            if (want.takeover)
                create(`take-${i}`, 'take', {m: i, full: true});
            else
                destroy(`take-${i}`);
        });
        if (want.takeover)
            native.wins.get(`take-${OS === 'mac' ? native.active : 0}`).el.focus(); // shell.rs main_display()
        native.gray = !!want.gray;
        desk.classList.toggle('gray', native.gray);
        status();
    },

    fit: (label, {w: width, h: height}) => {
        const w = native.wins.get(label);
        if (!w || w.full || w.frame)
            return;
        Object.assign(w, {w: width, h: height, sized: true});
        if (label !== 'popover')
            native.after.set(label, 'show');
        place(label, w);
    },

    // the brain's answer to place: a rectangle, or null for "leave it where it is"
    put: (_l, {label, rect}) => {
        const w = native.wins.get(label);
        if (!w)
            return;
        if (rect) {
            Object.assign(w, {w: rect.w, h: rect.h});
            setRect(w, rect.x, rect.y);
        }
        if (native.after.has(label))
            after(label, w);
        if (label === 'pill') {
            // whatever hangs off the pill moves with it
            for (const l of ['card', 'popover'])
                native.wins.has(l) && place(l, native.wins.get(l));
        }
    },

    // the brain has just started listening: ask again for everything
    place_all: () => {
        for (const [label, w] of native.wins)
            place(label, w);
    },

    toggle_popover: () => {
        const w = native.wins.get('popover');
        if (w.visible) {
            hide(w);
            return;
        }
        // the click that took focus away from the popover should not reopen it
        if (Date.now() - native.popoverHiddenAt < 250)
            return;
        native.after.set('popover', 'focus');
        place('popover', w);
    },

    hide_popover: () => {
        const w = native.wins.get('popover');
        if (w.visible) {
            hide(w);
            native.popoverHiddenAt = Date.now();
        }
    },

    open_window: (_l, {name}) => {
        if (native.wins.has(name)) {
            native.wins.get(name).el.focus();
            return;
        }
        const frame = document.createElement('div');
        frame.className = 'frame';
        frame.dataset.window = name;
        const r = placement.place(name, [760, 780], geometry(), panels);
        const [x, y] = r ? [r.x, r.y] : plat.windowAt(name);
        frame.style.cssText = `left:${x}px;top:${y}px;width:760px;height:780px`;
        frame.innerHTML = plat.windowBar(name === 'stats' ? 'Fasla · all history' : 'Fasla settings');
        const el = document.createElement('iframe');
        el.dataset.label = name;
        el.src = `/index.html?w=${name}&label=${name}${plat.QUERY}`;
        frame.append(el);
        frame.querySelector('.bar button').onclick = () => destroy(name);
        desk.append(frame);
        native.wins.set(name, {el, frame, role: name, visible: true});
    },

    drag_pill: () => plat.dragPill(),

    set_tray: (_l, args) => plat.setTray(args),

    sound: (_l, {name}) => note(`sound ${name}`),

    // src-tauri/src/updates.rs: the real one asks GitHub; here the "Update" controls decide
    update_check: () => native.update,

    // Downloads for two seconds, then fails (with "install fails" ticked) or restarts as the new version.
    update_install: () => new Promise((_resolve, reject) => {
        const total = 2097152;
        let done = 0;
        const step = setInterval(() => {
            done = Math.min(total, done + 262144);
            emitTo('brain', 'update-progress', {done, total});
            if (done < total)
                return;
            clearInterval(step);
            if (!native.update || $('update-fails').checked) {
                reject(new Error('mock: the download failed'));
                return;
            }
            // the app restarts into the new version: a fresh brain, the saved documents kept
            emitTo('brain', 'quit', {});
            native.version = native.update.version;
            native.update = null;
            setTimeout(() => {
                restart();
                note(`restarted as ${native.version}`);
            }, 300);
        }, 250);
    }),
};

// ---- the clock and the sensors

function sense() {
    return {
        reasons: [...document.querySelectorAll('[data-reason]:checked')].map(c => c.dataset.reason),
        idleMs: Number($('idle').value) * 1000,
        screens: MONITORS.length,
    };
}

function tick() {
    if (!native.locked)
        emitTo('brain', 'tick', sense());
}

// Move the clock forward in steps, so every level in between gets its turn (as the GNOME warp does).
native.warp = (seconds, step = 20) => {
    let left = seconds * 1000;
    while (left > 0) {
        const d = Math.min(step * 1000, left);
        native.offset += d;
        left -= d;
        tick();
    }
    clock();
};

// Put the clock at a time (ms), forward or back, in one jump: what a clock change or a sleep looks like.
native.at = ms => {
    native.offset = ms - Date.now();
    tick();
    clock();
};

native.lock = () => {
    native.locked = true;
    emitTo('brain', 'lock', {});
    $('lock').disabled = true;
    $('unlock').disabled = false;
};

native.unlock = () => {
    native.locked = false;
    emitTo('brain', 'unlock', {});
    $('lock').disabled = false;
    $('unlock').disabled = true;
};

function clock() {
    const t = new Date(Date.now() + native.offset);
    $('clock').textContent = `${t.toLocaleTimeString()} (+${Math.round(native.offset / 60000)} min)`;
    plat.clock?.(t);
}

function note(text) {
    native.log.push(text);
    status();
}

function status() {
    $('status').textContent = `surfaces ${JSON.stringify(native.want)} · grey ${native.gray} · ${native.log.slice(-3).join(' · ')}`;
}

// A fresh brain, as after the app starts again. The saved documents stay.
function restart() {
    destroy('brain');
    create('brain', 'brain');
    native.wins.get('brain').el.style.display = 'none';
}

// A believable week, like tests/seed-log.mjs does for GNOME.
native.seed = () => {
    const MIN = 60000;
    const key = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const days = {};
    const now = Date.now() + native.offset;
    [[5, 0], [4, 1], [6, 0], [3, 3], [5, 1], [6, 1]].forEach((p, i) => {
        const d = new Date(now);
        d.setDate(d.getDate() - (6 - i));
        d.setHours(9, 30, 0, 0);
        const events = [];
        let t = d.getTime();
        for (let k = 0; k < p[0] + p[1]; k++) {
            const skipped = k >= p[0];
            events.push({type: 'sit', start: t, end: t + (skipped ? 110 : 52) * MIN});
            t += (skipped ? 110 : 52) * MIN;
            events.push({type: 'move', t, result: skipped ? 'skipped' : 'taken', counted: true, snoozes: k % 3 === 1 ? 1 : 0});
            t += 5 * MIN;
        }
        days[key(d)] = {events, water: 3 + (i % 4)};
    });
    // the brain keeps its own copy of the log and saves it when it stops: start a fresh one on the seeded one
    emitTo('brain', 'quit', {});
    setTimeout(() => {
        native.docs.log = {days};
        restart();
    }, 50);
    note('seeded a week');
};

// ---- the switch between the two simulations, keeping the other options

function osSwitch() {
    for (const a of document.querySelectorAll('#os a')) {
        const q = new URLSearchParams(location.search);
        if (a.dataset.os === 'mac')
            q.set('os', 'mac');
        else
            q.delete('os');
        a.href = `?${q}`;
        a.classList.toggle('on', a.dataset.os === OS);
    }
}

// ---- start

function start() {
    document.body.dataset.os = OS;
    document.title = `Fasla · mock ${OS === 'mac' ? 'macOS' : 'Windows'} desktop`;
    osSwitch();
    plat.setup({native, desk, commands, create, place, setRect, show, hide, clamp, monitorAt, trayMenu, emitTo, note, params, $});
    plat.buildDesk();
    create('brain', 'brain');
    native.wins.get('brain').el.style.display = 'none';
    plat.startWindows();

    for (const b of document.querySelectorAll('[data-warp]'))
        b.onclick = () => native.warp(Number(b.dataset.warp));
    $('warp').onclick = () => native.warp(Number($('warp-min').value) * 60);
    $('to-due').onclick = () => native.warp(Math.max(1, Math.ceil((native.lastState?.v?.leftMs ?? 0) / 1000) + 1));
    $('lock').onclick = native.lock;
    $('unlock').onclick = native.unlock;
    $('seed').onclick = native.seed;
    $('reset').onclick = () => location.reload();
    // A release that does not exist: the brain is told to look now, and finds it. The card then comes at a
    // calm moment, once a day; "show card" is the menu's row.
    $('update-offer').onclick = () => {
        native.update = {version: '9.9.9', notes: '- I stand next to the card now, instead of hanging off it.\n- Eye breaks wait until your call ends.\n- Fixed: your streak no longer forgets Sundays.'};
        emitTo('brain', 'action', {name: 'updateCheck', arg: null});
        note('update 9.9.9 offered');
    };
    $('update-show').onclick = () => emitTo('brain', 'action', {name: 'updateShow', arg: null});

    // a click anywhere on the desktop takes focus away from the popover
    desk.addEventListener('pointerdown', e => {
        if (!e.target.closest('iframe') && !plat.opensPopover(e.target))
            commands.hide_popover();
    });
    setInterval(() => {
        tick();
        clock();
    }, 1000);
    clock();
    status();
}

start();
