const R = require('../rig.js'), fs = require('fs');
const L = [[-30,-20],[0,-30],[30,-20],[-30,0],[0,0],[30,0],[-30,20],[0,30],[30,20]];
const ex = process.argv[2] || 'neutral', px = +process.argv[3] || 100;
let s = ''; L.forEach((l, i) => { s += R.renderHead(ex, 'desk', {idp: 'g' + i + '_', look: l, turn: +process.argv[4] || 0}).replace('<svg ', `<svg x="${(i % 3) * 56}" y="${Math.floor(i / 3) * 60}" width="56" height="60" `); });
fs.writeFileSync('scratch/gaze.svg', `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 168 180" width="168" height="180"><rect width="168" height="180" fill="#3a2846"/>${s}</svg>`);
