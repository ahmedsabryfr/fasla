// node tools/crops.js pose-outfit pose-outfit ... -> zoom.py specs: one crop per hand (L side files)
const R = require('../rig.js');
const out = [];
for (const spec of process.argv.slice(2)) {
  const [pose, outfit] = spec.split('-'), p = R.POSES[pose];
  for (const a of p.arms) { if (!a.h[0] && !a.h[1]) continue; const d = [Math.cos((a.rot || 0) * Math.PI / 180) * 10, Math.sin((a.rot || 0) * Math.PI / 180) * 10];
    out.push(`${pose}-L-${outfit}:${Math.round(a.h[0] + d[0] - 28)},${Math.round(a.h[1] + d[1] - 28)},56,56`); }
}
console.log(out.join(' '));
