// node build.js  ->  svg/<body>-<pose>-<L|R>-<outfit>.svg
//                      the eight shoulder-test poses in bare, tee, knit and dungarees, in all three body modes;
//                      every pose in every outfit in the recommended mode; a few mirrored
//                    svg/sizes.json  byte size of every file
//                    svg/cost.json   per pose and outfit: the a-noodle-hands rig (read only) against the three modes
// Then: python3 rsvg_check.py  (renders svg/ through librsvg into rsvg/).
// Writes only inside this folder. Clears svg/*.svg first.
const fs = require('fs'), path = require('path');
const here = __dirname, R = require('./rig.js'), OLD = require('../a-noodle-hands/rig.js');
const out = path.join(here, 'svg');
fs.mkdirSync(out, {recursive: true});
for (const n of fs.readdirSync(out)) if (n.endsWith('.svg')) fs.unlinkSync(path.join(out, n));

const REC = 'soft';
const MODES = ['tube', 'soft', 'free'];
const TEST = ['neutral', 'reachMid', 'reach', 'side', 'shoulder', 'hip', 'wave', 'slump'];
const TEST_OUTFITS = ['plain', 'desk', 'knit', 'dungas'];
const ALL = Object.keys(R.POSES), OUTFITS = Object.keys(R.OUTFITS);
const failures = [], sizes = {};
const attempt = (label, fn) => { try { return fn(); } catch (e) { failures.push(`${label}: ${e.message}`); return null; } };
const put = (file, svg) => { if (svg == null) return; fs.writeFileSync(path.join(out, file), svg); sizes[file] = Buffer.byteLength(svg); };

for (const m of MODES) for (const p of TEST) for (const o of TEST_OUTFITS) put(`${m}-${p}-L-${o}.svg`, attempt(`${m} ${p} ${o}`, () => R.render(p, o, {body: m, idp: 'n_'})));
for (const p of ALL) for (const o of OUTFITS) put(`${REC}-${p}-L-${o}.svg`, attempt(`${REC} ${p} ${o}`, () => R.render(p, o, {body: REC, idp: 'n_'})));
for (const m of MODES) for (const [p, o] of [['side', 'knit'], ['neck', 'knit'], ['wave', 'desk'], ['hip', 'plain'], ['fresh', 'hoodie'], ['brk', 'rain']]) put(`${m}-${p}-R-${o}.svg`, attempt(`${m} ${p} R ${o}`, () => R.render(p, o, {body: m, side: 'R', idp: 'n_'})));
// every pose, outfit, side and mode must at least render (not all are written)
let tried = 0;
for (const m of MODES) for (const p of ALL) for (const o of OUTFITS) for (const side of ['L', 'R']) { tried++; attempt(`render ${m} ${p} ${side} ${o}`, () => R.render(p, o, {body: m, side, idp: 'n_'})); }
fs.writeFileSync(path.join(out, 'sizes.json'), JSON.stringify(sizes, null, 1));

const cost = [];
for (const p of TEST) for (const o of TEST_OUTFITS) {
  const row = {pose: p, outfit: o, old: OLD.POSES[p] ? Buffer.byteLength(OLD.render(p, o, {idp: 'n_'})) : null};
  for (const m of MODES) row[m] = Buffer.byteLength(R.render(p, o, {body: m, idp: 'n_'}));
  cost.push(row);
}
fs.writeFileSync(path.join(out, 'cost.json'), JSON.stringify(cost, null, 1));

const BAD = [/<script/i, /filter/i, /style=/i, /@keyframes/i, /href="http/i, /<style/i, /<animate/i, /<set\b/i, /mix-blend/i, /<image/i];
const hits = [];
for (const n of fs.readdirSync(out)) { if (!n.endsWith('.svg')) continue; const s = fs.readFileSync(path.join(out, n), 'utf8'); for (const re of BAD) if (re.test(s)) hits.push(`${n}: ${re}`); }
const kb = Object.values(sizes).map(v => v / 1024), mean = a => a.reduce((x, y) => x + y, 0) / a.length;
const withOld = cost.filter(c => c.old);
console.log(`svg/: ${kb.length} files, ${Math.min(...kb).toFixed(1)} to ${Math.max(...kb).toFixed(1)} KB; ${tried} renders tried`);
for (const m of MODES) console.log(`${m}: mean ${(mean(withOld.map(c => c[m])) / 1024).toFixed(1)} KB against ${(mean(withOld.map(c => c.old)) / 1024).toFixed(1)} KB before (+${(mean(withOld.map(c => (c[m] - c.old) / c.old)) * 100).toFixed(0)}%)`);
console.log(hits.length ? 'static check HITS:\n  ' + hits.join('\n  ') : 'static check: no script, filter, style, keyframes, blend modes, images or external refs');
if (failures.length) { console.log('FAILED renders:\n  ' + failures.join('\n  ')); process.exitCode = 1; }
