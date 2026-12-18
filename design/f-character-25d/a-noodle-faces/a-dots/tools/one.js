// node tools/one.js <pose> <outfit> <L|R> <out.svg> [json patch: {"arms":[{...},{...}], ...top-level fields}]
const R = require('../rig.js'), fs = require('fs');
const [pose, outfit, side, out, patch] = process.argv.slice(2);
let p = JSON.parse(JSON.stringify(R.POSES[pose]));
if (patch) { const q = JSON.parse(patch); (q.arms || []).forEach((a, i) => { if (a === null) p.arms.splice(i, 1, null); else Object.assign(p.arms[i], a); }); p.arms = p.arms.filter(Boolean); delete q.arms; Object.assign(p, q); }
fs.writeFileSync(out, R.render(p, outfit, {side, idp: 'n_'}));
