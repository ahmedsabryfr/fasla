const R = require('../../../a-noodle-hands/rig.js'), fs = require('fs');
const ps = ['neutral','fresh','slump','due','late','held','brk','shoulder','look','neck'];
let s = '';
ps.forEach((p, i) => { const h = R.POSES[p].head; s += R.render(p, 'desk', {idp: 'a'+i+'_', viewBox: `${h[0]-32} ${h[1]-36} 64 64`, noGround: true}).replace('<svg ', `<svg x="${(i%5)*64}" y="${Math.floor(i/5)*64}" width="64" height="64" `); });
fs.writeFileSync(__dirname + '/today.svg', `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 320 128" width="320" height="128"><rect width="320" height="128" fill="#3a2846"/>${s}</svg>`);
