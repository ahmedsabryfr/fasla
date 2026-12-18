// node contact.js <rigdir> <outdir> [outfit] -> one svg per pose
const fs=require('fs'),path=require('path');
const [,, rigdir, out, outfit='desk']=process.argv;
const R=require(path.resolve(rigdir,'rig.js'));
fs.mkdirSync(out,{recursive:true});
for (const p of Object.keys(R.POSES)) for (const s of ['L','R']) {
  try { fs.writeFileSync(path.join(out,`${p}-${s}.svg`), R.render(p, outfit, {side:s, idp:'c'})); } catch(e){ console.error(p,e.message); }
}
