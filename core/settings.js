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
//   row        false: stored, never shown as a row. 'intro' is the "Meet Noodle again" button, 'choice' the three
//              levels of STRICTNESS
//   values     for 's': what it may be
//   icon, tile for the "What he watches" switches: a drawing's name, and the words under it from all the settings
//   title, sub the row's words. Either a string, or {gnome, windows, mac} with 'other' as the fallback
//   dependsOn  a switch this row only makes sense with
//   summary    the gschema summary

export const PLATFORMS = ['gnome', 'windows', 'mac'];
const DESKTOP = ['windows', 'mac'];

// page: 'main' is what a settings window opens on; the others are one level down.
export const GROUPS = [
    {id: 'watch', page: 'main', title: 'What he watches', description: null},
    {id: 'ignore', page: 'main', title: 'When you ignore him', description: null},
    {id: 'quiet', page: 'quiet', title: 'Stay quiet while', description: 'The break is held, not cancelled. You get it a minute after the reason ends.'},
    {id: 'rhythm', page: 'numbers', title: 'Times', description: null},
    {id: 'ladder', page: 'numbers', title: 'When you ignore a break', description: 'Minutes are counted from the first card.'},
    {id: 'other', page: 'numbers', title: 'Little things', description: null},
    {id: 'updates', page: 'numbers', title: 'Updates', description: 'One small file from GitHub tells Fasla if there is a newer version. Nothing about you is sent.'},
];
export const PAGES = {quiet: 'Quiet times', numbers: 'Times and numbers'};

const MIN = 'Minutes';
const IGNORED = 'Minutes ignored';

export const SETTINGS = [
    // What he watches: three switches. (Prayer times will be a fourth here, with its own group of numbers.)
    {key: 'move-enabled', type: 'b', def: true, engine: 'moveEnabled', group: 'watch', icon: 'stand',
        title: 'Breaks', sub: 'Stand up now and then', tile: v => `every ${v['move-every-min']} min`, summary: 'Move breaks'},
    {key: 'eye-enabled', type: 'b', def: true, engine: 'eyeEnabled', group: 'watch', icon: 'eye',
        title: 'Eyes', sub: 'Look away from the screen, 20 seconds', tile: v => `every ${v['eye-every-min']} min`, summary: 'Eye breaks'},
    {key: 'water-enabled', type: 'b', def: false, engine: 'waterEnabled', group: 'watch', icon: 'water',
        title: 'Water', sub: {gnome: 'A nudge in the bar, nothing more', windows: 'A nudge in the pill, nothing more', mac: 'A nudge in the menu bar, nothing more'},
        tile: v => `a nudge, ${v['water-goal']} a day`, summary: 'Ask for a glass of water in the bar'},

    // One choice instead of six numbers. '' is "never chosen": strictnessOf() reads the old takeover switch then.
    {key: 'strictness', type: 's', def: '', values: ['', 'gentle', 'balanced', 'strict'], group: 'ignore', row: 'choice',
        title: 'How far he goes', summary: 'When a break is ignored: gentle, balanced or strict'},

    {key: 'move-every-min', type: 'i', def: 50, min: 5, max: 180, engine: 'moveEveryMin', group: 'rhythm',
        title: 'Work before a break', sub: MIN, summary: 'Minutes of work before a move break'},
    {key: 'move-min', type: 'i', def: 5, min: 1, max: 30, engine: 'moveMin', group: 'rhythm',
        title: 'Length of a break', sub: MIN, summary: 'Length of a move break in minutes'},
    {key: 'eye-every-min', type: 'i', def: 20, min: 5, max: 90, engine: 'eyeEveryMin', group: 'rhythm', dependsOn: 'eye-enabled',
        title: 'Time between eye breaks', sub: MIN, summary: 'Minutes between eye breaks'},
    {key: 'eye-sec', type: 'i', def: 20, min: 5, max: 120, engine: 'eyeSec', group: 'rhythm', dependsOn: 'eye-enabled',
        title: 'Length of an eye break', sub: 'Seconds', summary: 'Length of an eye break in seconds'},
    {key: 'water-goal', type: 'i', def: 8, min: 1, max: 20, group: 'rhythm', dependsOn: 'water-enabled',
        title: 'Glasses of water a day', sub: 'Spread over eight hours', summary: 'Glasses of water per day'},

    {key: 'heads-up-min', type: 'i', def: 2, min: 0, max: 15, engine: 'headsUpMin', group: 'ladder',
        title: 'He looks out before a break', sub: MIN, summary: 'Minutes of warning in the bar before a break'},
    {key: 'nag-after-min', type: 'i', def: 3, min: 1, max: 60, engine: 'nagAfterMin', group: 'ladder',
        title: {other: 'Bigger card on every screen', mac: 'Bigger card on every display'}, sub: IGNORED,
        summary: 'Minutes ignored before the bigger card'},
    {key: 'pressure-after-min', type: 'i', def: 8, min: 2, max: 90, engine: 'pressureAfterMin', group: 'ladder',
        title: 'Last call, and the room dims', sub: IGNORED, summary: 'Minutes ignored before the last call'},
    {key: 'takeover-after-min', type: 'i', def: 15, min: 3, max: 120, engine: 'takeoverAfterMin', group: 'ladder',
        title: 'The break screen', sub: IGNORED, summary: 'Minutes ignored before the break screen opens by itself'},
    {key: 'max-snoozes', type: 'i', def: 2, min: 0, max: 5, engine: 'maxSnoozes', group: 'ladder',
        title: 'Snoozes per break', sub: 'None in Strict', summary: 'Snoozes allowed per break'},
    {key: 'snooze-min', type: 'i', def: 5, min: 1, max: 30, engine: 'snoozeMin', group: 'ladder',
        title: 'Length of a snooze', sub: MIN, summary: 'Length of a snooze in minutes'},
    {key: 'grayscale', type: 'b', def: false, group: 'ladder', on: ['gnome', 'windows'],
        title: 'Drain the colour at the last call',
        sub: {gnome: 'Your windows go grey until you stand up', windows: 'Greys everything, Noodle too, and can clash with your own colour filters'},
        summary: 'Take the colour out of the windows at the last call'},
    // Replaced by strictness, which still reads it for people who switched the takeover off before there was a choice.
    {key: 'takeover-enabled', type: 'b', def: true, group: 'ladder', row: false,
        summary: 'No longer used on its own, see strictness'},

    {key: 'pause-on-mic', type: 'b', def: true, group: 'quiet',
        title: {gnome: 'The microphone is live', other: 'The microphone is in use'}, summary: 'Hold breaks while the microphone is live'},
    {key: 'pause-on-camera', type: 'b', def: true, group: 'quiet',
        title: 'The camera is on', summary: 'Hold breaks while the camera is on'},
    {key: 'pause-on-share', type: 'b', def: true, group: 'quiet',
        title: {gnome: 'The screen is shared or recorded', other: 'The screen is shared (best effort)'},
        sub: {gnome: null, windows: 'Windows has no way to ask, so Fasla looks for the sharing bars of common apps',
            mac: 'macOS has no way to ask, so Fasla looks for the sharing windows of common apps'},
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

    {key: 'bar-number', type: 'b', def: false, group: 'other',
        title: 'Always show the minutes', sub: 'Off: only in the last ten', summary: 'Show the minutes left all the time, not only in the last ten'},
    {key: 'posture-enabled', type: 'b', def: true, engine: 'postureEnabled', group: 'other',
        title: 'Posture wiggle', sub: 'He straightens up halfway between eye breaks', summary: 'Posture wiggle in the bar'},
    {key: 'sounds', type: 'b', def: true, group: 'other',
        title: 'Sound when a break is over', sub: 'You are standing away from the screen then',
        summary: 'Play a sound at the end of a break'},
    {key: 'sound-grow', type: 'b', def: false, group: 'other',
        title: 'Knock when his card grows', summary: 'Play a sound when an ignored card gets bigger'},
    // Not drawn any more: the panel folding away and the chip are the answer now. Kept because people have saved it.
    {key: 'feedback-toasts', type: 'b', def: true, group: 'other', row: false, summary: 'No longer used'},
    {key: 'autostart', type: 'b', def: true, group: 'other', on: DESKTOP,
        title: {windows: 'Start Fasla when you sign in', mac: 'Open Fasla when you log in'}},
    {key: 'intro-shown', type: 'b', def: false, group: 'other', row: 'intro',
        title: 'Meet Noodle again',
        sub: {gnome: 'He introduces himself the next time the extension starts', other: 'He introduces himself the next time Fasla starts'},
        button: 'Ask him', summary: 'Noodle has introduced himself'},
    // Noodle's look as JSON {face, top, skin, outfit, hat}: one key, so a bigger wardrobe adds no keys. The
    // "Make him yours" screen writes it; core/cast.js normalizeLook() drops anything unknown.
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

// ---- how far he goes when you ignore him

// say(v): one sentence, from the settings as an object. cast: how Noodle acts it (core/cast.js).
export const STRICTNESS = [
    {id: 'gentle', label: 'Gentle', cast: 'gentle', say: () => 'A card, twice. Never your screen.'},
    {id: 'balanced', label: 'Balanced', cast: 'balanced', say: v => `Up to a full-screen break after ${v['takeover-after-min']} min.`},
    {id: 'strict', label: 'Strict', cast: 'strict', say: () => 'Full screen, no snooze, no early exit.'},
];

// The level in force. Until one is chosen it follows the old switch: people who had turned the takeover off get
// Gentle, everyone else Balanced.
export function strictnessOf(get) {
    const s = get('strictness');
    return STRICTNESS.some(x => x.id === s) ? s : get('takeover-enabled') === false ? 'gentle' : 'balanced';
}

const WATER_HOURS = 8;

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
            icon: s.icon ?? null, tile: s.tile ?? null,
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
            out[s.key] = typeof v === 'string' && (!s.values || s.values.includes(v)) ? v : s.def;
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
    c.strictness = strictnessOf(get);
    // the day's glasses, spread over eight hours at the desk
    c.waterEveryMin = Math.round(WATER_HOURS * 60 / get('water-goal'));
    return c;
}

// The engine defaults that come from settings, as engine.js DEFAULTS uses them.
export function engineDefaults() {
    return engineConfig(key => BY_KEY[key].def);
}
