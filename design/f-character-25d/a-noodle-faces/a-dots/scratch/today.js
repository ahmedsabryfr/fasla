const R = require('../../../a-noodle-hands/rig.js'), fs=require('fs');
const poses=['neutral','fresh','slump','due','late','held','brk','wrist','neck','look'];
let s='';poses.forEach((p,i)=>{const P=R.POSES[p];const svg=R.render(p,'desk',{idp:'x'+i+'_',viewBox:`${P.head[0]-32} ${P.head[1]-36} 64 64`});s+=svg.replace('<svg ',`<svg x="${(i%5)*64}" y="${Math.floor(i/5)*64}" width="64" height="64" `);});
fs.writeFileSync('scratch/today.svg',`<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 320 128" width="320" height="128"><rect width="320" height="128" fill="#3a2846"/>${s}</svg>`);
