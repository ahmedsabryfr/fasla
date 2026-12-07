// node build.js  ->  svg/*.svg     every pose, L and R, in desk and one other outfit; neutral-blink; tray icons; loop frames
//                    svg/sizes.json byte size of every file in svg/
//                    before/*.svg   the same poses from the a-noodle rig (../a-noodle/rig.js, read only), plus grip crops
//                    before-data.js those before SVGs as window.NOODLE_BEFORE, for the sheet to inline
// Then: python3 rsvg_check.py  (renders svg/ through librsvg into rsvg/).
// Writes only inside this folder. Clears svg/*.svg and before/*.svg first so renamed poses leave no stale files.
const fs = require('fs'), path = require('path');
const here = __dirname;
const R = require('./rig.js');                 // the new rig plus poses/states.js, stretch.js, grips.js
const OLD = require('../a-noodle/rig.js');     // the a-noodle rig, as the current sheet shows it

const out = path.join(here, 'svg'), before = path.join(here, 'before');
for (const d of [out, before]) {
  fs.mkdirSync(d, {recursive: true});
  for (const n of fs.readdirSync(d)) if (n.endsWith('.svg')) fs.unlinkSync(path.join(d, n));
}

// the poses and the outfit each one wears on the sheet (SHEET) and as its second file (OTHER; desk is always written)
const STRETCH = ['neck', 'neckDown', 'shoulder', 'wrist', 'reach', 'reachMid', 'side', 'look', 'standing', 'seated'];
const STATES = ['neutral', 'fresh', 'slump', 'due', 'late', 'held', 'brk'];
const ALL = [...STRETCH, ...STATES];
const SHEET = {neck: 'knit', neckDown: 'hoodie', shoulder: 'hoodie', wrist: 'desk', reach: 'dungas', reachMid: 'dungas', side: 'rain', look: 'plain', standing: 'desk', seated: 'desk',
  neutral: 'desk', fresh: 'desk', slump: 'desk', due: 'desk', late: 'desk', held: 'desk', brk: 'desk'};
const OTHER = {...SHEET, wrist: 'knit', standing: 'dungas', seated: 'hoodie',
  neutral: 'hoodie', fresh: 'rain', slump: 'knit', due: 'dungas', late: 'hoodie', held: 'knit', brk: 'rain'};
const GRIPS = ['wrist', 'shoulder'], GRIP_OUTFITS = ['desk', 'hoodie', 'knit'];

// a square viewBox around both hands of a pose (mirrored for R), the same rule the sheet uses for the new rig
// A gripping arm may carry no hand point of its own (h [0,0] plus a grip target): then frame what it holds,
// the other hand ({grip:{hand}}) or the held arm from shoulder to hand ({grip:{arm}}).
function gripBox(pose, side) {
  const pts = [];
  for (const a of pose.arms) {
    if (!a.grip && a.h && (a.h[0] || a.h[1])) { pts.push(a.h); continue; }
    const g = a.grip || {}, held = pose.arms.find(b => b.side === (g.hand || g.arm) && b !== a);
    if (held && g.arm) pts.push(held.e, held.s || pose.spine[0]);
    else if (held) pts.push(held.h);
  }
  const hs = pts.map(h => side === 'R' ? [200 - h[0], h[1]] : h);
  const xs = hs.map(h => h[0]), ys = hs.map(h => h[1]);
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2;
  const s = Math.max(112, Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) + 40;
  return [cx - s / 2, cy - s / 2, s, s].map(v => Math.round(v * 10) / 10).join(' ');
}

const failures = [];
function attempt(label, fn) { try { return fn(); } catch (e) { failures.push(`${label}: ${e.message}`); return null; } }

// ---------------------------------------------------------------- svg/: the new rig
const sizes = {};
function put(file, svg) { if (svg == null) return; fs.writeFileSync(path.join(out, file), svg); sizes[file] = Buffer.byteLength(svg); }
for (const p of ALL) {
  for (const o of new Set(['desk', OTHER[p]])) for (const side of ['L', 'R'])
    put(`${p}-${side}-${o}.svg`, attempt(`${p} ${side} ${o}`, () => R.render(p, o, {side, idp: 'n_'})));
}
put('neutral-blink-L-desk.svg', attempt('neutral blink', () => R.render('neutral', 'desk', {blink: true, idp: 'n_'})));
for (const st of ['fresh', 'slump', 'due', 'late', 'held', 'brk']) put(`tray-${st}.svg`, attempt(`tray ${st}`, () => R.renderTray(st, 'desk', {idp: 't_'})));
const LOOP = [['reachMid', 'L'], ['reach', 'L'], ['side', 'L'], ['reach', 'L'], ['side', 'R']];
LOOP.forEach(([p, side], i) => put(`loop-${i + 1}-${p}${p === 'side' ? '-' + side : ''}-hoodie.svg`, attempt(`loop ${i + 1}`, () => R.render(p, 'hoodie', {side, idp: 'n_'}))));
fs.writeFileSync(path.join(out, 'sizes.json'), JSON.stringify(sizes, null, 1));

// ---------------------------------------------------------------- before/: the a-noodle rig, same poses and outfits
const B = {generated: new Date().toISOString(), poses: {}, grips: {}};
for (const p of ALL) {
  if (!OLD.POSES[p]) continue;
  const svg = attempt(`before ${p}`, () => OLD.render(p, SHEET[p], {idp: `b${p}_`}));
  if (!svg) continue;
  fs.writeFileSync(path.join(before, `${p}-${SHEET[p]}.svg`), svg);
  B.poses[p] = {outfit: SHEET[p], svg};
}
for (const g of GRIPS) {
  if (!OLD.POSES[g]) continue;
  for (const [o, side] of [...GRIP_OUTFITS.map(o => [o, 'L']), ['desk', 'R']]) {
    const key = `${g}-${side}-${o}`, vb = gripBox(OLD.POSES[g], side);
    const svg = attempt(`before grip ${key}`, () => OLD.render(g, o, {side, viewBox: vb, idp: `bg${g}${side}${o}_`}));
    if (!svg) continue;
    fs.writeFileSync(path.join(before, `grip-${key}.svg`), svg);
    B.grips[key] = {viewBox: vb, svg};
  }
}
fs.writeFileSync(path.join(here, 'before-data.js'),
  '/* generated by build.js from ../a-noodle/rig.js; do not edit */\nwindow.NOODLE_BEFORE = ' + JSON.stringify(B) + ';\n');

// ---------------------------------------------------------------- static check over svg/
const BAD = [/<script/i, /filter/i, /style=/i, /@keyframes/i, /href="http/i, /<style/i, /<animate/i, /<set\b/i];
const hits = [];
for (const n of fs.readdirSync(out)) {
  if (!n.endsWith('.svg')) continue;
  const s = fs.readFileSync(path.join(out, n), 'utf8');
  for (const re of BAD) if (re.test(s)) hits.push(`${n}: ${re}`);
}

const kb = Object.values(sizes).map(v => v / 1024);
console.log(`svg/: ${Object.keys(sizes).length} files, ${Math.min(...kb).toFixed(1)} to ${Math.max(...kb).toFixed(1)} KB`);
console.log(`before/: ${Object.keys(B.poses).length} poses, ${Object.keys(B.grips).length} grip crops; before-data.js ${(fs.statSync(path.join(here, 'before-data.js')).size / 1024).toFixed(0)} KB`);
console.log(hits.length ? 'static check HITS:\n  ' + hits.join('\n  ') : 'static check: no script, filter, style, keyframes or external refs');
if (failures.length) { console.log('FAILED renders (the pose data may be mid-edit; run again):\n  ' + failures.join('\n  ')); process.exitCode = 1; }
