// The brain: a hidden window that runs core/ as shipped and decides what is on screen.
// The native side sends a tick every second with what the sensors saw. The brain ticks the core,
// works out which surfaces should be up, broadcasts one `state` to every window, and asks the
// native side to open or close windows. The other windows only draw `state` and send `action`s.
import {App} from '../core/app.js';
import {Surfaces, TIMES} from '../core/surfaces.js';
import * as bridge from './bridge.js';
import {engineConfig, normalize} from './settings-schema.js';
import {trayIcon} from './tray-icon.js';
import {trayKey} from '../core/cast.js';
import {menubarItem} from './menubar-item.js';
import {NAME_AT, STEP, STILLS} from '../core/wave.js';
import {calmMotion} from './actor.js';
import {wiggleAngle, wiggleMs} from '../core/motion.js';
import * as Panels from '../core/panels.js';
import {MOVES} from '../core/motion.js';
import {homeMonitor, place} from './placement.js';
import {Updates} from '../core/updates.js';
import {Places} from '../core/places.js';

const WIGGLE_FRAMES = 14; // the menu bar item draws the posture wiggle as this many pictures
const mac = bridge.os === 'mac';
// What this desktop can do, for core/surfaces.js: where Noodle lives, and whether the screen greys.
// Both can update themselves: the native side downloads and installs (src-tauri/src/updates.rs).
const CAPS = mac ? {home: 'menubar', grey: 'never', update: 'install'} : {home: 'pill', grey: 'setting', update: 'install'};

let docs = {};
let settings = normalize({});
let app = null;
let model = null;
let sensed = {reasons: [], idleMs: 0, screens: 1};
let picture = null;
let esc = false;
let lastWant = '';
let lastTray = '';
let wiggled = 0;
let waved = 0;
let drawing = Promise.resolve();
let introTimer = 0;
let geo = null;          // the screens as the native side last measured them
let shown = {card: null, alert: null}; // what those windows are for, by core/panels.js kind
let tab = {name: 'settings', n: 0};    // the settings window's page, and how often one was asked for
let takeAt = 0;          // the monitor with the main break screen; the others follow along
let opened = false;      // the break screen has drawn its first frame
let updates = null;     // core/updates.js: what is known about newer versions, kept in the `updates` document
let savedUpdates = '';
let checking = false;

// ---- the platform contract for core/app.js

// The core reads synchronously, so the documents are loaded once and kept here.
const storage = {
    read: name => docs[name] ? JSON.parse(JSON.stringify(docs[name])) : null,
    write: (name, data) => {
        docs[name] = data;
        bridge.invoke('write_doc', {name, data});
    },
};

const sense = () => ({
    quietReasons: sensed.reasons.filter(r => settings[`pause-on-${r}`]),
    reasons: sensed.reasons,
    idleMs: sensed.idleMs,
    tz: zone(),
});

// The computer's time zone. A new formatter every time: people travel.
const zone = () => bridge.zone?.() || new Intl.DateTimeFormat().resolvedOptions().timeZone;

// The cities this computer's clock could mean, for the first run. Read once, when it is needed.
async function loadCities() {
    try {
        const places = new Places(await (await fetch(new URL('../core/data/cities.json', import.meta.url))).json());
        model.cities = places.suggest(zone(), 8);
    } catch (e) {
        console.error('Fasla: could not read the cities', e);
        model.cities = [];
    }
    if (app)
        render();
}

// ---- life cycle

function boot() {
    app = new App({
        storage, sense, clock: bridge.now,
        config: engineConfig(settings), waterGoal: settings['water-goal'],
    });
    // The model keeps its line of copy across a lock, like the GNOME extension keeps its cards.
    const round = model?._round ?? 0;
    model = new Surfaces(CAPS);
    model._round = round;
    model.settings = settings;
    model.updates = updates;
    model.save = changes => saveSettings(changes);
    model.loadCities = loadCities;
    app.setPrayers(settings);
    app.connect(onApp);
    // Back within minutes of a lock in the middle of a break: start() reopens it.
    app.start();
    // First run: he says hello once, pointing at himself.
    clearTimeout(introTimer);
    if (!settings['intro-shown'])
        introTimer = setTimeout(intro, TIMES.introDelaySec * 1000);
}

function intro() {
    if (!app || !model.intro(app))
        return;
    saveSettings({'intro-shown': true});
    render();
}

function saveSettings(changes) {
    settings = normalize({...settings, ...changes});
    bridge.invoke('save_settings', {settings});
}

// The screen locked. Same as the GNOME extension being disabled: save and step aside.
// Unlocking boots a fresh App, which counts a lock of 5 minutes or more as a break.
function shutdown() {
    app?.stop();
    app = null;
    picture = null;
    clearTimeout(introTimer);
    publish();
}

async function main() {
    // The native side measures, this decides where each window goes, the native side moves it.
    // Requests sent before this listened are asked for again with place_all.
    await bridge.listen('place', ({label, size, g}) => {
        const changed = JSON.stringify(g) !== JSON.stringify(geo);
        geo = g;
        bridge.invoke('put', {label, rect: place(label, size, {...g, ...shown}, Panels)});
        if (changed)
            publish(); // the pages work out from it where in their window the panel is
    });
    bridge.invoke('place_all');

    const loaded = await bridge.invoke('load') ?? {};
    docs = {log: loaded.log ?? null, state: loaded.state ?? null, prayer: loaded.prayer ?? null};
    settings = normalize(loaded.settings);
    updates = new Updates(loaded.version);
    updates.load(loaded.updates, bridge.now());
    savedUpdates = JSON.stringify(loaded.updates ?? null);

    bridge.listen('tick', s => {
        sensed = {reasons: s.reasons ?? [], idleMs: s.idleMs ?? 0, screens: s.screens ?? 1};
        app?.tick();
        if (app && updates.checkDue(bridge.now(), settings['update-check']))
            checkForUpdate();
    });
    bridge.listen('update-progress', p => {
        model?.updateProgress(p.done, p.total);
        if (app)
            render();
    });
    bridge.listen('lock', () => shutdown());
    bridge.listen('unlock', () => {
        if (!app)
            boot();
    });
    bridge.listen('settings', s => {
        settings = normalize(s);
        if (app) {
            model.settings = settings;
            app.setConfig(engineConfig(settings));
            app.setPrayers(settings);
            app.waterGoal = settings['water-goal'];
            app.refresh();
        }
    });
    bridge.listen('action', a => onAction(a.name, a.arg));
    bridge.listen('hello', () => publish(true));
    bridge.listen('quit', () => app?.stop());

    boot();
}

// ---- what the core says

function onApp(name, data) {
    if (name === 'update')
        render();
    else
        model.event(name, data, app);
}

// ---- what the windows ask for

function onAction(name, arg) {
    if (!app)
        return;
    if (name === 'menuOpened') {
        model.menuOpened();
    } else if (['openLook', 'openSettings', 'openPrayer'].includes(name)) {
        if (name === 'openPrayer')
            model.act(app, name);
        tab = {name: name === 'openLook' ? 'look' : 'settings', page: name === 'openPrayer' ? 'prayer' : 'main', n: tab.n + 1};
        bridge.invoke('open_window', {name: 'settings'});
    } else if (name === 'openStats') {
        bridge.invoke('open_window', {name: 'stats'});
    } else if (name === 'takeOpen') {
        opened = true;
    } else if (name === 'takeHere') {
        takeAt = Number(arg) || 0;
    } else if (name === 'key') {
        model.key(app); // typing during a break gets a comment now and then
    } else if (name === 'escDown' || name === 'escUp') {
        esc = name === 'escDown';
    } else if (name === 'updateCheck') {
        checkForUpdate(); // not on any button yet: the mock asks this way
    } else if (model.act(app, name, arg) && name === 'updateNow') {
        install();
    }
    render();
}

// ---- updates: the native side fetches and installs, core/updates.js decides, the model shows

// Once a day. Nothing is said when it fails: offline and GitHub being down are not his business.
async function checkForUpdate() {
    if (checking)
        return;
    checking = true;
    try {
        updates.checked(bridge.now(), await bridge.invoke('update_check'));
    } catch {
        updates.checkFailed(bridge.now());
    }
    checking = false;
    if (app)
        render();
}

// "Update now". The native side downloads, checks the signature, installs and restarts into the new
// version; it only comes back here when that failed, and then he carries on as he was.
async function install() {
    app.save();
    try {
        await bridge.invoke('update_install');
    } catch {
        if (app) {
            model.updateFailed(app);
            render();
        }
    }
}

function sound(name) {
    bridge.invoke('sound', {name});
}

// ---- out to the windows

// What every surface shows comes from core/surfaces.js; this only hands it round.
function render() {
    picture = model.picture(app, {screens: sensed.screens});
    for (const name of picture.sounds)
        sound(name);
    const doc = JSON.stringify(updates.doc());
    if (doc !== savedUpdates) {
        savedUpdates = doc;
        bridge.invoke('write_doc', {name: 'updates', data: updates.doc()});
    }
    publish();
}

// A window stays open a little after what it shows is gone, while the panel tucks away or the break screen shuts.
const last = {};
function linger(name, value, ms) {
    const at = Date.now(), l = last[name] ??= {value: null, until: 0};
    if (value) {
        l.value = value;
        l.until = 0;
    } else if (l.value && !l.until) {
        l.until = at + ms;
        setTimeout(() => publish(), ms + 20);
    } else if (l.value && at >= l.until) {
        l.value = null;
    }
    return l.value;
}

let from = null; // the panel the break screen opens out of: {kind, every}

function publish(force = false) {
    const p = app ? picture : null;
    const v = app?.view() ?? null;
    const panel = p?.panel ?? null, take = p?.take ?? null;
    if (take && !last.take?.value) {
        opened = false;
        takeAt = geo ? homeMonitor(geo) : 0;
        setTimeout(() => {
            opened = true; // should its page never answer
            publish();
        }, 2500);
    }
    if (panel)
        from = {kind: panel.kind, every: panel.every};
    else if (!take && !last.take?.value && !last.card?.value && !last.alert?.value)
        from = null;

    const everywhere = !!panel?.every;
    const tucks = MOVES.tuck[panel?.calm ? 'calm' : 'lively'].ms;
    const calm = Panels.sizeOf(shown.card).calm;
    // the break screen opens over the panel: it stays where it is until that has drawn itself
    const waits = take && !opened;
    const card = linger('card', panel && !everywhere ? panel.kind : p?.hang ? 'hang' : waits ? last.card?.value : null, take ? 60 : calm ? MOVES.tuck.calm.ms + 80 : tucks + 80);
    const alert = linger('alert', everywhere ? panel.kind : waits ? last.alert?.value : null, take ? 60 : Panels.sizeOf(shown.alert).place === 'middle' ? 60 : tucks + 80);
    const glow = linger('glow', everywhere || p?.dim || (waits && last.glow?.value), 900);
    const open = linger('take', !!take, MOVES.shut.ms + 120);
    const moved = card !== shown.card || alert !== shown.alert;
    shown = {card, alert};

    bridge.emit('state', {
        now: bridge.now(), v, day: app?.day() ?? null, settings, geo, tab,
        bar: p?.bar ?? null, menu: p?.menu ?? null, panel, hang: p?.hang ?? null, dim: !!p?.dim,
        take: take ? {...take, at: takeAt, from, holding: esc} : null,
        locked: !app,
    });

    const want = {
        // 'toast' is the native side's word for "clicks go through": him hanging there, and the panels nobody answers
        card: card && (['hang', 'eye', 'done', 'away', 'praysoon', 'prayback'].includes(card) ? 'toast' : card),
        alert,
        glow: !!glow,
        // macOS cannot grey other apps
        gray: !!p?.grey,
        takeover: !!open,
    };
    const wantKey = JSON.stringify(want);
    if (force || wantKey !== lastWant || moved) {
        lastWant = wantKey;
        bridge.invoke('surfaces', {want});
    }
    if (p && mac)
        updateItem(p.bar);
    else if (p)
        updateTray(p.bar);
}

function updateTray(bar) {
    const tooltip = bar.tooltip;
    const face = trayKey(bar.cast, settings.look);
    const key = `${face}|${tooltip}`;
    if (key === lastTray)
        return;
    const poseChanged = lastTray.slice(0, lastTray.lastIndexOf('|')) !== face;
    lastTray = key;
    const {look} = settings;
    // in order, so a slow picture never puts old words back over newer ones
    drawing = drawing.then(async () => bridge.invoke('set_tray', {tooltip, icon: poseChanged ? await trayIcon(bar.cast, look) : null}))
        .catch(e => console.error('Fasla: tray icon', e));
}


// macOS: no pill, the menu bar item is Noodle's home. It is the tray icon with a wider picture:
// the pose and the text drawn as one chip (menubar-item.js). Like the GNOME bar, it counts down
// the eye break, and the posture wiggle is a few quick frames.
function updateItem(bar) {
    const tooltip = bar.tooltip;
    if (bar.wiggle && bar.wiggle !== wiggled) {
        wiggled = bar.wiggle;
        draw(WIGGLE_FRAMES, i => ({cast: 'straighten', look: settings.look, bar, angle: wiggleAngle(i / (WIGGLE_FRAMES - 1))}), tooltip);
        return;
    }
    if (bar.wiggling)
        return;
    // the small wave while the screen is shared: ten pictures, and the prayer's name comes in with the last ones
    if (bar.wave && bar.wave !== waved) {
        waved = bar.wave;
        if (!calmMotion()) {
            draw(STILLS.length, i => ({cast: bar.cast, look: settings.look, bar, wave: STILLS[i], quiet: i * STEP < NAME_AT}), tooltip, STEP * 1000, 'wave');
            return;
        }
    }
    const look = {cast: bar.cast, look: settings.look, bar: {tone: bar.tone, text: bar.text, line: bar.line === null ? null : Math.round(bar.line * 26) / 26, dot: bar.dot}};
    const key = JSON.stringify([look, tooltip]);
    if (key === lastTray)
        return;
    lastTray = key;
    draw(1, () => look, tooltip);
}

// Draw in order, so a slow picture never lands after a newer one.
function draw(frames, lookAt, tooltip, ms = wiggleMs() / frames, name = 'wiggle') {
    drawing = drawing.then(async () => {
        for (let i = 0; i < frames; i++) {
            const look = lookAt(i);
            const icon = await menubarItem(look);
            // title: the words in the picture, for VoiceOver (and for the checks)
            await bridge.invoke('set_tray', {tooltip, icon, title: look.bar.text, ...frames > 1 ? {frame: name} : {}});
            if (frames > 1)
                await new Promise(r => setTimeout(r, ms));
        }
        if (frames > 1)
            lastTray = '';
    }).catch(e => console.error('Fasla: menu bar item', e));
}

main().catch(e => console.error('Fasla brain failed to start', e));
