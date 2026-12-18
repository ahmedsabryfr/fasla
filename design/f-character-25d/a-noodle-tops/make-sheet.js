// node make-sheet.js  ->  ../a-noodle-tops.html
// Run after `node build-tops.js && python3 rsvg_tops.py`. Big drawings use svg/ (vector), the small-size checks and the
// silhouettes use png/ (librsvg's own pixels, shown at 1:1). The verdicts and notes live in notes.js.
// Writes only ../a-noodle-tops.html.
const fs = require('fs'), path = require('path');
const here = __dirname;
const A = require('./a-dots/rig.js');
const N = require('./notes.js');
const LIST = A.Tops().list();
const kept = N.ORDER.filter(k => LIST.some(o => o.key === k));
const dropped = Object.keys(N.REJECTED).filter(k => LIST.some(o => o.key === k));
const meta = k => LIST.find(o => o.key === k);
const D = 'a-noodle-tops/';
const sv = n => `${D}svg/${n}.svg`, pg = n => `${D}png/${n}.png`;
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
const img = (src, w, alt, cls = '') => `<img src="${src}" width="${w}" alt="${esc(alt)}"${cls ? ` class="${cls}"` : ''} loading="lazy">`;
const fig = (src, w, cap, cls) => `<figure>${img(src, w, cap, cls)}<figcaption>${esc(cap)}</figcaption></figure>`;
const exists = n => fs.existsSync(path.join(here, n));
const name = k => (N.NAMES[k] || meta(k).name);
const badge = k => k === N.DEFAULT ? '<b class="pill def">Default</b>' : N.SHORTLIST.includes(k) ? '<b class="pill short">Shortlist</b>' : N.SET.includes(k) ? '<b class="pill set">In the set</b>' : k === 'curl' ? '<b class="pill was">Today</b>' : '';
const MOODS = [['neutral', 'neutral'], ['celebrate', 'happy'], ['slump', 'slump'], ['panic', 'panic'], ['sleepy', 'sleepy'], ['proud', 'proud']];
const POSES = [['neck', 'neck stretch, hand at the temple (A)'], ['look', 'look far, visor hand, turned (B)'], ['late', 'late, hands on head (B)'], ['reach', 'reach up (A)'], ['brk', 'on break, mirrored (A)'], ['slump', 'slump, mirrored (B)']];
const TRAY = ['fresh', 'slump', 'late', 'brk'];
const SKINS = ['egg', 'spinach', 'ink', 'tomato', 'wheat'];
const sizes = JSON.parse(fs.readFileSync(path.join(here, 'svg/sizes.json'), 'utf8'));
const rep = JSON.parse(fs.readFileSync(path.join(here, 'png/report.json'), 'utf8'));
const nFiles = Object.keys(rep.files).length, nErr = Object.values(rep.files).filter(v => v.error).length;

const rowHead = k => `<div class="rh"><h3>${esc(name(k))}</h3>${badge(k)}<p>${esc(N.LINES[k] || meta(k).line)}</p></div>`;

// ---------------------------------------------------------------- 1 the line-up
const lineup = kept.map(k => `<div class="opt${k === N.DEFAULT ? ' is-def' : ''}">
  <div class="pair">${img(sv(`head-${k}-A`), 150, name(k) + ', dot eyes')}${img(sv(`head-${k}-B`), 150, name(k) + ', big eyes')}</div>
  <div class="cap"><div class="nm">${esc(name(k))} ${badge(k)}</div><span>${esc(N.LINES[k] || meta(k).line)}</span></div></div>`).join('');

// ---------------------------------------------------------------- 2 mood
const moodRows = kept.map(k => `<div class="mrow">${rowHead(k)}
  <div class="mgrid">${['A', 'B'].map(v => MOODS.map(([e, l]) => fig(sv(`head-${k}-${v}-${e}`), 96, `${v === 'A' ? 'dots' : 'eyes'} · ${l}`)).join('')).join('')}</div>
  <p class="verdict"><b>Mood:</b> ${N.MOOD[k] || ''}</p></div>`).join('');

// ---------------------------------------------------------------- 3 figures and turns
const figRows = kept.map(k => `<div class="mrow">${rowHead(k)}
  <div class="fgrid">${POSES.map(([p, l]) => fig(sv(`fig-${k}-${p}`), 124, l)).join('')}
  ${fig(sv(`head-${k}-A-tq`), 96, 'turned .6 (A)')}${fig(sv(`head-${k}-B-tq`), 96, 'turned -.6 (B)')}${fig(sv(`head-${k}-B-tilt`), 96, 'tilted, nodded (B)')}</div>
  <p class="verdict"><b>Hands and turns:</b> ${N.HANDS[k] || ''}</p></div>`).join('');

// ---------------------------------------------------------------- 4 silhouette and small sizes
const smallRows = kept.map(k => `<div class="srow">${rowHead(k)}
  <div class="sil">${img(pg(`sil-${k}-A`), 112, name(k) + ' silhouette', 'px1')}<span>head</span></div>
  <div class="sil">${img(pg(`sil-${k}-A@24`), 24, name(k) + ' tray silhouette', 'px1 nz')}<span>24</span></div>
  <div class="bar">${['A', 'B'].map(v => `<div class="cell"><div class="ones">
      <img src="${pg(`sm-${k}-${v}@96`)}" alt="96 px" class="px1" data-nozoom><img src="${pg(`sm-${k}-${v}@48`)}" alt="48 px" class="px1" data-nozoom>
      ${TRAY.map(s => `<img src="${pg(`tray-${k}-${v}-${s}@24`)}" width="24" height="24" alt="${s} 24" data-nozoom>`).join('')}
      ${TRAY.map(s => `<img src="${pg(`tray-${k}-${v}-${s}@16`)}" width="16" height="16" alt="${s} 16" data-nozoom>`).join('')}
    </div><span>${v === 'A' ? 'dots' : 'eyes'}: 96 · 48 · tray 24 (fresh, slump, late, break) · 16</span></div>`).join('')}</div>
  <div class="zoomed">${TRAY.map(s => img(pg(`tray-${k}-B-${s}@48`), 64, `${name(k)} tray ${s}, eyes, 48 px`)).join('')}</div>
  <p class="verdict"><b>Silhouette and small:</b> ${N.SMALL[k] || ''}</p></div>`).join('');

// ---------------------------------------------------------------- 5 hats, hood, flavours
const hatRows = kept.map(k => `<div class="mrow">${rowHead(k)}
  <div class="hgrid">${fig(sv(`hat-${k}-A-beanie`), 110, 'beanie (A)')}${fig(sv(`hat-${k}-B-beanie`), 110, 'beanie, panic (B)')}${fig(sv(`hat-${k}-A-chef`), 110, 'chef hat (A)')}${fig(sv(`hat-${k}-B-chef`), 110, 'chef hat (B)')}${fig(sv(`hat-${k}-A-hood`), 110, 'hood up (A)')}${fig(sv(`hat-${k}-B-hood`), 110, 'hood up, slump (B)')}
  <i class="gap"></i>${SKINS.map(s => fig(sv(`flav-${k}-${s}`), 84, s)).join('')}</div>
  <p class="verdict"><b>Hats, hood, flavours:</b> ${N.HATS[k] || ''}</p></div>`).join('');

// ---------------------------------------------------------------- dropped
const dropRows = dropped.map(k => `<div class="drop"><div class="pair">${img(sv(`head-${k}-A`), 120, name(k))}${img(sv(`head-${k}-B-panic`), 120, name(k) + ' panic')}${img(pg(`tray-${k}-B-fresh@48`), 48, name(k) + ' tray', '')}</div>
  <div><h3>${esc(name(k))}</h3><p class="sm">${esc(N.LINES[k] || meta(k).line)}</p><p>${N.REJECTED[k]}</p></div></div>`).join('');

const costRows = kept.map(k => { const c = sizes.cost[`${k}-A`] || {}, d = sizes.cost[`${k}-B`] || {}; return `<tr><td>${esc(name(k))}</td><td>${c.head}</td><td>${d.head}</td><td>${c.figure}</td></tr>`; }).join('');

const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=1600">
<title>Noodle: what's on top</title>
<link rel="icon" href="data:,">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Fredoka:wght@400;500;600;700&family=Nunito:wght@500;600;700;800;900&family=JetBrains+Mono:wght@400;500&display=swap">
<link rel="stylesheet" href="../theme.css">
<style>
:root { --c-stage-ink: #fff2e0; --c-stage-muted: #d4b3bf; --c-topbar: #0d090c; --c-def: #7ef0c4; --c-short: #ffd54a; --c-set: #c792ea; }
* { box-sizing: border-box; margin: 0; padding: 0; }
html, body { margin: 0; background: var(--c-canvas); color: var(--c-ink); font-family: "Nunito", system-ui, sans-serif; -webkit-font-smoothing: antialiased; }
body { width: 1600px; padding: 48px 56px 72px; }
.kicker { font-family: "Fredoka", sans-serif; font-weight: 500; font-size: 12.5px; letter-spacing: 1.4px; text-transform: uppercase; color: var(--c-muted); }
code { font-family: ui-monospace, "JetBrains Mono", monospace; font-size: .9em; }
.sheet-head { display: flex; align-items: flex-end; justify-content: space-between; gap: 40px; margin-bottom: 26px; }
.sheet-head h1 { font-family: "Fredoka", sans-serif; font-weight: 600; font-size: 44px; line-height: 1; letter-spacing: -.6px; margin-top: 8px; }
.sheet-head p { max-width: 780px; font-size: 16px; line-height: 1.5; color: var(--c-muted); font-weight: 600; margin-top: 10px; }
.bet { max-width: 560px; padding: 16px 20px; border-radius: 14px; background: var(--c-surface); box-shadow: inset 0 0 0 1px var(--c-line); font-size: 14.5px; line-height: 1.5; font-weight: 600; }
.bet b { display: block; font-family: "Fredoka", sans-serif; font-weight: 600; font-size: 13px; letter-spacing: 1.2px; text-transform: uppercase; color: var(--c-accent); margin-bottom: 4px; }
section { margin-top: 54px; }
section > h2 { font-family: "Fredoka", sans-serif; font-weight: 600; font-size: 24px; margin-bottom: 4px; }
section > .sub { font-size: 14px; color: var(--c-muted); font-weight: 600; margin-bottom: 16px; max-width: 1150px; line-height: 1.5; }
.stage { background: radial-gradient(700px 420px at 80% 10%, rgba(255,150,90,.16), transparent 60%), linear-gradient(160deg, #3a1a30, #261322 60%, #1d0f1a); color: var(--c-stage-ink); border-radius: 18px; padding: 18px 20px; }
img { display: block; }
figure { display: flex; flex-direction: column; align-items: center; }
figcaption { font-family: "Fredoka", sans-serif; font-size: 10.5px; letter-spacing: .8px; text-transform: uppercase; color: var(--c-stage-muted); margin-top: 2px; text-align: center; max-width: 150px; line-height: 1.25; }
.pill { font-family: "Fredoka", sans-serif; font-weight: 600; font-size: 10.5px; letter-spacing: 1px; text-transform: uppercase; padding: 2px 8px; border-radius: 99px; color: #1d0f1a; vertical-align: 2px; white-space: nowrap; }
.pill.def { background: var(--c-def); } .pill.short { background: var(--c-short); } .pill.set { background: var(--c-set); } .pill.was { background: #d4b3bf; }
.lineup { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 14px; }
.opt { border-radius: 18px; padding: 12px 10px 4px; background: linear-gradient(160deg, #3a1a30, #261322 60%, #1d0f1a); color: var(--c-stage-ink); }
.opt.is-def { box-shadow: 0 0 0 3px var(--c-def); }
.pair { display: flex; justify-content: center; gap: 0; }
.pair img { margin: -6px -8px -10px; }
.cap { padding: 10px 8px 12px; }
.cap .nm { font-family: "Fredoka", sans-serif; font-weight: 600; font-size: 17px; }
.cap span { display: block; font-weight: 600; color: var(--c-stage-muted); font-size: 13px; line-height: 1.4; margin-top: 3px; }
.mrow, .srow { display: grid; grid-template-columns: 200px 1fr; gap: 6px 18px; padding: 14px 0; border-top: 1px solid rgba(255,255,255,.08); }
.mrow:first-child, .srow:first-child { border-top: 0; }
.rh h3 { font-family: "Fredoka", sans-serif; font-weight: 600; font-size: 17px; margin-bottom: 4px; }
.rh p { font-size: 12.5px; line-height: 1.4; color: var(--c-stage-muted); font-weight: 600; margin-top: 6px; }
.mgrid { display: grid; grid-template-columns: repeat(12, minmax(0, 1fr)); gap: 2px; }
.mgrid figure:nth-child(7) { border-left: 1px dashed rgba(255,255,255,.18); }
.fgrid { display: flex; align-items: flex-end; gap: 2px; flex-wrap: nowrap; }
.fgrid figcaption { max-width: 120px; }
.hgrid { display: flex; align-items: flex-end; gap: 6px; flex-wrap: wrap; }
.hgrid .gap { width: 18px; }
.verdict { grid-column: 2; font-size: 13.5px; line-height: 1.45; font-weight: 600; color: var(--c-stage-ink); max-width: 1150px; }
.verdict b { color: var(--c-short); font-weight: 800; }
.srow { grid-template-columns: 200px 130px 50px 1fr 290px; align-items: center; }
.srow .verdict { grid-column: 2 / -1; }
.sil { display: flex; flex-direction: column; align-items: center; gap: 4px; }
.sil span, .bar span { font-family: "Fredoka", sans-serif; font-size: 10.5px; letter-spacing: .8px; text-transform: uppercase; color: var(--c-stage-muted); }
.sil img { background: #efe6dc; border-radius: 10px; }
.sil img[width="24"] { padding: 6px; box-sizing: content-box; border-radius: 6px; }
.bar { background: var(--c-topbar); border-radius: 14px; padding: 10px 14px; display: flex; flex-direction: column; gap: 10px; }
.ones { display: flex; align-items: flex-end; gap: 10px; }
.ones img { image-rendering: auto; }
.px1 { width: auto; height: auto; }
.zoomed { display: flex; gap: 6px; background: var(--c-topbar); border-radius: 14px; padding: 8px; }
.zoomed img { image-rendering: pixelated; }
.notes { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 14px; }
.note { background: var(--c-surface); border-radius: 16px; box-shadow: inset 0 0 0 1px var(--c-line); padding: 16px 18px; font-size: 14px; line-height: 1.5; font-weight: 600; }
.note h3 { font-family: "Fredoka", sans-serif; font-weight: 600; font-size: 17px; margin-bottom: 6px; display: flex; gap: 8px; align-items: center; }
.note .hd { display: flex; justify-content: center; margin: -4px 0 6px; background: linear-gradient(160deg, #3a1a30, #261322); border-radius: 12px; }
.note ul { margin: 6px 0 0 18px; } .note li { margin: 3px 0; }
.drops { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px; }
.drop { display: grid; grid-template-columns: 300px 1fr; gap: 14px; align-items: center; background: var(--c-surface); border-radius: 16px; box-shadow: inset 0 0 0 1px var(--c-line); padding: 12px 16px; font-size: 13.5px; line-height: 1.45; font-weight: 600; }
.drop .pair { background: linear-gradient(160deg, #3a1a30, #261322); border-radius: 12px; align-items: center; padding: 4px; }
.drop .pair img { margin: -4px; }
.drop h3 { font-family: "Fredoka", sans-serif; font-weight: 600; font-size: 16px; }
.drop .sm { color: var(--c-muted); margin-bottom: 4px; }
table { border-collapse: collapse; font-size: 13.5px; font-weight: 600; }
td, th { padding: 4px 14px 4px 0; text-align: left; border-bottom: 1px solid var(--c-line); }
th { font-family: "Fredoka", sans-serif; font-weight: 600; color: var(--c-muted); }
.two { display: grid; grid-template-columns: 1fr 1fr; gap: 24px; }
</style>
</head>
<body>
<header class="sheet-head">
  <div>
    <div class="kicker">Round two · 2.5D · what sits on top of his head</div>
    <h1>Noodle: what's on top</h1>
    <p>${N.INTRO}</p>
  </div>
  <div class="bet"><b>The pick</b>${N.PICK}</div>
</header>

<section>
  <h2>The options</h2>
  <p class="sub">Each option as a big head on both faces (dot eyes left, big eyes right), with today's curl for comparison. Every one is a <code>hair</code> style in the rig, drawn by one shared module (<code>a-noodle-tops/tops/</code>) that both face rigs load, so the code is the same for both faces. Click any drawing to open it full screen.</p>
  <div class="lineup">${lineup}</div>
</section>

<section>
  <h2>Does it carry the mood?</h2>
  <p class="sub">Neutral, happy, slump, panic, sleepy and proud, on the dot-eye face (left six) and the big-eye face (right six). The expression drives the top through the same three numbers for every option: perk (wilted to perky), fright (sprung straight) and effort.</p>
  <div class="stage">${moodRows}</div>
</section>

<section>
  <h2>On the figure, hands near the head, turned</h2>
  <p class="sub">Six poses: the neck stretch with a hand on the temple, the visor hand while looking far (turned), panic with both hands on the head, the reach, and two mirrored poses (the light stays top left). Then the head turned both ways, and tilted with a nod.</p>
  <div class="stage">${figRows}</div>
</section>

<section>
  <h2>Silhouette and small sizes</h2>
  <p class="sub">The neutral head as one solid shape, and the tray icon's shape at 24 px. Then the librsvg pixels at 1:1 on the top bar: the figure at 96 and 48 px (lod small), the tray icon at 24 and 16 px in four states (fresh, slump, late, break). The strip on the right is the tray at 48 px, blown up, to see what the 24 px drawing is made of.</p>
  <div class="stage">${smallRows}</div>
</section>

<section>
  <h2>Hats, hood and flavours</h2>
  <p class="sub">Hats share the slot: with a beanie or the chef hat the option either hides or pokes out (worn as <code>hair: {style: 'beanie', under: '&lt;option&gt;'}</code>). With the hoodie's hood up it sits in front of the hood or tucks in. Then the five pasta flavours: egg, spinach, squid ink, tomato, whole wheat.</p>
  <div class="stage">${hatRows}</div>
</section>

<section>
  <h2>Shortlist, default and the set</h2>
  <p class="sub">${N.SHORT_INTRO}</p>
  <div class="notes">${N.SHORTLIST.map(k => `<div class="note"><div class="hd">${img(sv(`head-${k}-B-celebrate`), 130, name(k))}${img(sv(`head-${k}-A-slump`), 130, name(k))}</div><h3>${esc(name(k))} ${badge(k)}</h3>${N.WHY[k]}</div>`).join('')}</div>
  <div class="two" style="margin-top:14px">
    <div class="note"><h3>As a customisation set</h3>${N.SET_NOTE}</div>
    <div class="note"><h3>What this does not settle</h3>${N.OPEN}</div>
  </div>
</section>

${dropped.length ? `<section>
  <h2>Drawn and dropped</h2>
  <p class="sub">Drawn to a finish, then left out because they did not hold up. Shown small, with the reason.</p>
  <div class="drops">${dropRows}</div>
</section>` : ''}

<section>
  <h2>librsvg and size</h2>
  <p class="sub">Every generated file (${nFiles}) went through librsvg ${rep.librsvg} via GdkPixbuf, the loader GNOME Shell uses: ${nErr} errors. A static check found no script, filter, style, animation, blend mode, image or external reference. Bytes each option adds to a head and to a full figure (the same file minus the plain head):</p>
  <table><tr><th>Option</th><th>Head, dots</th><th>Head, eyes</th><th>Figure</th></tr>${costRows}</table>
</section>
<script src="zoom.js" defer></script>
</body>
</html>
`;
fs.writeFileSync(path.join(here, '..', 'a-noodle-tops.html'), html);
// every image the page names must exist
const missing = [...html.matchAll(/src="(a-noodle-tops\/[^"]+)"/g)].map(m => m[1]).filter(p => !exists(p.slice(D.length)));
console.log(`wrote a-noodle-tops.html: ${kept.length} options, ${dropped.length} dropped; ${[...html.matchAll(/<img /g)].length} images${missing.length ? '; MISSING ' + missing.join(' ') : ''}`);
