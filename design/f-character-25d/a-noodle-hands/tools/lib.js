// node tools/lib.js out.svg <cols> name[:view[:turn[:pitch]]],...   one row of big hands for a close look
const R = require('../rig.js'), fs = require('fs');
const items = process.argv[4].split(','), cols = +process.argv[3] || items.length, cell = 60;
let s = '';
items.forEach((it, i) => {
  const [n, view, turn, pitch] = it.split(':'), b = R.Hands.SHAPES[n] || {};
  const hand = {hand: n, view: view || b.view || 'back', turn: turn === undefined ? (b.turn || 0) : +turn, pitch: +pitch || 0};
  s += R.renderHand(hand, {idp: `c${i}_`}).replace('<svg ', `<svg x="${(i % cols) * cell}" y="${Math.floor(i / cols) * cell}" width="${cell}" height="${cell}" `);
});
const W = cols * cell, H = Math.ceil(items.length / cols) * cell;
fs.writeFileSync(process.argv[2], `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}"><rect width="${W}" height="${H}" fill="#3a2846"/>${s}</svg>`);
