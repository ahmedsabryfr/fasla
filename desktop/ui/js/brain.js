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
import {wiggleAngle, wiggleMs} from '../core/motion.js';
import {place} from './placement.js';
import {Updates} from '../core/updates.js';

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
let drawing = Promise.resolve();
let introTimer = 0;
let updates = null;     // core/updates.js: what is known about newer versions, kept in the `updates` document
let savedUpdates = '';
let checking = false;

// ---- the platform contract for core/app.js

// The core reads synchronously, so the two documents are loaded once and kept here.
const storage = {
    read: name => docs[name] ? JSON.parse(JSON.stringify(docs[name])) : null,
    write: (name, data) => {
        docs[name] = data;
        bridge.invoke('write_doc', {name, data});
    },
};

const sense = () => ({
    quietReasons: sensed.reasons.filter(r => settings[`pause-on-${r}`]),
    idleMs: sensed.idleMs,
});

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
    settings = {...settings, 'intro-shown': true};
    bridge.invoke('save_settings', {settings});
    render();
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
    await bridge.listen('place', ({label, size, g}) => bridge.invoke('put', {label, rect: place(label, size, g)}));
    bridge.invoke('place_all');

    const loaded = await bridge.invoke('load') ?? {};
    docs = {log: loaded.log ?? null, state: loaded.state ?? null};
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
    if (name === 'key') {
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

function publish(force = false) {
    const p = app ? picture : null;
    const v = app?.view() ?? null;
    const state = {
        now: bridge.now(), v, day: app?.day() ?? null, settings,
        bar: p?.bar ?? null, popover: p?.popover ?? null, card: p?.card ?? null, alert: p?.alert ?? null,
        takeover: p?.takeover ? {...p.takeover, holding: esc} : null,
        locked: !app,
    };
    bridge.emit('state', state);

    const want = {
        // the update card is laid out and placed as the nudge is: buttons, and Noodle beside it
        card: p?.card ? p.card.kind === 'toast' ? 'toast' : 'nudge' : null,
        alert: p?.alert?.kind ?? null,
        glow: !!p?.glow,
        // macOS cannot grey other apps: there the glow window brings its own dark wash instead
        gray: !!p?.grey,
        takeover: !!p?.takeover,
    };
    const wantKey = JSON.stringify(want);
    if (force || wantKey !== lastWant) {
        lastWant = wantKey;
        bridge.invoke('surfaces', {want});
    }
    if (p && mac)
        updateItem(p.bar);
    else if (p)
        updateTray(p.bar);
}

async function updateTray(bar) {
    const tooltip = bar.tooltip;
    const face = trayKey(bar.cast, settings.look);
    const key = `${face}|${tooltip}`;
    if (key === lastTray)
        return;
    const poseChanged = lastTray.slice(0, lastTray.lastIndexOf('|')) !== face;
    lastTray = key;
    const icon = poseChanged ? await trayIcon(bar.cast, settings.look) : null;
    bridge.invoke('set_tray', {tooltip, icon});
}


// macOS: no pill, the menu bar item is Noodle's home. It is the tray icon with a wider picture:
// the pose and the text drawn as one chip (menubar-item.js). Like the GNOME bar, it counts down
// the eye break, and the posture wiggle is a few quick frames.
function updateItem(bar) {
    const tooltip = bar.tooltip;
    if (bar.wiggle && bar.wiggle !== wiggled) {
        wiggled = bar.wiggle;
        draw(WIGGLE_FRAMES, i => ({cast: 'straighten', look: settings.look, text: bar.text, cls: bar.cls, angle: wiggleAngle(i / (WIGGLE_FRAMES - 1))}), tooltip);
        return;
    }
    if (bar.wiggling)
        return;
    const look = {cast: bar.cast, look: settings.look, text: bar.text, cls: bar.cls};
    const key = JSON.stringify([look, tooltip]);
    if (key === lastTray)
        return;
    lastTray = key;
    draw(1, () => look, tooltip);
}

// Draw in order, so a slow picture never lands after a newer one.
function draw(frames, lookAt, tooltip) {
    drawing = drawing.then(async () => {
        for (let i = 0; i < frames; i++) {
            const look = lookAt(i);
            const icon = await menubarItem(look);
            // title: the words in the picture, for VoiceOver (and for the checks)
            await bridge.invoke('set_tray', {tooltip, icon, title: look.text, ...frames > 1 ? {frame: 'wiggle'} : {}});
            if (frames > 1)
                await new Promise(r => setTimeout(r, wiggleMs() / frames));
        }
        if (frames > 1)
            lastTray = '';
    }).catch(e => console.error('Noodle: menu bar item', e));
}

main().catch(e => console.error('Noodle brain failed to start', e));
