// node build.js  ->  svg/*.svg   the face round (big cartoon eyes):
//   head-<expr>.svg (front, desk), head-<expr>-tqL / -tqR (turn -.6 / +.6), head-<expr>-blink, head-neutral-blink-<0..4>,
//   tween-<a>-<b>-<0..4> (blendExpr), head-<expr>-<outfit> (hoodie, knit, rain), <pose>-<L|R>-<outfit> (every pose, both
//   sides, desk and one other outfit), sm-<pose>-<small|full> (app states, checked at 96 and 48), tray-<state> (11 states)
//                    svg/sizes.json  bytes of every file;  svg/cost.json  the face's bytes per expression, this rig and today's
// Then: python3 rsvg_check.py  (renders svg/ through librsvg into rsvg/). Writes only inside this folder; clears svg/*.svg first.
const fs = require('fs'), path = require('path');
const here = __dirname;
const R = require('./rig.js');
const OLD = require('../../a-noodle-hands/rig.js');     // today's face, read only, for the cost comparison

const out = path.join(here, 'svg');
fs.mkdirSync(out, {recursive: true});
for (const n of fs.readdirSync(out)) if (n.endsWith('.svg')) fs.unlinkSync(path.join(out, n));

const EXPRS = Object.keys(R.EXPRESSIONS);
const POSES = Object.keys(R.POSES);
const OTHER = {neck: 'knit', neckDown: 'hoodie', shoulder: 'hoodie', wrist: 'knit', reach: 'dungas', reachMid: 'dungas', side: 'rain', look: 'plain',
  standing: 'dungas', seated: 'hoodie', neutral: 'hoodie', fresh: 'rain', slump: 'knit', due: 'dungas', late: 'hoodie', held: 'knit', brk: 'rain',
  watch: 'knit', thumbs: 'hoodie', wave: 'rain', pinch: 'dungas'};
const TRAY = ['fresh', 'lean', 'slump', 'headsUp', 'due', 'late', 'held', 'snoozed', 'brk', 'away', 'paused'];

const failures = [];
function attempt(label, fn) { try { return fn(); } catch (e) { failures.push(`${label}: ${e.message}`); return null; } }
const sizes = {};
function put(file, svg) { if (svg == null) return; fs.writeFileSync(path.join(out, file), svg); sizes[file] = Buffer.byteLength(svg); }
const head = (e, o, opts = {}) => R.renderHead(e, o || 'desk', {idp: 'k_', ...opts});

for (const e of EXPRS) {
  put(`head-${e}.svg`, attempt(`head ${e}`, () => head(e)));
  put(`head-${e}-tqL.svg`, attempt(`head ${e} tqL`, () => head(e, 'desk', {turn: -.6})));
  put(`head-${e}-tqR.svg`, attempt(`head ${e} tqR`, () => head(e, 'desk', {turn: .6})));
  put(`head-${e}-blink.svg`, attempt(`head ${e} blink`, () => head(e, 'desk', {blink: 1})));
}
[0, 1 / 3, 2 / 3, 1, .5].forEach((b, i) => put(`head-neutral-blink-${i}.svg`, attempt(`blink ${i}`, () => head('neutral', 'desk', {blink: b}))));
for (const [a, b] of [['neutral', 'panic'], ['strain', 'relief'], ['bored', 'surprised'], ['nudge', 'plead']])
  for (let i = 0; i < 5; i++) put(`tween-${a}-${b}-${i}.svg`, attempt(`tween ${a} ${b} ${i}`, () => head(R.blendExpr(a, b, i / 4))));
for (const e of ['panic', 'shush', 'celebrate', 'smug', 'plead', 'strain']) for (const o of ['hoodie', 'knit', 'rain'])
  put(`head-${e}-${o}.svg`, attempt(`head ${e} ${o}`, () => head(e, o)));
for (const p of POSES) for (const o of new Set(['desk', OTHER[p] || 'hoodie'])) for (const side of ['L', 'R'])
  put(`${p}-${side}-${o}.svg`, attempt(`${p} ${side} ${o}`, () => R.render(p, o, {side, idp: 'n_'})));
for (const p of ['neutral', 'fresh', 'slump', 'due', 'late', 'held', 'brk', 'standing', 'wrist', 'shoulder', 'reach']) for (const lod of ['full', 'small'])
  put(`sm-${p}-${lod}.svg`, attempt(`small ${p} ${lod}`, () => R.render(p, 'desk', {idp: 'n_', ...(lod === 'small' ? {lod} : {})})));
for (const st of TRAY) put(`tray-${st}.svg`, attempt(`tray ${st}`, () => R.renderTray(st, 'desk', {idp: 't_'})));
fs.writeFileSync(path.join(out, 'sizes.json'), JSON.stringify(sizes, null, 1));

// ---------------------------------------------------------------- what the face costs
// this rig: the head with the face minus the head without it. today: the nearest pose's face in today's rig, its figure
// with that face minus the figure with no face.
const TODAY = {neutral: 'neutral', fresh: 'fresh', bored: 'seated', slump: 'slump', nudge: 'due', plead: 'due', sulk: 'slump', panic: 'late',
  shush: 'held', strain: 'wrist', relief: 'neck', proud: 'standing', sleepy: 'held', celebrate: 'brk', surprised: 'due', smug: 'pinch',
  ouch: 'wrist', deadpan: 'neutral', suspicious: 'shoulder', lookfar: 'look', alert: 'due'};
const B = s => Buffer.byteLength(s);
const cost = {};
for (const e of EXPRS) {
  const mine = attempt(`cost ${e}`, () => B(head(e)) - B(head(e, 'desk', {noFace: true})));
  const small = attempt(`cost small ${e}`, () => B(head(e, 'desk', {lod: 'small'})) - B(head(e, 'desk', {noFace: true, lod: 'small'})));
  const tp = TODAY[e], op = OLD.POSES[tp];
  const today = op ? attempt(`cost today ${e}`, () => B(OLD.render(tp, 'desk', {idp: 'n_'})) - B(OLD.render({...op, face: {eyes: 'none', mouth: 'none', blush: false}}, 'desk', {idp: 'n_'}))) : null;
  cost[e] = {bytes: mine, small, today, todayFrom: tp};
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
const kb = a => (a / 1024).toFixed(1);
const heads = EXPRS.map(e => sizes[`head-${e}.svg`]).filter(Boolean), figs = Object.keys(sizes).filter(n => /-[LR]-/.test(n)).map(n => sizes[n]);
const cm = Object.values(cost).map(c => c.bytes), ct = Object.values(cost).map(c => c.today).filter(v => v != null), cs = Object.values(cost).map(c => c.small);
const mean = a => a.reduce((x, y) => x + y, 0) / a.length;
console.log(`svg/: ${Object.keys(sizes).length} files; heads ${kb(Math.min(...heads))} to ${kb(Math.max(...heads))} KB; figures ${kb(Math.min(...figs))} to ${kb(Math.max(...figs))} KB`);
console.log(`face bytes: this rig ${Math.min(...cm)} to ${Math.max(...cm)} (mean ${mean(cm).toFixed(0)}), lod small mean ${mean(cs).toFixed(0)}; today ${Math.min(...ct)} to ${Math.max(...ct)} (mean ${mean(ct).toFixed(0)})`);
console.log(hits.length ? 'static check HITS:\n  ' + hits.join('\n  ') : 'static check: no script, filter, style, keyframes, blend modes, images or external refs');
if (failures.length) { console.log('FAILED renders:\n  ' + failures.join('\n  ')); process.exitCode = 1; }
