// node scratch/heads.js <dir> [json opts] [names,...]  -> <dir>/<i>-<name>.svg
const R = require('../rig.js'), fs = require('fs'), path = require('path');
const dir = process.argv[2], opts = JSON.parse(process.argv[3] || '{}');
const names = process.argv[4] ? process.argv[4].split(',') : Object.keys(R.EXPRESSIONS);
fs.mkdirSync(dir, {recursive: true}); for (const n of fs.readdirSync(dir)) fs.unlinkSync(path.join(dir, n));
names.forEach((n, i) => fs.writeFileSync(path.join(dir, String(i).padStart(2, '0') + '-' + n + '.svg'), R.renderHead(n, opts.outfit || 'desk', {idp: 'h_', ...opts})));
