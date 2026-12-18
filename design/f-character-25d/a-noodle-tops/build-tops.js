// node build-tops.js [key...]  ->  svg/*.svg for every head-top option in tops/ (or only the keys given), both faces:
//   head-<key>-<A|B>.svg                    the big neutral head (the line-up)
//   head-<key>-<A|B>-<expr>.svg             the six mood expressions
//   head-<key>-<A|B>-tq.svg                 turned (.6 for A, -.6 for B), head-<key>-B-tilt.svg tilted and nodded
//   fig-<key>-<pose>.svg                    full figure in a few poses (hand near the head, turned, mirrored)
//   sm-<key>-<A|B>.svg                      the figure at lod small, for the 96 and 48 px checks
//   tray-<key>-<A|B>-<state>.svg            the 24 x 24 tray icon
//   hat-<key>-<A|B>-<beanie|chef|hood>.svg  with a hat over it (hair.under) and with the hoodie's hood up
//   flav-<key>-<skin>.svg                   the five flavours (faces alternate)
//   svg/sizes.json                          bytes per file, and the bytes the top adds to a head and a figure
// Then: python3 rsvg_tops.py  (renders svg/ through librsvg into png/, silhouettes too).
// Writes only inside this folder. With no keys, clears svg/*.svg first.
const fs = require('fs'), path = require('path');
const here = __dirname;
const F = {A: require('./a-dots/rig.js'), B: require('./b-eyes/rig.js')};
const out = path.join(here, 'svg');
fs.mkdirSync(out, {recursive: true});
const only = process.argv.slice(2);
const KEYS = F.A.Tops().list().map(o => o.key).filter(k => !only.length || only.includes(k));
for (const n of fs.readdirSync(out)) {
  if (!n.endsWith('.svg')) continue;
  if (!only.length || only.some(k => n.includes(`-${k}-`) || n.includes(`-${k}.`))) fs.unlinkSync(path.join(out, n));
}

const MOODS = ['neutral', 'celebrate', 'slump', 'panic', 'sleepy', 'proud'];
const POSES = [['neck', 'A', 'L'], ['look', 'B', 'L'], ['late', 'B', 'L'], ['reach', 'A', 'L'], ['brk', 'A', 'R'], ['slump', 'B', 'R']];
const TRAY = ['fresh', 'slump', 'late', 'brk'];
const SKINS = ['egg', 'spinach', 'ink', 'tomato', 'wheat'];
const failures = [], sizes = {}, cost = {};
const B = s => Buffer.byteLength(s);
function attempt(label, fn) { try { return fn(); } catch (e) { failures.push(`${label}: ${e.stack.split('\n').slice(0, 2).join(' ')}`); return null; } }
function put(file, svg) { if (svg == null) return; fs.writeFileSync(path.join(out, file), svg); sizes[file] = B(svg); }
const withTop = (R, base, key, extra = {}) => ({...R.OUTFITS[base], hair: {...(R.OUTFITS[base].hair || {}), style: key, ...extra}});

if (Object.keys(F.A.Tops().errors).length) console.log('tops load errors:', F.A.Tops().errors);
for (const key of KEYS) {
  for (const v of ['A', 'B']) {
    const R = F[v], desk = withTop(R, 'desk', key), h = (e, o, opts = {}) => R.renderHead(e, o || desk, {idp: 'k_', ...opts});
    put(`head-${key}-${v}.svg`, attempt(`${key} ${v} head`, () => h('neutral')));
    for (const e of MOODS) put(`head-${key}-${v}-${e}.svg`, attempt(`${key} ${v} ${e}`, () => h(e)));
    put(`head-${key}-${v}-tq.svg`, attempt(`${key} ${v} tq`, () => h('neutral', null, {turn: v === 'A' ? .6 : -.6})));
    if (v === 'B') put(`head-${key}-B-tilt.svg`, attempt(`${key} B tilt`, () => h('smug', null, {tilt: -18, pitch: .3, turn: .3})));
    put(`sm-${key}-${v}.svg`, attempt(`${key} ${v} small`, () => R.render('neutral', desk, {idp: 'n_', lod: 'small'})));
    for (const st of TRAY) put(`tray-${key}-${v}-${st}.svg`, attempt(`${key} ${v} tray ${st}`, () => R.renderTray(st, desk, {idp: 't_'})));
    put(`hat-${key}-${v}-beanie.svg`, attempt(`${key} ${v} beanie`, () => h(v === 'A' ? 'neutral' : 'panic', {...R.OUTFITS.hoodie, hair: {...R.OUTFITS.hoodie.hair, under: key}})));
    put(`hat-${key}-${v}-chef.svg`, attempt(`${key} ${v} chef`, () => h('celebrate', {...R.OUTFITS.knit, hair: {...R.OUTFITS.knit.hair, under: key}})));
    put(`hat-${key}-${v}-hood.svg`, attempt(`${key} ${v} hood`, () => h(v === 'A' ? 'neutral' : 'slump', withTop(R, 'hoodie', key, {colour: undefined}))));
    // what the top costs: the head with it minus the plain head, and the same for a figure
    const plain = {...R.OUTFITS.desk, hair: {style: 'none'}};
    cost[`${key}-${v}`] = attempt(`${key} ${v} cost`, () => ({
      head: B(h('neutral')) - B(h('neutral', plain)),
      figure: B(R.render('neutral', desk, {idp: 'n_'})) - B(R.render('neutral', plain, {idp: 'n_'})),
    }));
  }
  for (const [p, v, side] of POSES) put(`fig-${key}-${p}.svg`, attempt(`${key} fig ${p}`, () => F[v].render(p, withTop(F[v], 'desk', key), {idp: 'n_', side})));
  SKINS.forEach((sk, i) => { const R = F[i % 2 ? 'B' : 'A']; put(`flav-${key}-${sk}.svg`, attempt(`${key} flav ${sk}`, () => R.renderHead(i === 4 ? 'celebrate' : 'neutral', {...R.OUTFITS.desk, skin: sk, hair: {style: key}}, {idp: 'k_'}))); });
}
// merge with an earlier full build when only some keys were rebuilt
const sj = path.join(out, 'sizes.json');
let prev = {}; if (only.length && fs.existsSync(sj)) prev = JSON.parse(fs.readFileSync(sj, 'utf8'));
fs.writeFileSync(sj, JSON.stringify({files: {...(prev.files || {}), ...sizes}, cost: {...(prev.cost || {}), ...cost}}, null, 1));

// ---------------------------------------------------------------- static check over svg/
const BAD = [/<script/i, /filter/i, /style=/i, /@keyframes/i, /href="http/i, /<style/i, /<animate/i, /<set\b/i, /mix-blend/i, /<image/i, /<text/i];
const hits = [];
for (const n of fs.readdirSync(out)) {
  if (!n.endsWith('.svg')) continue;
  const s = fs.readFileSync(path.join(out, n), 'utf8');
  for (const re of BAD) if (re.test(s)) hits.push(`${n}: ${re}`);
}
console.log(`svg/: ${Object.keys(sizes).length} files written for ${KEYS.join(', ')}`);
for (const k of KEYS) { const a = cost[`${k}-A`], b = cost[`${k}-B`]; if (a && b) console.log(`  ${k.padEnd(10)} adds ${a.head} B to a head (B face ${b.head}), ${a.figure} B to a figure`); }
console.log(hits.length ? 'static check HITS:\n  ' + hits.join('\n  ') : 'static check: no script, filter, style, keyframes, blend modes, images, text or external refs');
if (failures.length) { console.log('FAILED renders:\n  ' + failures.join('\n  ')); process.exitCode = 1; }
