// node build.js  ->  svg/*.svg (sample output of render(), what GNOME would cache) and before/*.svg (round one, same poses)
// Writes only inside this folder.
const fs = require('fs'), path = require('path');
const here = __dirname, R = require('./rig.js');
const out = path.join(here, 'svg'), before = path.join(here, 'before');
fs.mkdirSync(out, {recursive: true}); fs.mkdirSync(before, {recursive: true});
const jobs = [
  ['neutral', 'desk'], ['neutral', 'desk', {blink: true}, 'neutral-blink'], ['neutral', 'plain'], ['neutral', 'hoodie'], ['neutral', 'knit'], ['neutral', 'rain'], ['neutral', 'dungas'],
  ['wrist', 'desk'], ['wrist', 'desk', {side: 'R'}, 'wrist-R'], ['shoulder', 'hoodie'], ['shoulder', 'hoodie', {side: 'R'}, 'shoulder-R'],
  ['neck', 'knit'], ['reach', 'rain'], ['side', 'dungas'], ['slump', 'desk'], ['late', 'desk'], ['held', 'desk'], ['seated', 'desk'], ['look', 'knit'],
];
const sizes = {};
for (const [p, o, opts = {}, name] of jobs) {
  const svg = R.render(p, o, {...opts, idp: 'a'});
  const file = `${name || p}-${o}.svg`;
  fs.writeFileSync(path.join(out, file), svg); sizes[file] = svg.length;
}
for (const st of ['fresh', 'slump', 'due', 'late', 'held', 'brk']) { const svg = R.renderTray(st, 'desk', {idp: 't'}); fs.writeFileSync(path.join(out, `tray-${st}.svg`), svg); sizes[`tray-${st}.svg`] = svg.length; }
fs.writeFileSync(path.join(out, 'sizes.json'), JSON.stringify(sizes, null, 1));

// round one, rendered by its own rig (read from the round one sheet, not modified) for the before / after strip
const src = fs.readFileSync(path.join(here, '../../d-character/01-hose.html'), 'utf8');
const code = src.slice(src.indexOf('// ============================================================ the rig'), src.indexOf('// ============================================================ fill the sheet'));
const old = new Function(code + '; return {render, renderTiny};')();
const map = {neutral: ['neutral', 'desk'], wrist: ['wrist', 'desk'], shoulder: ['shoulder', 'hoodie'], fresh: ['fresh', 'desk'], slump: ['slump', 'desk'], reach: ['reach', 'knit'], late: ['late', 'desk']};
for (const [k, [p, o]] of Object.entries(map)) fs.writeFileSync(path.join(before, `${k}.svg`), old.render(p, o));
for (const st of ['upright', 'slump', 'question', 'knot', 'held', 'stretch']) fs.writeFileSync(path.join(before, `tray-${st}.svg`), old.renderTiny(st, 'desk'));
console.log('ok', Object.keys(sizes).length, 'svgs; sizes', Object.entries(sizes).map(([k, v]) => k + ' ' + (v / 1024).toFixed(1) + 'K').join(', '));
