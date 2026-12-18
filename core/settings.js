// Every setting, once: its key, type, default, range, the engine name it feeds, where it shows up,
// and its words. extension/schemas/*.gschema.xml is generated from this (tools/make_gschema.js),
// and both settings windows (extension/prefs.js, desktop/ui/js/settings.js) draw their rows from it.
//
// GSettings keys that exist must keep their name, type, default and range: users have saved values.
//
// Fields:
//   key, type ('i' integer, 'b' switch, 's' text), def, min, max
//   engine     the name in engine.js DEFAULTS this setting feeds, if any
//   group      which section of the settings window, see GROUPS
//   on         platforms that have it ('gnome', 'windows', 'mac'); missing means all of them
//   row        false: stored, never shown as a row. 'intro' is the "Meet Noodle again" button
//   title, sub the row's words. Either a string, or {gnome, windows, mac} with 'other' as the fallback
//   dependsOn  a switch this row only makes sense with
//   summary    the gschema summary

export const PLATFORMS = ['gnome', 'windows', 'mac'];
const DESKTOP = ['windows', 'mac'];

export const GROUPS = [
    {id: 'rhythm', title: 'Rhythm', description: 'One cycle is the work time plus the move break.'},
    {id: 'ladder', title: 'When you ignore a break', description: 'Minutes are counted from the first nudge. Starting the break at any point ends the ladder.'},
    {id: 'quiet', title: 'Stay quiet while', description: 'The break is held, not cancelled. You get it a minute after the reason ends.'},
    {id: 'other', title: 'Other', description: null},
    {id: 'updates', title: 'Updates', description: 'One small file from GitHub tells Noodle if there is a newer version. Nothing about you is sent.'},
];

const MIN = 'Minutes';
const IGNORED = 'Minutes ignored';

export const SETTINGS = [
    {key: 'move-every-min', type: 'i', def: 50, min: 5, max: 180, engine: 'moveEveryMin', group: 'rhythm',
        title: 'Work before a move break', sub: MIN, summary: 'Minutes of work before a move break'},
    {key: 'move-min', type: 'i', def: 5, min: 1, max: 30, engine: 'moveMin', group: 'rhythm',
        title: 'Length of the move break', sub: MIN, summary: 'Length of a move break in minutes'},
    {key: 'eye-enabled', type: 'b', def: true, engine: 'eyeEnabled', group: 'rhythm',
        title: 'Eye breaks', sub: 'A small card that never blocks anything', summary: 'Eye breaks'},
    {key: 'eye-every-min', type: 'i', def: 20, min: 5, max: 90, engine: 'eyeEveryMin', group: 'rhythm', dependsOn: 'eye-enabled',
        title: 'Time between eye breaks', sub: MIN, summary: 'Minutes between eye breaks'},
    {key: 'eye-sec', type: 'i', def: 20, min: 5, max: 120, engine: 'eyeSec', group: 'rhythm', dependsOn: 'eye-enabled',
        title: 'Length of an eye break', sub: 'Seconds', summary: 'Length of an eye break in seconds'},
    {key: 'posture-enabled', type: 'b', def: true, engine: 'postureEnabled', group: 'rhythm',
        title: 'Posture wiggle',
        sub: {gnome: 'Noodle shimmies in the bar halfway between eye breaks', windows: 'Noodle shimmies in his pill halfway between eye breaks',
            mac: 'Noodle shimmies in the menu bar halfway between eye breaks'},
        summary: 'Posture wiggle in the bar'},

    {key: 'heads-up-min', type: 'i', def: 2, min: 0, max: 15, engine: 'headsUpMin', group: 'ladder',
        title: {gnome: 'Warning in the bar', windows: 'Warning in the pill', mac: 'Warning in the menu bar'},
        sub: 'Minutes before the break is due', summary: 'Minutes of warning in the bar before a break'},
    {key: 'nag-after-min', type: 'i', def: 3, min: 1, max: 60, engine: 'nagAfterMin', group: 'ladder',
        title: {other: 'Bigger card on every screen', mac: 'Bigger card on every display'}, sub: IGNORED,
        summary: 'Minutes ignored before the nag'},
    {key: 'pressure-after-min', type: 'i', def: 8, min: 2, max: 90, engine: 'pressureAfterMin', group: 'ladder',
        title: {gnome: 'Screen loses its colour', windows: 'Red glow around every screen', mac: 'Red glow and a dark wash on every display'},
        sub: IGNORED, summary: 'Minutes ignored before the desktop loses colour'},
    {key: 'grayscale', type: 'b', def: false, group: 'ladder', on: ['windows'],
        title: 'Also turn the whole screen grey', sub: 'At the pressure level. Greys everything, Noodle too, and can clash with your own colour filters'},
    {key: 'takeover-enabled', type: 'b', def: true, engine: 'takeoverEnabled', group: 'ladder',
        title: 'Take over the screens',
        sub: {other: 'The break starts by itself and covers every monitor', mac: 'The break starts by itself and covers every display, menu bar and Dock too'},
        summary: 'Take over the screens when ignored for too long'},
    {key: 'takeover-after-min', type: 'i', def: 15, min: 3, max: 120, engine: 'takeoverAfterMin', group: 'ladder', dependsOn: 'takeover-enabled',
        title: 'Takeover', sub: IGNORED, summary: 'Minutes ignored before the takeover'},
    {key: 'max-snoozes', type: 'i', def: 2, min: 0, max: 5, engine: 'maxSnoozes', group: 'ladder',
        title: 'Snoozes per break', summary: 'Snoozes allowed per break'},
    {key: 'snooze-min', type: 'i', def: 5, min: 1, max: 30, engine: 'snoozeMin', group: 'ladder',
        title: 'Length of a snooze', sub: MIN, summary: 'Length of a snooze in minutes'},

    {key: 'pause-on-mic', type: 'b', def: true, group: 'quiet',
        title: {gnome: 'The microphone is live', other: 'The microphone is in use'}, summary: 'Hold breaks while the microphone is live'},
    {key: 'pause-on-camera', type: 'b', def: true, group: 'quiet',
        title: 'The camera is on', summary: 'Hold breaks while the camera is on'},
    {key: 'pause-on-share', type: 'b', def: true, group: 'quiet',
        title: {gnome: 'The screen is shared or recorded', other: 'The screen is shared (best effort)'},
        sub: {gnome: null, windows: 'Windows has no way to ask, so Noodle looks for the sharing bars of common apps',
            mac: 'macOS has no way to ask, so Noodle looks for the sharing windows of common apps'},
        summary: 'Hold breaks while the screen is shared or recorded'},
    {key: 'pause-on-video', type: 'b', def: true, group: 'quiet',
        title: {gnome: 'A fullscreen video is playing', other: 'A fullscreen video, game or presentation'},
        sub: {gnome: 'A fullscreen editor does not count', windows: 'Anything Windows itself treats as "do not interrupt"',
            mac: 'An app full screen that keeps the display awake'},
        summary: 'Hold breaks during fullscreen video'},
    {key: 'pause-on-dnd', type: 'b', def: true, group: 'quiet',
        title: {gnome: 'Do Not Disturb is on', windows: 'Do Not Disturb or a focus session is on', mac: 'A Focus is on'},
        sub: {other: null, mac: 'Do Not Disturb, Work, Sleep or one of your own'},
        summary: 'Hold breaks under Do Not Disturb'},

    {key: 'water-goal', type: 'i', def: 8, min: 1, max: 20, group: 'other',
        title: 'Glasses of water per day', summary: 'Glasses of water per day'},
    {key: 'sounds', type: 'b', def: true, group: 'other',
        title: 'Sounds', sub: 'With the nag, the takeover, and when a break ends',
        summary: 'Play a sound with the nag, the takeover and the end of a break'},
    {key: 'feedback-toasts', type: 'b', def: true, group: 'other',
        title: 'Little confirmations', sub: 'A short line from Noodle after you snooze, hold or pause',
        summary: 'Short confirmations after snooze, hold and pause'},
    {key: 'autostart', type: 'b', def: true, group: 'other', on: DESKTOP,
        title: {windows: 'Start Noodle when you sign in', mac: 'Open Noodle when you log in'}},
    {key: 'intro-shown', type: 'b', def: false, group: 'other', row: 'intro',
        title: 'Meet Noodle again',
        sub: {gnome: 'He introduces himself the next time the extension starts', other: 'He introduces himself the next time Noodle starts'},
        button: 'Ask him', summary: 'Noodle has introduced himself'},
    // Noodle's look as JSON {face, top, skin, outfit, hat}: one key, so a bigger wardrobe adds no keys.
    // Read it through core/cast.js normalizeLook(), which drops anything unknown. No row yet ("Make him yours" comes later).
    {key: 'look', type: 's', def: '{"face":"dots","top":"bare","outfit":"desk"}', group: 'other', row: false,
        summary: "Noodle's look as JSON: face, head top, skin, outfit and hat"},
    {key: 'prefs-page', type: 's', def: 'settings', group: 'other', on: ['gnome'], row: false,
        summary: 'Page the preferences window opens on; the window clears it once shown'},
    {key: 'debug', type: 'b', def: false, group: 'other', on: ['gnome'], row: false,
        summary: 'Allow the test hooks on D-Bus'},

    // What is remembered between checks (the skipped version, the last check) is not a setting: it is the
    // `updates` document, see core/updates.js.
    {key: 'update-check', type: 'b', def: true, group: 'updates',
        title: 'Check for updates',
        sub: {gnome: 'Once a day. He only tells you: nothing is downloaded or installed', other: 'Once a day. He asks before he installs anything'},
        summary: 'Look for a newer version once a day'},
];

export const BY_KEY = Object.fromEntries(SETTINGS.map(s => [s.key, s]));

// The words for one platform: a plain string, or the platform's own, or 'other'.
export function say(words, platform) {
    if (words === null || typeof words !== 'object')
        return words ?? null;
    return platform in words ? words[platform] : words.other ?? null;
}

export const has = (s, platform) => !s.on || s.on.includes(platform);

export function settingsFor(platform) {
    return SETTINGS.filter(s => has(s, platform));
}

// What a settings window draws, in order: groups, each with its rows and their words.
export function rowsFor(platform) {
    return GROUPS.map(g => ({
        ...g,
        rows: settingsFor(platform).filter(s => s.group === g.id && s.row !== false).map(s => ({
            key: s.key, type: s.type, min: s.min, max: s.max, kind: s.row ?? (s.type === 'b' ? 'switch' : 'spin'),
            title: say(s.title, platform), sub: say(s.sub, platform), button: s.button ?? null, dependsOn: s.dependsOn ?? null,
        })),
    }));
}

export function defaults(platform) {
    return Object.fromEntries(settingsFor(platform).map(s => [s.key, s.def]));
}

// Anything in, a full and valid settings object out. Unknown keys and other platforms' keys are dropped.
export function normalize(raw, platform) {
    const out = {};
    for (const s of settingsFor(platform)) {
        const v = raw?.[s.key];
        if (s.type === 'b')
            out[s.key] = typeof v === 'boolean' ? v : s.def;
        else if (s.type === 'i')
            out[s.key] = Number.isFinite(v) ? Math.min(s.max, Math.max(s.min, Math.round(v))) : s.def;
        else
            out[s.key] = typeof v === 'string' ? v : s.def;
    }
    return out;
}

// The engine's config from the settings. get(key) reads one setting's value.
export function engineConfig(get) {
    const c = {};
    for (const s of SETTINGS) {
        if (s.engine)
            c[s.engine] = get(s.key);
    }
    return c;
}

// The engine defaults that come from settings, as engine.js DEFAULTS uses them.
export function engineDefaults() {
    return engineConfig(key => BY_KEY[key].def);
}
