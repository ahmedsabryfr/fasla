// node tools/heads.js out.png <cols> <cellpx> expr[@outfit][#json-opts] ...   (or "ALL[#opts]")  -> a labelled grid PNG via librsvg
const R = require('../rig.js'), fs = require('fs'), path = require('path'), {execFileSync} = require('child_process');
const [out, cols0, cell0, ...specs0] = process.argv.slice(2);
const cols = +cols0 || 5, cell = +cell0 || 240;
let specs = [];
for (const s of specs0) if (s.startsWith('ALL')) specs.push(...Object.keys(R.EXPRESSIONS).map(n => n + s.slice(3))); else specs.push(s);
let svg = '', i = 0;
for (const sp of specs) {
  const [a, oj] = sp.split('#'), [ex, outfit] = a.split('@'), opts = oj ? JSON.parse(oj) : {};
  const e = ex.includes('>') ? (() => { const [x, y, t] = ex.split('>'); return R.blendExpr(x, y, +t); })() : ex;
  const h = R.renderHead(e, outfit || 'desk', {idp: 'g' + i + '_', ...opts});
  const x = (i % cols) * cell, y = Math.floor(i / cols) * (cell * 60 / 56 + 16);
  svg += `<text x="${x + 6}" y="${y + 13}" font-family="sans-serif" font-size="12" fill="#fff">${sp.replace(/[<>&"]/g, '')}</text>` + h.replace('<svg ', `<svg x="${x}" y="${y + 16}" width="${cell}" height="${cell * 60 / 56}" `);
  i++;
}
const W = cols * cell, H = Math.ceil(i / cols) * (cell * 60 / 56 + 16);
const tmp = out.replace(/\.png$/, '.svg');
fs.writeFileSync(tmp, `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}"><rect width="${W}" height="${H}" fill="#3a2846"/>${svg}</svg>`);
execFileSync('python3', [path.join(__dirname, 'png.py'), tmp, out, String(W)]);
