// node tools/grid.js out.svg <cols> <cell viewBox "x y w h" or -> full> spec spec ...
// spec = pose:outfit[:mode[:side[:rig]]]   rig = 'old' renders with ../a-noodle-hands/rig.js (the current sheet's rig)
// One composite SVG on the stage colour, for a close look through librsvg (tools/png.py).
const fs = require('fs');
const R = require('../rig.js'), OLD = require('../../a-noodle-hands/rig.js');
const [out, colsS, vbS, ...specs] = process.argv.slice(2);
const cols = +colsS, vb = vbS === '-' ? null : vbS.split(/[ ,]+/).map(Number);
const cw = vb ? vb[2] : 200, ch = vb ? vb[3] : 262;
let s = '';
specs.forEach((sp, i) => {
  const [pose, outfit, mode, side, rig] = sp.split(':');
  const X = (i % cols) * (cw + 4), Y = Math.floor(i / cols) * (ch + 4);
  let svg;
  try {
    const o = {idp: `g${i}_`, side: side || 'L', noGround: !!vb, ...(vb ? {viewBox: vb.join(' ')} : {})};
    svg = rig === 'old' || mode === 'old' ? OLD.render(pose, outfit, o) : R.render(pose, outfit, {...o, body: mode || undefined});
  } catch (e) { svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><text y="5" font-size="1" fill="red">${String(e.message).replace(/[<&]/g, '')}</text></svg>`; console.error(sp, e.stack); }
  s += svg.replace('<svg ', `<svg x="${X}" y="${Y}" width="${cw}" height="${ch}" `);
});
const Wd = cols * (cw + 4), Hd = Math.ceil(specs.length / cols) * (ch + 4);
fs.writeFileSync(out, `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 ${Wd} ${Hd}" width="${Wd}" height="${Hd}"><rect width="${Wd}" height="${Hd}" fill="#3a2846"/>${s}</svg>`);
console.log(Wd, Hd);
