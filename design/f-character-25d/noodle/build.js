// node noodle/build.js  ->  noodle/sheet/*.svg, noodle/sheet/png/*.png (librsvg, via rsvg_png.py) and ../noodle.html
// The sheet for the merged rig: all poses, both faces x three tops, the expressions, outfits, skins and small sizes.
// Also checks every generated SVG for forbidden features. This script uses Node; the rig itself (index.js and its
// imports) does not. Writes only inside noodle/ and ../noodle.html.
import fs from 'fs';
import path from 'path';
import {execFileSync} from 'child_process';
import {fileURLToPath} from 'url';
import * as N from './index.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const out = path.join(here, 'sheet'), png = path.join(out, 'png');
fs.mkdirSync(png, {recursive: true});
for (const d of [out, png]) for (const n of fs.readdirSync(d)) if (/\.(svg|png|json)$/.test(n)) fs.unlinkSync(path.join(d, n));

const sizes = {}, failures = [];
const put = (name, fn) => { try { const s = fn(); fs.writeFileSync(path.join(out, name + '.svg'), s); sizes[name] = s.length; } catch (e) { failures.push(`${name}: ${e.stack.split('\n').slice(0, 2).join(' ')}`); } return name; };
const FACES = ['dots', 'eyes'], TOPS = Object.keys(N.HEAD_TOPS), OUTFITS = Object.keys(N.OUTFITS), SKINS = Object.keys(N.SKINS), POSES = Object.keys(N.POSES);
const FACE_NAME = {dots: 'Dot eyes', eyes: 'Big eyes'}, TOP_NAME = {bare: 'Bare', bow: 'Farfalle bow', strands: 'Noodle hair'};
const pngs = [];   // [svg name, height px, png name]
const asPng = (name, h) => { const p = `${name}@${h}`; pngs.push([name, h, p]); return p; };

// ---------------------------------------------------------------- 1 poses
const poseL = POSES.map(p => put(`pose-${p}-dots-L`, () => N.render(p, {face: 'dots', top: 'bare', outfit: 'desk'})));
const poseR = POSES.map(p => put(`pose-${p}-eyes-R`, () => N.render(p, {face: 'eyes', top: 'bare', outfit: 'desk'}, {side: 'R'})));
// ---------------------------------------------------------------- 2 faces x tops
const ft = FACES.map(fc => TOPS.map(t => ({
  head: put(`head-${fc}-${t}`, () => N.renderHead('neutral', {face: fc, top: t})),
  tq: put(`head-${fc}-${t}-tq`, () => N.renderHead('fresh', {face: fc, top: t}, {turn: fc === 'dots' ? .6 : -.6})),
  panic: put(`head-${fc}-${t}-panic`, () => N.renderHead('panic', {face: fc, top: t})),
  slump: put(`head-${fc}-${t}-slump`, () => N.renderHead('slump', {face: fc, top: t})),
  fig: put(`fig-${fc}-${t}`, () => N.render(fc === 'dots' ? 'brk' : 'neck', {face: fc, top: t, outfit: 'desk'}, {side: fc === 'dots' ? 'L' : 'R'})),
})));
// ---------------------------------------------------------------- 3 expressions
const ex = FACES.map(fc => Object.keys(N.FACES[fc].EXPRESSIONS).map(e => [e, put(`expr-${fc}-${e}`, () => N.renderHead(e, {face: fc, top: 'bare'}))]));
// ---------------------------------------------------------------- 4 outfits (each with its suggested skin)
const outf = OUTFITS.map(o => ({o, dots: put(`outfit-${o}-dots`, () => N.render('neutral', {face: 'dots', top: 'bare', outfit: o})),
  eyes: put(`outfit-${o}-eyes`, () => N.render('wave', {face: 'eyes', top: 'strands', outfit: o})),
  head: put(`outfit-${o}-head`, () => N.renderHead('celebrate', {face: o === 'knit' ? 'eyes' : 'dots', top: 'bow', outfit: o}))}));
// ---------------------------------------------------------------- 5 skins
const sk = SKINS.map((s, i) => ({s, fig: put(`skin-${s}`, () => N.render(['fresh', 'thumbs', 'hip', 'standing', 'behind'][i], {face: i % 2 ? 'eyes' : 'dots', top: TOPS[i % 3], skin: s, outfit: 'desk'})),
  head: put(`skin-${s}-head`, () => N.renderHead('neutral', {face: i % 2 ? 'eyes' : 'dots', top: 'bare', skin: s}))}));
// ---------------------------------------------------------------- 6 small sizes: figure at 104 and 48 (lod small), tray at 24 and 16
const SMALL = ['neutral', 'fresh', 'slump', 'due', 'late', 'held', 'brk'];
const sm = FACES.map(fc => SMALL.map(p => { const n = put(`sm-${p}-${fc}`, () => N.render(p, {face: fc, top: 'bow', outfit: 'desk'}, {lod: 'small'})); return {p, a: asPng(n, 104), b: asPng(n, 48)}; }));
const tray = FACES.map(fc => N.TRAY_STATES.map(s => { const n = put(`tray-${s}-${fc}`, () => N.renderTray(s, {face: fc, top: 'strands', skin: 'egg'})); return {s, a: asPng(n, 24), b: asPng(n, 16), z: asPng(n, 48)}; }));

// ---------------------------------------------------------------- librsvg: every SVG must load; small ones become PNGs
fs.writeFileSync(path.join(out, 'pngs.json'), JSON.stringify(pngs));
let rsvg = '';
try { rsvg = execFileSync('python3', [path.join(here, 'rsvg_png.py'), out], {encoding: 'utf8'}); } catch (e) { failures.push('rsvg_png.py: ' + (e.stdout || '') + (e.stderr || e.message)); }

// ---------------------------------------------------------------- static check
const BAD = [/<script/i, /filter/i, /style=/i, /<style/i, /@keyframes/i, /<animate/i, /<set\b/i, /mix-blend/i, /<image/i, /href="(?!#)/i, /url\((?!#)/i, /<foreignObject/i];
const hits = [];
for (const n of fs.readdirSync(out)) if (n.endsWith('.svg')) { const s = fs.readFileSync(path.join(out, n), 'utf8'); for (const re of BAD) if (re.test(s)) hits.push(`${n}: ${re}`); }

// ---------------------------------------------------------------- the sheet
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
const S = n => `noodle/sheet/${n}.svg`, Pg = n => `noodle/sheet/png/${n}.png`;
const fig = (n, w, cap) => `<figure><img src="${S(n)}" width="${w}" alt="${esc(cap)}" loading="lazy"><figcaption>${esc(cap)}</figcaption></figure>`;
const exprCount = FACES.map(fc => Object.keys(N.FACES[fc].EXPRESSIONS).length);

const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=1600">
<title>Noodle: one rig</title>
<link rel="icon" href="data:,">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Fredoka:wght@400;500;600;700&family=Nunito:wght@500;600;700;800;900&family=JetBrains+Mono:wght@400;500&display=swap">
<link rel="stylesheet" href="../theme.css">
<style>
:root { --c-stage-ink: #fff2e0; --c-stage-muted: #d4b3bf; --c-topbar: #0d090c; }
* { box-sizing: border-box; margin: 0; padding: 0; }
html, body { margin: 0; background: var(--c-canvas); color: var(--c-ink); font-family: "Nunito", system-ui, sans-serif; -webkit-font-smoothing: antialiased; }
body { width: 1600px; padding: 48px 56px 72px; }
.kicker { font-family: "Fredoka", sans-serif; font-weight: 500; font-size: 12.5px; letter-spacing: 1.4px; text-transform: uppercase; color: var(--c-muted); }
code { font-family: ui-monospace, "JetBrains Mono", monospace; font-size: .9em; }
h1 { font-family: "Fredoka", sans-serif; font-weight: 600; font-size: 44px; line-height: 1; letter-spacing: -.6px; margin-top: 8px; }
.lede { max-width: 900px; font-size: 16px; line-height: 1.5; color: var(--c-muted); font-weight: 600; margin-top: 10px; }
section { margin-top: 54px; }
section > h2 { font-family: "Fredoka", sans-serif; font-weight: 600; font-size: 24px; margin-bottom: 4px; }
section > .sub { font-size: 14px; color: var(--c-muted); font-weight: 600; margin-bottom: 16px; max-width: 1150px; line-height: 1.5; }
.stage { background: radial-gradient(700px 420px at 80% 10%, rgba(255,150,90,.16), transparent 60%), linear-gradient(160deg, #3a1a30, #261322 60%, #1d0f1a); color: var(--c-stage-ink); border-radius: 22px; padding: 20px 22px; }
.stage + .stage { margin-top: 14px; }
.stage h3 { font-family: "Fredoka", sans-serif; font-weight: 600; font-size: 16px; margin-bottom: 8px; }
img { display: block; }
figure { display: flex; flex-direction: column; align-items: center; }
figcaption { font-family: "Fredoka", sans-serif; font-size: 10.5px; letter-spacing: .8px; text-transform: uppercase; color: var(--c-stage-muted); margin-top: 2px; text-align: center; }
.row { display: flex; flex-wrap: wrap; align-items: flex-end; gap: 4px 6px; }
.grid { display: grid; gap: 6px; }
.ft { grid-template-columns: 110px repeat(3, minmax(0, 1fr)); align-items: center; }
.ft .lab { font-family: "Fredoka", sans-serif; font-weight: 600; font-size: 16px; }
.cell { display: flex; align-items: flex-end; gap: 0; justify-content: center; }
.ex { grid-template-columns: repeat(11, minmax(0, 1fr)); }
.bar { background: var(--c-topbar); border-radius: 14px; padding: 12px 14px; display: flex; align-items: flex-end; gap: 14px; flex-wrap: wrap; }
.bar figure figcaption { font-size: 9.5px; }
.small { display: grid; grid-template-columns: 110px 1fr; gap: 10px 16px; align-items: center; }
.small .lab { font-family: "Fredoka", sans-serif; font-weight: 600; font-size: 15px; color: var(--c-stage-ink); }
.px { image-rendering: auto; }
.api { background: var(--c-surface); box-shadow: inset 0 0 0 1px var(--c-line); border-radius: 14px; padding: 16px 20px; font-size: 14px; line-height: 1.55; font-weight: 600; max-width: 1150px; }
.api code { background: rgba(0,0,0,.05); padding: 0 4px; border-radius: 4px; }
</style>
</head>
<body>
<div class="kicker">Round two · 2.5D · the merged rig</div>
<h1>Noodle, one rig</h1>
<p class="lede">Every approved choice in one rig (<code>f-character-25d/noodle/</code>): soft shoulders with the tapered hose arm, the jointed glove hands, both faces (dot eyes by default, big eyes as an option), and three head tops (bare by default, the farfalle bow, noodle hair). The tray and top bar icon is always the bare head. Poses, expressions, garments, skins and tops are data; <code>render(pose, look, opts)</code> returns static SVG. Everything below was rendered by that one entry point.</p>
<div class="api" style="margin-top:20px"><b>API.</b> <code>import {render, renderHead, renderTray, lerpPose, mirror, POSES, OUTFITS, SKINS, FACES, HEAD_TOPS} from './noodle/index.js'</code>.
<code>render('wave', {face: 'eyes', top: 'bow', skin: 'tomato', outfit: 'hoodie'}, {side: 'R', blink: .5})</code>. The data formats are in <code>noodle/README.md</code>.</div>

<section>
  <h2>All poses</h2>
  <p class="sub">The ${POSES.length} poses: app states, stretches, grips, extras, and the shoulders round's hip and behind. Top: dot eyes, as authored. Bottom: big eyes, mirrored (<code>{side: 'R'}</code>). Desk outfit, bare head.</p>
  <div class="stage"><div class="row">${POSES.map((p, i) => fig(poseL[i], 112, p)).join('')}</div></div>
  <div class="stage"><div class="row">${POSES.map((p, i) => fig(poseR[i], 112, p + ' · R')).join('')}</div></div>
</section>

<section>
  <h2>Two faces, three tops</h2>
  <p class="sub">Each face with each top: neutral, turned and smiling, panic (the tops spring) and slump (they droop), then on the figure (dot eyes on the break pose, big eyes on the neck stretch, mirrored).</p>
  <div class="stage"><div class="grid ft"><div></div>${TOPS.map(t => `<div class="lab" style="text-align:center">${TOP_NAME[t] || t}${t === 'bare' ? ' · default' : ''}</div>`).join('')}
  ${FACES.map((fc, i) => `<div class="lab">${FACE_NAME[fc]}${fc === 'dots' ? '<br><span style="font-size:12px;color:var(--c-stage-muted)">default</span>' : ''}</div>` + ft[i].map(c => `<div class="cell">${fig(c.head, 96, 'neutral')}${fig(c.tq, 64, 'turned')}${fig(c.panic, 64, 'panic')}${fig(c.slump, 64, 'slump')}${fig(c.fig, 92, 'figure')}</div>`).join('')).join('')}
  </div></div>
</section>

<section>
  <h2>Expressions</h2>
  <p class="sub">The expression tables of both faces (${exprCount[0]} on dot eyes, ${exprCount[1]} on big eyes: the twenty shared names, plus <code>alert</code> on big eyes, which its tray icon uses). Bare head, desk skin.</p>
  ${FACES.map((fc, i) => `<div class="stage"><h3>${FACE_NAME[fc]}</h3><div class="grid ex">${ex[i].map(([e, n]) => fig(n, 112, e)).join('')}</div></div>`).join('')}
</section>

<section>
  <h2>Outfits</h2>
  <p class="sub">The five outfits, each in its suggested skin: neutral with dot eyes and the bare head, waving with big eyes and noodle hair, and the head with the bow (under the beanie the bow moves to the brim, under the chef's hat it peeks out; noodle hair hides under both).</p>
  <div class="stage"><div class="row">${outf.map(o => fig(o.dots, 120, o.o) + fig(o.eyes, 120, o.o + ' · wave') + fig(o.head, 76, 'head')).join('<span style="width:14px"></span>')}</div></div>
</section>

<section>
  <h2>Skins</h2>
  <p class="sub">The five pasta flavours, on alternating faces and tops, with the head.</p>
  <div class="stage"><div class="row">${sk.map(s => fig(s.fig, 130, N.SKINS[s.s].name) + fig(s.head, 80, s.s)).join('<span style="width:14px"></span>')}</div></div>
</section>

<section>
  <h2>Small sizes</h2>
  <p class="sub">librsvg's own pixels at 1:1 (rendered through GdkPixbuf, as GNOME Shell loads them). Figures at 104 and 48 px tall in <code>lod: 'small'</code>, wearing the bow. The tray icons at 24 and 16 px (and 48 for a closer look) are always the bare head: this row was asked for with noodle hair and still shows none.</p>
  ${FACES.map((fc, i) => `<div class="stage"><h3>${FACE_NAME[fc]}</h3><div class="small">
    <div class="lab">104 · 48 px</div><div class="bar">${sm[i].map(c => `<figure data-nozoom><div class="row" style="gap:6px"><img src="${Pg(c.a)}" class="px" alt="${c.p} 104"><img src="${Pg(c.b)}" class="px" alt="${c.p} 48"></div><figcaption>${c.p}</figcaption></figure>`).join('')}</div>
    <div class="lab">tray 24 · 16 · 48</div><div class="bar">${tray[i].map(c => `<figure data-nozoom><div class="row" style="gap:6px;align-items:flex-end"><img src="${Pg(c.a)}" width="24" height="24" alt="${c.s} 24"><img src="${Pg(c.b)}" width="16" height="16" alt="${c.s} 16"><img src="${Pg(c.z)}" width="48" height="48" alt="${c.s} 48"></div><figcaption>${c.s}</figcaption></figure>`).join('')}</div>
  </div></div>`).join('')}
</section>
<script src="zoom.js" defer></script>
</body>
</html>
`;
fs.writeFileSync(path.join(here, '..', 'noodle.html'), html);

const kb = Object.values(sizes).map(v => v / 1024);
console.log(`noodle/sheet: ${kb.length} SVGs, ${Math.min(...kb).toFixed(1)} to ${Math.max(...kb).toFixed(1)} KB; ${pngs.length} PNGs`);
console.log(rsvg.trim().split('\n').slice(-2).join('\n'));
console.log(hits.length ? 'static check HITS:\n  ' + hits.join('\n  ') : 'static check: no script, filter, style, CSS, animation, blend modes, images or external refs');
if (failures.length) { console.log('FAILED:\n  ' + failures.join('\n  ')); process.exitCode = 1; }
