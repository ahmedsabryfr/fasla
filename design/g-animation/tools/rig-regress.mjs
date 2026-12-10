#!/usr/bin/env node
/* Rig regression check: every static drawing the rig makes, as strings, compared between two copies of the rig.

     node design/g-animation/tools/rig-regress.mjs <rigA/index.js> [<rigB/index.js>]

   Renders every registry pose x both faces x the three head tops x both sides (and the small LOD), every expression of
   each face through renderHead (both sides), every tray state, and the pose sheet's outfits on the neutral pose.
   With one rig: prints a hash of all of it. With two: compares string by string and lists every difference (exit 1). */
import crypto from 'node:crypto';
import path from 'node:path';

async function drawings(entry) {
  const N = await import(path.resolve(entry));
  const out = new Map();
  for (const pose of Object.keys(N.POSES)) for (const face of Object.keys(N.FACES)) for (const top of ['bare', 'bow', 'strands']) for (const side of ['L', 'R']) {
    out.set(`pose ${pose} ${face} ${top} ${side}`, N.render(pose, {face, top, outfit: 'desk'}, {side}));
    out.set(`pose ${pose} ${face} ${top} ${side} small`, N.render(pose, {face, top, outfit: 'desk'}, {side, lod: 'small'}));
  }
  for (const face of Object.keys(N.FACES)) for (const ex of Object.keys(N.EXPRESSIONS[face])) for (const top of ['bare', 'bow', 'strands']) for (const mirror of [false, true]) {
    out.set(`head ${face} ${ex} ${top} ${mirror}`, N.renderHead(ex, {face, top}, {mirror}));
    out.set(`head ${face} ${ex} ${top} ${mirror} blink.5`, N.renderHead(ex, {face, top}, {mirror, blink: .5}));
  }
  for (const face of Object.keys(N.FACES)) for (const s of N.TRAY_STATES) out.set(`tray ${face} ${s}`, N.renderTray(s, {face}));
  for (const outfit of Object.keys(N.OUTFITS)) for (const face of Object.keys(N.FACES)) out.set(`outfit ${outfit} ${face}`, N.render('neutral', {face, outfit}));
  return out;
}
const [a, b] = process.argv.slice(2);
const A = await drawings(a);
const hash = m => { const h = crypto.createHash('sha256'); for (const [k, v] of m) h.update(k + '\0' + v + '\0'); return h.digest('hex').slice(0, 16); };
if (!b) { console.log(`${A.size} drawings, hash ${hash(A)}`); process.exit(0); }
const B = await drawings(b);
const diff = [...A.keys()].filter(k => A.get(k) !== B.get(k));
console.log(`${A.size} drawings (A ${hash(A)}, B ${hash(B)}): ${diff.length ? diff.length + ' differ' : 'all identical'}`);
for (const k of diff.slice(0, 40)) console.log('  differs:', k);
process.exit(diff.length ? 1 : 0);
