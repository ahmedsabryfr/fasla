// node build.js  ->  svg/*.svg      every pose, L and R, in desk and one other outfit; neutral-blink; tray icons; loop frames;
//                                   hand-<shape>-<back|palm>.svg (the hand library); sm-<pose>-<full|small>.svg (small-size checks)
//                    svg/sizes.json byte size of every file in svg/
//                    svg/cost.json  what the hands cost per figure: this rig with and without gloves, and the a-noodle-poses rig
//                    before/*.svg   the same poses from the a-noodle-poses rig (../a-noodle-poses/rig.js, read only)
//                    before-data.js those before SVGs and hand crops as window.NOODLE_BEFORE, for the sheet to inline
// Then: python3 rsvg_check.py  (renders svg/ through librsvg into rsvg/).
// Writes only inside this folder. Clears svg/*.svg and before/*.svg first so renamed poses leave no stale files.
const fs = require('fs'), path = require('path');
const here = __dirname;
const R = require('./rig.js');                       // this rig plus hands.js and poses/*.js
const OLD = require('../a-noodle-poses/rig.js');     // the current sheet's rig, for the before column

const out = path.join(here, 'svg'), before = path.join(here, 'before');
for (const d of [out, before]) {
  fs.mkdirSync(d, {recursive: true});
  for (const n of fs.readdirSync(d)) if (n.endsWith('.svg')) fs.unlinkSync(path.join(d, n));
}

const STRETCH = ['neck', 'neckDown', 'shoulder', 'wrist', 'reach', 'reachMid', 'side', 'look', 'standing', 'seated'];
const STATES = ['neutral', 'fresh', 'slump', 'due', 'late', 'held', 'brk'];
const EXTRA = ['watch', 'thumbs', 'wave', 'pinch'];
const ALL = [...STRETCH, ...STATES, ...EXTRA];
const SHEET = {neck: 'knit', neckDown: 'hoodie', shoulder: 'hoodie', wrist: 'desk', reach: 'dungas', reachMid: 'dungas', side: 'rain', look: 'plain', standing: 'desk', seated: 'desk',
  neutral: 'desk', fresh: 'desk', slump: 'desk', due: 'desk', late: 'desk', held: 'desk', brk: 'desk', watch: 'desk', thumbs: 'desk', wave: 'desk', pinch: 'desk'};
const OTHER = {...SHEET, wrist: 'knit', standing: 'dungas', seated: 'hoodie',
  neutral: 'hoodie', fresh: 'rain', slump: 'knit', due: 'dungas', late: 'hoodie', held: 'knit', brk: 'rain', watch: 'knit', thumbs: 'hoodie', wave: 'rain', pinch: 'dungas'};

const failures = [];
function attempt(label, fn) { try { return fn(); } catch (e) { failures.push(`${label}: ${e.message}`); return null; } }

// ---------------------------------------------------------------- svg/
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
// the hand library: every shape in both views, on a stub of forearm
for (const n of Object.keys(R.Hands.SHAPES)) for (const v of ['back', 'palm'])
  put(`hand-${n}-${v}.svg`, attempt(`hand ${n} ${v}`, () => R.renderHand({hand: n, view: v, turn: 0}, {idp: 'h_'})));
// small sizes: the full drawing and the simplified one (lod: 'small': bigger hands, no inner detail, two tones)
const SMALL = ['brk', 'wrist', 'due', 'held', 'late', 'neutral', 'shoulder', 'reach'];
for (const p of SMALL) for (const lod of ['full', 'small'])
  put(`sm-${p}-${lod}.svg`, attempt(`small ${p} ${lod}`, () => R.render(p, 'desk', {idp: 'n_', ...(lod === 'small' ? {lod} : {})})));
fs.writeFileSync(path.join(out, 'sizes.json'), JSON.stringify(sizes, null, 1));

// ---------------------------------------------------------------- what the hands cost
const cost = {};
for (const p of ALL) {
  const o = SHEET[p], a = attempt(`cost ${p}`, () => R.render(p, o, {idp: 'n_'})), b = attempt(`cost bare ${p}`, () => R.render(p, o, {idp: 'n_', noHands: true}));
  const s = attempt(`cost small ${p}`, () => R.render(p, o, {idp: 'n_', lod: 'small'}));
  const old = OLD.POSES[p] ? attempt(`cost old ${p}`, () => OLD.render(p, o, {idp: 'n_'})) : null;
  if (a && b) cost[p] = {outfit: o, total: Buffer.byteLength(a), hands: Buffer.byteLength(a) - Buffer.byteLength(b), small: s ? Buffer.byteLength(s) : null, old: old ? Buffer.byteLength(old) : null};
}
fs.writeFileSync(path.join(out, 'cost.json'), JSON.stringify(cost, null, 1));

// ---------------------------------------------------------------- before: the a-noodle-poses rig, same poses and outfits, and hand crops
// a square viewBox round one hand: the wrist pushed along the fingers, or a box given by hand for the grips
const box = (c, s) => [c[0] - s / 2, c[1] - s / 2, s, s].map(v => Math.round(v * 10) / 10).join(' ');
const handBox = (pose, i, s = 52) => { const a = pose.arms[i], r = (a.rot || 0) * Math.PI / 180; return box([a.h[0] + Math.cos(r) * 11, a.h[1] + Math.sin(r) * 11], s); };
// [key, pose, outfit, arm index in the old pose (or a box), arm index in the new pose (or a box), label]
const CROPS = [
  ['wrist', 'wrist', 'desk', box([150, 72], 72), box([150, 72], 72), 'Wrist stretch'],
  ['shoulder', 'shoulder', 'hoodie', box([72, 92], 64), box([72, 92], 64), 'Shoulder grip'],
  ['brk', 'brk', 'desk', 1, 1, 'Cheer, palm out'],
  ['reach', 'reach', 'dungas', 0, 0, 'Reach up'],
  ['due', 'due', 'desk', 1, 1, 'Finger up'],
  ['held', 'held', 'desk', 1, 1, 'Shush'],
  ['late', 'late', 'desk', 0, 0, 'On the head'],
  ['look', 'look', 'plain', 0, 0, 'Visor'],
  ['neck', 'neck', 'knit', 0, 0, 'Hand on the head'],
  ['fresh', 'fresh', 'desk', 0, 0, 'Fist on the hip'],
  ['slump', 'slump', 'desk', 1, 1, 'Limp dangle'],
  ['neutral', 'neutral', 'desk', 1, 1, 'Relaxed'],
  ['seated', 'seated', 'desk', 1, 1, 'Resting on the thigh'],
  ['side', 'side', 'rain', 0, 0, 'Reaching over'],
];
const B = {generated: new Date().toISOString(), poses: {}, hands: []};
for (const p of ALL) {
  if (!OLD.POSES[p]) continue;
  const svg = attempt(`before ${p}`, () => OLD.render(p, SHEET[p], {idp: `b${p}_`}));
  if (!svg) continue;
  fs.writeFileSync(path.join(before, `${p}-${SHEET[p]}.svg`), svg);
  B.poses[p] = {outfit: SHEET[p], svg};
}
for (const [key, p, o, oi, ni, label] of CROPS) {
  const vbOld = typeof oi === 'string' ? oi : handBox(OLD.POSES[p], oi), vbNew = typeof ni === 'string' ? ni : handBox(R.POSES[p], ni);
  const svg = attempt(`before hand ${key}`, () => OLD.render(p, o, {viewBox: vbOld, noGround: true, idp: `bh${key}_`}));
  if (!svg) continue;
  fs.writeFileSync(path.join(before, `hand-${key}.svg`), svg);
  B.hands.push({key, pose: p, outfit: o, label, before: svg, viewBox: vbNew});
}
fs.writeFileSync(path.join(here, 'before-data.js'),
  '/* generated by build.js from ../a-noodle-poses/rig.js; do not edit */\nwindow.NOODLE_BEFORE = ' + JSON.stringify(B) + ';\n');

// ---------------------------------------------------------------- static check over svg/
const BAD = [/<script/i, /filter/i, /style=/i, /@keyframes/i, /href="http/i, /<style/i, /<animate/i, /<set\b/i, /mix-blend/i, /<image/i];
const hits = [];
for (const n of fs.readdirSync(out)) {
  if (!n.endsWith('.svg')) continue;
  const s = fs.readFileSync(path.join(out, n), 'utf8');
  for (const re of BAD) if (re.test(s)) hits.push(`${n}: ${re}`);
}

const figs = Object.keys(sizes).filter(n => !/^(tray|hand|sm)-/.test(n)).map(n => sizes[n] / 1024);
const hc = Object.values(cost).map(c => c.hands / 1024);
console.log(`svg/: ${Object.keys(sizes).length} files; figures ${Math.min(...figs).toFixed(1)} to ${Math.max(...figs).toFixed(1)} KB`);
console.log(`hands per figure: ${Math.min(...hc).toFixed(1)} to ${Math.max(...hc).toFixed(1)} KB (mean ${(hc.reduce((a, b) => a + b, 0) / hc.length).toFixed(1)})`);
console.log(`before/: ${Object.keys(B.poses).length} poses, ${B.hands.length} hand crops; before-data.js ${(fs.statSync(path.join(here, 'before-data.js')).size / 1024).toFixed(0)} KB`);
console.log(hits.length ? 'static check HITS:\n  ' + hits.join('\n  ') : 'static check: no script, filter, style, keyframes, blend modes, images or external refs');
if (failures.length) { console.log('FAILED renders:\n  ' + failures.join('\n  ')); process.exitCode = 1; }
