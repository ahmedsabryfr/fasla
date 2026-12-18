// core/assets/manifest.json says what the SVGs say: each pose's width / height, and which ones blink.
// When this fails, run python3 tools/make_assets.py.
import GLib from 'gi://GLib';
import {done, eq, ok, test} from './harness.js';

const root = GLib.path_get_dirname(GLib.path_get_dirname(GLib.filename_from_uri(import.meta.url)[0]));
const dir = GLib.build_filenamev([root, 'core', 'assets']);
const read = name => new TextDecoder().decode(GLib.file_get_contents(GLib.build_filenamev([dir, name]))[1]);

const svgs = [];
const d = GLib.Dir.open(dir, 0);
for (let f = d.read_name(); f; f = d.read_name()) {
    if (f.endsWith('.svg'))
        svgs.push(f.slice(0, -4));
}
d.close();
const manifest = JSON.parse(read('manifest.json'));

print('poses');

test('every pose has its viewBox ratio', () => {
    const poses = svgs.filter(n => !n.endsWith('-blink')).sort();
    eq(Object.keys(manifest.ratio).sort(), poses);
    for (const n of poses) {
        const [, , w, h] = read(`${n}.svg`).match(/viewBox="([^"]+)"/)[1].split(/\s+/).map(Number);
        ok(Math.abs(manifest.ratio[n] - w / h) < 1e-5, `${n} ratio`);
    }
});

test('a pose blinks when it has a -blink file', () => {
    eq([...manifest.blinks].sort(), svgs.filter(n => n.endsWith('-blink')).map(n => n.slice(0, -6)).sort());
});

done();
