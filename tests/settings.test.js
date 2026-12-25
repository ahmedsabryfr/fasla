// The one settings definition: the gschema is generated from it, the engine defaults come from it,
// and each platform gets the rows and words it should.
import GLib from 'gi://GLib';
import {DEFAULTS} from '../core/engine.js';
import {BY_KEY, PAGES, SETTINGS, STRICTNESS, defaults, engineConfig, normalize, rowsFor, settingsFor, strictnessOf} from '../core/settings.js';
import {SCHEMA_FILE, gschemaXml} from '../tools/gschema.js';
import {done, eq, ok, test} from './harness.js';

const root = GLib.path_get_dirname(GLib.path_get_dirname(GLib.filename_from_uri(import.meta.url)[0]));
const read = path => new TextDecoder().decode(GLib.file_get_contents(GLib.build_filenamev([root, path]))[1]);

print('settings');

test('the committed gschema is what tools/make_gschema.js writes (run it after editing core/settings.js)', () => {
    ok(read(SCHEMA_FILE) === gschemaXml(), 'the gschema is stale');
});

// What the GNOME schema held before the definition existed. Users have saved values against these.
const SHIPPED = {
    'move-every-min': ['i', 50, 5, 180], 'move-min': ['i', 5, 1, 30], 'eye-enabled': ['b', true], 'eye-every-min': ['i', 20, 5, 90],
    'eye-sec': ['i', 20, 5, 120], 'posture-enabled': ['b', true], 'heads-up-min': ['i', 2, 0, 15], 'nag-after-min': ['i', 3, 1, 60],
    'pressure-after-min': ['i', 8, 2, 90], 'takeover-enabled': ['b', true], 'takeover-after-min': ['i', 15, 3, 120],
    'snooze-min': ['i', 5, 1, 30], 'max-snoozes': ['i', 2, 0, 5], 'pause-on-mic': ['b', true], 'pause-on-camera': ['b', true],
    'pause-on-share': ['b', true], 'pause-on-video': ['b', true], 'pause-on-dnd': ['b', true], 'water-goal': ['i', 8, 1, 20],
    'sounds': ['b', true], 'feedback-toasts': ['b', true], 'intro-shown': ['b', false], 'prefs-page': ['s', 'settings'], 'debug': ['b', false],
    // added with the new Noodle (step 1 of the integration plan)
    'look': ['s', '{"face":"dots","top":"bare","outfit":"desk"}'],
    // added with the update check
    'update-check': ['b', true],
    // added with the redesign: three switches, one choice, and the small ones
    'move-enabled': ['b', true], 'water-enabled': ['b', false], 'strictness': ['s', ''], 'bar-number': ['b', false],
    'sound-grow': ['b', false], 'grayscale': ['b', false],
    // added with the prayer times
    'prayer-enabled': ['b', true], 'prayer-place': ['s', ''], 'prayer-method': ['s', 'auto'], 'prayer-asr': ['s', 'standard'],
    'prayer-high-lat': ['s', 'auto'], 'prayer-strictness': ['s', 'ladder'], 'prayer-heads-up-min': ['i', 10, 0, 30],
    'prayer-jumuah': ['b', true], 'prayer-jumuah-heads-up-min': ['i', 30, 0, 90], 'prayer-bar': ['s', 'soon'], 'prayer-names': ['s', 'both'],
    ...Object.fromEntries(['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'].flatMap(k => [[`prayer-on-${k}`, ['b', true]], [`prayer-adjust-${k}`, ['i', 0, -30, 30]]])),
};

test('every GNOME key keeps its name, type, default and range', () => {
    const gnome = settingsFor('gnome').map(s => s.key).sort();
    eq(gnome, Object.keys(SHIPPED).sort(), 'GNOME keys');
    for (const [key, [type, def, min, max]] of Object.entries(SHIPPED)) {
        const s = BY_KEY[key];
        eq([s.type, s.def, s.min, s.max], [type, def, min, max], key);
    }
});

test('the engine defaults are the ones it always had', () => {
    const sorted = o => Object.fromEntries(Object.entries(o).sort(([a], [b]) => a < b ? -1 : 1));
    eq(sorted(DEFAULTS), sorted({
        eyeEnabled: true, eyeEveryMin: 20, eyeSec: 20, postureEnabled: true, moveEveryMin: 50, moveMin: 5, headsUpMin: 2,
        nagAfterMin: 3, pressureAfterMin: 8, takeoverEnabled: true, takeoverAfterMin: 15, maxSnoozes: 2, snoozeMin: 5,
        typingGapSec: 3, typingWaitSec: 30, awayBreakMin: 5, graceSec: 60, holdCeilingMin: 90,
        moveEnabled: true, strictness: 'balanced', waterEnabled: false, waterEveryMin: 60, waterAskMin: 5,
    }));
});

test('the settings-to-engine map covers the engine settings', () => {
    const c = engineConfig(key => BY_KEY[key].def);
    eq(Object.keys(c).length, 16);
    eq(c.moveEveryMin, 50);
    eq(engineConfig(key => key === 'snooze-min' ? 7 : BY_KEY[key].def).snoozeMin, 7);
});

test('each platform has its own keys', () => {
    const keys = p => settingsFor(p).map(s => s.key);
    ok(keys('windows').includes('feedback-toasts') && keys('mac').includes('feedback-toasts'), 'desktop lacks feedback-toasts');
    ok(keys('windows').includes('grayscale') && !keys('mac').includes('grayscale') && keys('gnome').includes('grayscale'), 'grayscale');
    ok(!keys('windows').includes('debug') && !keys('mac').includes('prefs-page'), 'GNOME-only keys on the desktop');
    eq(defaults('mac')['feedback-toasts'], true);
});

test('normalize clamps, fills in and drops', () => {
    const s = normalize({'move-every-min': 999, 'eye-enabled': 'yes', 'nope': 1, 'grayscale': true}, 'mac');
    eq([s['move-every-min'], s['eye-enabled'], 'nope' in s, 'grayscale' in s], [180, true, false, false]);
    eq(normalize(null, 'windows').grayscale, false);
});

test('rows follow the platform and its words', () => {
    const row = (p, key) => rowsFor(p).flatMap(g => g.rows).find(r => r.key === key);
    eq(row('mac', 'nag-after-min').title, 'Bigger card on every display');
    eq(row('gnome', 'pause-on-share').sub, null);
    eq(row('gnome', 'intro-shown').kind, 'intro');
    ok(!row('gnome', 'debug') && !row('mac', 'grayscale') && !row('gnome', 'takeover-enabled'), 'hidden rows drawn');
    eq(row('gnome', 'eye-sec').dependsOn, 'eye-enabled');
    // four switches and one choice up front, the numbers one level down
    for (const p of ['gnome', 'windows', 'mac']) {
        eq(rowsFor(p).filter(g => g.page === 'main').flatMap(g => g.rows).map(r => [r.key, r.kind]),
            [['move-enabled', 'switch'], ['eye-enabled', 'switch'], ['water-enabled', 'switch'], ['prayer-enabled', 'switch'], ['strictness', 'choice']], p);
        ok(rowsFor(p).every(g => g.page === 'main' || g.page in PAGES), `${p}: a group on no page`);
    }
});

test('strictness: the old takeover switch decides until one is chosen', () => {
    const of = o => strictnessOf(k => ({strictness: '', 'takeover-enabled': true, ...o})[k]);
    eq([of({}), of({'takeover-enabled': false}), of({'takeover-enabled': false, strictness: 'strict'}), of({strictness: 'nonsense'})],
        ['balanced', 'gentle', 'strict', 'balanced']);
    eq(normalize({strictness: 'nonsense'}, 'mac').strictness, '');
    for (const s of STRICTNESS)
        ok(s.say(defaults('gnome')).length < 48, s.id);
});

test('water is spread over the day', () => {
    const every = goal => engineConfig(key => key === 'water-goal' ? goal : BY_KEY[key].def).waterEveryMin;
    eq([every(8), every(4), every(16)], [60, 120, 30]);
});

test('every setting has words where it is drawn', () => {
    for (const p of ['gnome', 'windows', 'mac']) {
        for (const r of rowsFor(p).flatMap(g => g.rows))
            ok(typeof r.title === 'string' && r.title.length > 0, `${p} ${r.key} title`);
    }
    for (const s of SETTINGS.filter(x => !x.on || x.on.includes('gnome')))
        ok(s.summary, `${s.key} summary`);
});

done();
