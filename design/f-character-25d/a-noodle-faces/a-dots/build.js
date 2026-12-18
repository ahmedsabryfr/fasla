// node build.js  ->  svg/head-<expr>.svg               every expression, front view, desk outfit
//                    svg/head-<expr>-tqL|tqR.svg       turned -.6 / +.6
//                    svg/head-<expr>-blink.svg         blink 1
//                    svg/head-neutral-blink-<0..4>.svg a five-frame blink (open, 1/3, 2/3, shut, half open settling)
//                    svg/tween-<a>-<b>-<0..4>.svg      in-betweens via blendExpr
//                    svg/head-<expr>-<outfit>.svg      hoodie, knit, rain on the expressions that matter most there
//                    svg/<pose>-<L|R>-<outfit>.svg     every pose, both sides, desk and one other outfit
//                    svg/sm-<pose>-<small|full>.svg    the app states for the 96 / 48 px checks
//                    svg/tray-<state>.svg              the eleven tray states (24 x 24)
//                    svg/sizes.json, svg/cost.json     bytes per file; the face's bytes per expression here and today
// Then: python3 rsvg_check.py  (renders svg/ through librsvg into rsvg/).
// Writes only inside this folder. Clears svg/*.svg first so renamed outputs leave no stale files.
const fs = require('fs'), path = require('path');
const here = __dirname;
const R = require('./rig.js');                        // this rig plus hands.js and poses/*.js
const OLD = require('../../a-noodle-hands/rig.js');   // today's face, for the cost comparison (read only)

const out = path.join(here, 'svg');
fs.mkdirSync(out, {recursive: true});
for (const n of fs.readdirSync(out)) if (n.endsWith('.svg')) fs.unlinkSync(path.join(out, n));

const STRETCH = ['neck', 'neckDown', 'shoulder', 'wrist', 'reach', 'reachMid', 'side', 'look', 'standing', 'seated'];
const STATES = ['neutral', 'fresh', 'slump', 'due', 'late', 'held', 'brk'];
const EXTRA = ['watch', 'thumbs', 'wave', 'pinch'];
const ALL = [...STRETCH, ...STATES, ...EXTRA];
const OTHER = {neck: 'knit', neckDown: 'hoodie', shoulder: 'hoodie', wrist: 'knit', reach: 'dungas', reachMid: 'dungas', side: 'rain', look: 'plain', standing: 'dungas', seated: 'hoodie',
  neutral: 'hoodie', fresh: 'rain', slump: 'knit', due: 'dungas', late: 'hoodie', held: 'knit', brk: 'rain', watch: 'knit', thumbs: 'hoodie', wave: 'rain', pinch: 'dungas'};
const EXPR = Object.keys(R.EXPRESSIONS);
const TWEENS = [['neutral', 'panic'], ['strain', 'relief'], ['bored', 'surprised'], ['nudge', 'plead']];
const OUTFIT_EXPR = ['panic', 'shush', 'celebrate', 'smug', 'plead', 'strain'];
const TRAY = ['fresh', 'lean', 'slump', 'headsUp', 'due', 'late', 'held', 'snoozed', 'brk', 'away', 'paused'];
const SMALL = ['neutral', 'fresh', 'slump', 'due', 'late', 'held', 'brk', 'wrist', 'shoulder', 'reach', 'look', 'standing'];

const failures = [];
function attempt(label, fn) { try { return fn(); } catch (e) { failures.push(`${label}: ${e.stack.split('\n').slice(0, 2).join(' ')}`); return null; } }
const sizes = {};
function put(file, svg) { if (svg == null) return; fs.writeFileSync(path.join(out, file), svg); sizes[file] = Buffer.byteLength(svg); }

// ---------------------------------------------------------------- heads
for (const e of EXPR) {
  put(`head-${e}.svg`, attempt(`head ${e}`, () => R.renderHead(e, 'desk', {idp: 'h_'})));
  put(`head-${e}-tqL.svg`, attempt(`head ${e} tqL`, () => R.renderHead(e, 'desk', {idp: 'h_', turn: -.6})));
  put(`head-${e}-tqR.svg`, attempt(`head ${e} tqR`, () => R.renderHead(e, 'desk', {idp: 'h_', turn: .6})));
  put(`head-${e}-blink.svg`, attempt(`head ${e} blink`, () => R.renderHead(e, 'desk', {idp: 'h_', blink: 1})));
}
[0, 1 / 3, 2 / 3, 1, .5].forEach((b, i) => put(`head-neutral-blink-${i}.svg`, attempt(`blink ${i}`, () => R.renderHead('neutral', 'desk', {idp: 'h_', blink: b}))));
for (const [a, b] of TWEENS) for (let i = 0; i < 5; i++)
  put(`tween-${a}-${b}-${i}.svg`, attempt(`tween ${a} ${b} ${i}`, () => R.renderHead(R.blendExpr(a, b, i / 4), 'desk', {idp: 'h_'})));
for (const e of OUTFIT_EXPR) for (const o of ['hoodie', 'knit', 'rain'])
  put(`head-${e}-${o}.svg`, attempt(`head ${e} ${o}`, () => R.renderHead(e, o, {idp: 'h_'})));

// ---------------------------------------------------------------- figures, small checks, tray
for (const p of ALL) for (const o of new Set(['desk', OTHER[p]])) for (const side of ['L', 'R'])
  put(`${p}-${side}-${o}.svg`, attempt(`${p} ${side} ${o}`, () => R.render(p, o, {side, idp: 'n_'})));
for (const p of SMALL) for (const lod of ['full', 'small'])
  put(`sm-${p}-${lod}.svg`, attempt(`small ${p} ${lod}`, () => R.render(p, 'desk', {idp: 'n_', ...(lod === 'small' ? {lod} : {})})));
for (const st of TRAY) put(`tray-${st}.svg`, attempt(`tray ${st}`, () => R.renderTray(st, 'desk', {idp: 't_'})));
fs.writeFileSync(path.join(out, 'sizes.json'), JSON.stringify(sizes, null, 1));

// ---------------------------------------------------------------- what a face costs: this rig against today's
// today's face is measured on the pose that wore the nearest face (render minus the same render with no face)
const TODAY = {neutral: 'neutral', fresh: 'fresh', bored: 'seated', slump: 'slump', nudge: 'due', plead: 'due', sulk: 'slump', panic: 'late', shush: 'held',
  strain: 'wrist', relief: 'neck', proud: 'standing', sleepy: 'held', celebrate: 'brk', surprised: 'due', smug: 'pinch', ouch: 'wrist', deadpan: 'slump',
  suspicious: 'held', lookfar: 'look'};
const SK = R.skinRamp(R.FLAV.egg);
const cost = {};
for (const e of EXPR) {
  const F = attempt(`cost ${e}`, () => R.faceSvg(R.exprOf(e), R.FLAV.egg, 0, 0, {SK}));
  const Fs = attempt(`cost small ${e}`, () => R.faceSvg(R.exprOf(e), R.FLAV.egg, 0, 0, {SK, lod: 'small'}));
  const op = OLD.POSES[TODAY[e]];
  const today = attempt(`cost today ${e}`, () => Buffer.byteLength(OLD.render(op, 'desk', {idp: 'n_'})) - Buffer.byteLength(OLD.render({...op, face: {eyes: 'none', mouth: 'none', blush: false}}, 'desk', {idp: 'n_'})));
  if (F) {
    const fb = Buffer.byteLength(F.under + F.over), mb = Buffer.byteLength(F.marks);
    cost[e] = {face: fb, marks: mb, small: Fs ? Buffer.byteLength(Fs.under + Fs.over) : null, today, todayPose: TODAY[e], head: sizes[`head-${e}.svg`]};
  }
}
fs.writeFileSync(path.join(out, 'cost.json'), JSON.stringify(cost, null, 1));

// ---------------------------------------------------------------- static check over svg/
const BAD = [/<script/i, /filter/i, /style=/i, /@keyframes/i, /href="http/i, /<style/i, /<animate/i, /<set\b/i, /mix-blend/i, /<image/i];
const hits = [];
for (const n of fs.readdirSync(out)) {
  if (!n.endsWith('.svg')) continue;
  const s = fs.readFileSync(path.join(out, n), 'utf8');
  for (const re of BAD) if (re.test(s)) hits.push(`${n}: ${re}`);
}

const kb = v => (v / 1024).toFixed(1);
const figs = Object.keys(sizes).filter(n => !/^(tray|head|tween|sm)-/.test(n)).map(n => sizes[n]);
const heads = Object.keys(sizes).filter(n => /^head-/.test(n)).map(n => sizes[n]);
const fc = Object.values(cost), mean = k => fc.reduce((a, c) => a + (c[k] || 0), 0) / fc.length;
console.log(`svg/: ${Object.keys(sizes).length} files; figures ${kb(Math.min(...figs))} to ${kb(Math.max(...figs))} KB; heads ${kb(Math.min(...heads))} to ${kb(Math.max(...heads))} KB`);
console.log(`face per expression: ${Math.min(...fc.map(c => c.face))} to ${Math.max(...fc.map(c => c.face))} bytes (mean ${mean('face').toFixed(0)}, marks mean ${mean('marks').toFixed(0)}); today's face ${Math.min(...fc.map(c => c.today))} to ${Math.max(...fc.map(c => c.today))} bytes (mean ${mean('today').toFixed(0)})`);
console.log(hits.length ? 'static check HITS:\n  ' + hits.join('\n  ') : 'static check: no script, filter, style, keyframes, blend modes, images or external refs');
if (failures.length) { console.log('FAILED renders:\n  ' + failures.join('\n  ')); process.exitCode = 1; }
