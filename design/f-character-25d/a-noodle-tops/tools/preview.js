// node tools/preview.js <style> [more styles...]
//   -> scratch/<style>.svg and scratch/<style>.png: one contact sheet per head-top option, through librsvg.
//   Rows: big heads (both faces, plus turned), the six mood expressions on both faces, figures (hand near the head,
//   turned, mirrored), hats / hood, the five flavours, and the small sizes (96 / 48 figure, 24 / 16 tray).
// Writes only inside a-noodle-tops/scratch/.
const fs = require('fs'), path = require('path'), cp = require('child_process');
const root = path.join(__dirname, '..');
const A = require(path.join(root, 'a-dots/rig.js')), B = require(path.join(root, 'b-eyes/rig.js'));
const out = path.join(root, 'scratch'); fs.mkdirSync(out, {recursive: true});
const MOODS = ['neutral', 'celebrate', 'slump', 'panic', 'sleepy', 'proud'];
let n = 0;
const strip = s => s.replace(/^<svg[^>]*viewBox="([^"]+)"[^>]*>/, '').replace(/<\/svg>$/, '');
const vbOf = s => s.match(/viewBox="([^"]+)"/)[1];
// place an svg string at x,y with width w (height from its viewBox)
function place(svg, x, y, w, h) {
  const vb = vbOf(svg).split(/\s+/).map(Number); h = h || w * vb[3] / vb[2];
  return {s: `<svg x="${x}" y="${y}" width="${w}" height="${h.toFixed(1)}" viewBox="${vb.join(' ')}" overflow="hidden">${strip(svg)}</svg>`, h};
}
const label = (x, y, t, sz = 13) => `<text x="${x}" y="${y}" font-family="sans-serif" font-size="${sz}" fill="#f3e3d3">${t}</text>`;
const id = () => 'p' + (n++).toString(36) + '_';
const outfit = (base, style, R, extra = {}) => ({...R.OUTFITS[base], hair: {...(R.OUTFITS[base].hair || {}), style, ...extra}});

function sheet(style) {
  const parts = []; let y = 10;
  const row = (title, items, w, gap = 6) => {
    parts.push(label(10, y + 14, title)); y += 20;
    let x = 10, hmax = 0;
    for (const it of items) { const p = place(it.svg, x, y, it.w || w); parts.push(p.s); if (it.t) parts.push(label(x + 2, y + p.h + 12, it.t, 11)); x += (it.w || w) + gap; hmax = Math.max(hmax, p.h); }
    y += hmax + 22;
  };
  const desk = R => outfit('desk', style, R);
  row(`${style}: big heads, a-dots / b-eyes, front and turned`, [
    {svg: A.renderHead('neutral', desk(A), {idp: id()}), t: 'A'}, {svg: B.renderHead('neutral', desk(B), {idp: id()}), t: 'B'},
    {svg: A.renderHead('neutral', desk(A), {idp: id(), turn: -.6}), t: 'A turn -.6'}, {svg: B.renderHead('neutral', desk(B), {idp: id(), turn: .6}), t: 'B turn .6'},
    {svg: A.renderHead('neutral', desk(A), {idp: id(), mirrored: true, turn: .3}), t: 'A mirrored'}, {svg: B.renderHead('neutral', desk(B), {idp: id(), pitch: .4}), t: 'B pitch .4'},
    {svg: B.renderHead('neutral', desk(B), {idp: id(), tilt: 25}), t: 'B tilt 25'},
  ], 220);
  row('moods, a-dots: ' + MOODS.join(' / '), MOODS.map(e => ({svg: A.renderHead(e, desk(A), {idp: id()}), t: e})), 200);
  row('moods, b-eyes', MOODS.map(e => ({svg: B.renderHead(e, desk(B), {idp: id()}), t: e})), 200);
  const fig = (R, p, side, o) => R.render(p, o || desk(R), {idp: id(), side});
  row('figures: neck (hand at temple), look (visor), reach, late (panic), slump, brk R, neutral R (B)', [
    {svg: fig(A, 'neck', 'L'), t: 'A neck'}, {svg: fig(B, 'look', 'L'), t: 'B look'}, {svg: fig(A, 'reach', 'L'), t: 'A reach'},
    {svg: fig(B, 'late', 'L'), t: 'B late'}, {svg: fig(A, 'slump', 'L'), t: 'A slump'}, {svg: fig(B, 'brk', 'R'), t: 'B brk R'}, {svg: fig(B, 'neutral', 'R'), t: 'B neutral R'},
  ], 200);
  const hat = (R, k, e) => R.renderHead(e || 'neutral', {...R.OUTFITS[k], hair: {...R.OUTFITS[k].hair, under: style}}, {idp: id()});
  const hood = (R, e) => R.renderHead(e || 'neutral', {...R.OUTFITS.hoodie, hair: {style}}, {idp: id()});
  row('hats and hood: beanie, chef, hood (A, B)', [
    {svg: hat(A, 'hoodie'), t: 'A beanie'}, {svg: hat(B, 'hoodie', 'panic'), t: 'B beanie panic'}, {svg: hat(A, 'knit'), t: 'A chef'}, {svg: hat(B, 'knit'), t: 'B chef'},
    {svg: hood(A), t: 'A hood'}, {svg: hood(B, 'celebrate'), t: 'B hood celebrate'},
  ], 190);
  row('flavours: egg spinach ink tomato wheat', ['egg', 'spinach', 'ink', 'tomato', 'wheat'].map((sk, i) => {
    const R = i % 2 ? B : A; return {svg: R.renderHead('neutral', {...R.OUTFITS.desk, skin: sk, hair: {style}}, {idp: id()}), t: sk};
  }), 160);
  // small sizes
  parts.push(label(10, y + 14, 'small: figure at 96 and 48 (A, B, lod small); head at 48; tray 24 and 16 (fresh, slump, late, brk; A then B)')); y += 22;
  let x = 10;
  for (const R of [A, B]) {
    for (const h of [96, 48]) { const s = R.render('neutral', desk(R), {idp: id(), lod: 'small'}); const vb = vbOf(s).split(' ').map(Number); const w = h * vb[2] / vb[3]; parts.push(place(s, x, y, w, h).s); x += w + 8; }
    parts.push(place(R.renderHead('neutral', desk(R), {idp: id()}), x, y, 45, 48).s); x += 52;
    for (const st of ['fresh', 'slump', 'late', 'brk']) for (const px of [24, 16]) { parts.push(`<rect x="${x - 2}" y="${y - 2}" width="${px + 4}" height="${px + 4}" fill="#0d090c"/>` + place(R.renderTray(st, desk(R), {idp: id()}), x, y, px, px).s); x += px + 8; }
    x += 20;
  }
  y += 110;
  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="1600" height="${y}" viewBox="0 0 1600 ${y}"><rect width="1600" height="${y}" fill="#2a1626"/>${parts.join('')}</svg>`;
}

const styles = process.argv.slice(2);
if (!styles.length) { console.log('usage: node tools/preview.js <style>...; styles:', A.Tops().list().map(o => o.key).join(' ')); process.exit(1); }
for (const st of styles) {
  if (!A.Tops().has(st)) { console.log('no such style', st, A.Tops().errors); process.exitCode = 1; continue; }
  const svg = sheet(st), f = path.join(out, st + '.svg'), png = path.join(out, st + '.png');
  fs.writeFileSync(f, svg);
  cp.execFileSync('python3', ['-c', `import gi
gi.require_version('GdkPixbuf', '2.0')
from gi.repository import GdkPixbuf
pb = GdkPixbuf.Pixbuf.new_from_file(${JSON.stringify(f)}); pb.savev(${JSON.stringify(png)}, 'png', [], [])`]);
  console.log(png);
}
const errs = A.Tops().errors; if (Object.keys(errs).length) console.log('tops load errors:', errs);
