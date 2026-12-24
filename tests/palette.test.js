// The shared colours agree across the three stylesheets: the GNOME top bar and cards
// (extension/stylesheet.css), the GNOME stats page (the CSS and Cairo colours in extension/prefs.js),
// and the desktop UI (desktop/ui/noodle.css). A colour a step or four off a named one is drift.
import GLib from 'gi://GLib';
import {NEAR_ON_PURPOSE, PALETTE} from '../core/palette.js';
import {done, ok, test} from './harness.js';

const root = GLib.path_get_dirname(GLib.path_get_dirname(GLib.filename_from_uri(import.meta.url)[0]));
const read = path => new TextDecoder().decode(GLib.file_get_contents(GLib.build_filenamev([root, path]))[1]);
const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
const far = (a, b) => Math.max(...a.map((v, i) => Math.abs(v - b[i])));
const hexes = text => [...new Set([...text.matchAll(/#[0-9a-fA-F]{6}\b/g)].map(m => m[0].toLowerCase()))];

const FILES = {
    'extension/stylesheet.css': read('extension/stylesheet.css'),
    'extension/prefs.js': read('extension/prefs.js'),
    'desktop/ui/noodle.css': read('desktop/ui/noodle.css'),
};
const named = Object.entries(PALETTE).map(([name, hex]) => [name, hex, rgb(hex)]);
const onPurpose = new Set(NEAR_ON_PURPOSE.flatMap(([a, b]) => [PALETTE[a], PALETTE[b]]));

print('palette');

for (const [file, text] of Object.entries(FILES)) {
    test(`${file}: no colour is a near miss of a named one`, () => {
        const bad = [];
        // dark backgrounds sit close together by nature; the near-miss check is for the bright ones
        for (const hex of hexes(text).filter(h => Math.max(...rgb(h)) >= 0x60)) {
            for (const [name, want, c] of named) {
                const d = far(rgb(hex), c);
                if (d > 0 && d <= 4 && !(onPurpose.has(hex) && onPurpose.has(want)))
                    bad.push(`${hex} is almost ${name} ${want}`);
            }
        }
        ok(bad.length === 0, bad.join(', '));
    });
}

test('the Cairo colours in prefs.js are the named ones', () => {
    const block = FILES['extension/prefs.js'].match(/const C = \{([\s\S]*?)\};/)[1];
    const pairs = {pasta: 'pasta', mint: 'mint', tomato: 'tomato', sky: 'sky', amber: 'amber', dim: 'dim', cream: 'ink'};
    for (const [key, name] of Object.entries(pairs)) {
        const m = block.match(new RegExp(`${key}: \\[([^\\]]+)\\]`));
        ok(m, `${key} in prefs.js C`);
        const got = m[1].split(',').map(v => Math.round(Number(v) * 255));
        ok(far(got, rgb(PALETTE[name])) <= 2, `prefs.js C.${key} ${got} is not ${name} ${PALETTE[name]}`);
    }
});

test('the history page is drawn in the named colours on both', () => {
    for (const name of ['takeTop', 'takeBottom']) {
        for (const file of ['extension/prefs.js', 'desktop/ui/noodle.css'])
            ok(FILES[file].toLowerCase().includes(PALETTE[name]), `${file} lacks ${name} ${PALETTE[name]}`);
    }
});

test('the main colours are in every stylesheet', () => {
    // the extension's panel takes its tomato and sky from core/palette.js itself (lib/sheet.js, lib/menu.js)
    const inCode = {'extension/stylesheet.css': ['tomato', 'sky']};
    for (const name of ['pasta', 'mint', 'tomato', 'sky', 'ink', 'muted']) {
        for (const [file, text] of Object.entries(FILES))
            ok(inCode[file]?.includes(name) || text.toLowerCase().includes(PALETTE[name]), `${file} lacks ${name} ${PALETTE[name]}`);
    }
});

done();
