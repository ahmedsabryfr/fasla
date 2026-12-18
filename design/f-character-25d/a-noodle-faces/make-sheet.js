// node make-sheet.js  ->  ../a-noodle-faces.html, before/*.svg (today's faces from ../a-noodle-hands/rig.js, read only),
//                         crops/<variant>-<pose>.svg (the same head crops from each variant's rig).
// Run after `node build.js && python3 rsvg_check.py` in a-dots/ and b-eyes/. Writes only a-noodle-faces*.
const fs = require('fs'), path = require('path'), cp = require('child_process');
const here = __dirname;
const TODAY = require('../a-noodle-hands/rig.js');
const V = {a: {dir: 'a-dots', name: 'A · Dots that act', R: require('./a-dots/rig.js')}, b: {dir: 'b-eyes', name: 'B · Big cartoon eyes', R: require('./b-eyes/rig.js')}};
for (const d of ['before', 'crops']) fs.mkdirSync(path.join(here, d), {recursive: true});

const EXPR = [
  ['neutral', 'Content, idle', 'the resting face'],
  ['fresh', 'Pleased with himself', '"Spine like a breadstick. Enjoy it."'],
  ['bored', 'The lean', '"I\'m still mostly upright. Mostly."'],
  ['slump', 'Drained', '"I am becoming a croissant."'],
  ['nudge', 'Polite psst', '"Psst. Down here."'],
  ['plead', 'Please', '"Stand up with me for 5?"'],
  ['sulk', 'Snoozed', '"Fine. A few more minutes. I am timing it."'],
  ['panic', 'Late', '"I\'m sweating. Noodles shouldn\'t sweat."'],
  ['shush', 'Held', '"Whispering. I\'ll collect later."'],
  ['strain', 'Effort of a stretch', '"Pretend the ceiling owes you money."'],
  ['relief', 'The ahhh after', '"This is the good part."'],
  ['proud', 'Moved', '"You left. I\'m so proud."'],
  ['sleepy', 'Paused', '"Wake me if you stand up."'],
  ['celebrate', 'The break', '"Go. Be vertical."'],
  ['surprised', 'Caught off guard', '"Back already? You look taller."'],
  ['smug', 'Told you so', '"Typing during a break. Bold. Wrong, but bold."'],
  ['ouch', 'Comic hurt', '"Noted. I melted a little."'],
  ['deadpan', 'The pressure level', '"THE CHAIR HAS FILED A COMPLAINT."'],
  ['suspicious', 'Side-eye', '"Still typing. I\'m telling your chiropractor."'],
  ['lookfar', 'The eye break', '"Birds count double."'],
];
const POSES = [
  ['neutral', 'Idle', 'neutral, looking at you'], ['fresh', 'Fresh', 'fresh'], ['slump', 'Slump', 'slump'], ['due', 'Due', 'nudge'], ['late', 'Late', 'panic'],
  ['held', 'Held', 'shush'], ['brk', 'On break', 'celebrate'], ['neck', 'Neck stretch', 'relief'], ['neckDown', 'Neck, chin down', 'relief'],
  ['shoulder', 'Shoulder stretch', 'strain'], ['wrist', 'Wrist stretch', 'strain / wince'], ['reachMid', 'Reach, on the way up', 'neutral into strain'],
  ['reach', 'Reach', 'strain, mouth open'], ['side', 'Side bend', 'relief'], ['look', 'Look far', 'lookfar, eyes on the window'], ['standing', 'Stood up', 'proud'],
  ['seated', 'Seated', 'bored, eyes on the screen'], ['watch', 'It\'s time', 'nudge, eyes on the watch'], ['thumbs', 'Thumbs up', 'proud / smug'],
  ['wave', 'Wave', 'fresh'], ['pinch', 'Just a pinch', 'smug'],
];
const STATES = ['fresh', 'lean', 'slump', 'headsUp', 'due', 'late', 'held', 'snoozed', 'brk', 'away', 'paused'];
const SMALL = ['fresh', 'slump', 'due', 'late', 'held', 'brk', 'shoulder', 'reach'];
const BA = ['neutral', 'fresh', 'slump', 'due', 'late', 'held', 'brk', 'neck', 'shoulder', 'wrist', 'reach', 'look'];

// ---------- before (today) and matching crops
const box = p => `${p.head[0] - 40} ${p.head[1] - 50} 80 80`;
for (const p of BA) {
  fs.writeFileSync(path.join(here, 'before', `${p}.svg`), TODAY.render(p, 'desk', {noGround: true, viewBox: box(TODAY.POSES[p]), idp: 'n_'}));
  for (const k in V) fs.writeFileSync(path.join(here, 'crops', `${k}-${p}.svg`), V[k].R.render(p, 'desk', {noGround: true, viewBox: box(V[k].R.POSES[p]), idp: 'n_'}));
}
for (const s of ['fresh', 'slump', 'due', 'late', 'held', 'brk']) fs.writeFileSync(path.join(here, 'before', `tray-${s}.svg`), TODAY.renderTray(s, 'desk', {idp: 't_'}));
cp.execFileSync('python3', ['-c', `
import gi, os, sys
gi.require_version('GdkPixbuf', '2.0')
from gi.repository import GdkPixbuf
d = sys.argv[1]
for n in os.listdir(d):
    if n.startswith('tray-') and n.endswith('.svg'):
        for px in (24, 16):
            GdkPixbuf.Pixbuf.new_from_file_at_scale(os.path.join(d, n), px, px, True).savev(os.path.join(d, n[:-4] + '@%d.png' % px), 'png', [], [])
`, path.join(here, 'before')]);

// which second outfit each pose was built in
const other = (k, p) => fs.readdirSync(path.join(here, V[k].dir, 'svg')).filter(n => n.startsWith(p + '-L-') && n !== `${p}-L-desk.svg`).map(n => n.slice(p.length + 3, -4))[0];
const cost = k => JSON.parse(fs.readFileSync(path.join(here, V[k].dir, 'svg', 'cost.json'), 'utf8'));
const sizes = k => JSON.parse(fs.readFileSync(path.join(here, V[k].dir, 'svg', 'sizes.json'), 'utf8'));
const faceBytes = k => { const c = cost(k); const v = EXPR.map(([e]) => c[e]).filter(Boolean).map(x => typeof x === 'number' ? x : (x.face !== undefined ? x.face : x.mine !== undefined ? x.mine : x.bytes)).filter(n => typeof n === 'number'); return v.length ? {min: Math.min(...v), max: Math.max(...v), mean: Math.round(v.reduce((a, b) => a + b, 0) / v.length)} : null; };
const figKB = k => { const s = sizes(k), v = Object.keys(s).filter(n => /-[LR]-/.test(n)).map(n => s[n] / 1024); return {min: Math.min(...v).toFixed(1), max: Math.max(...v).toFixed(1), n: Object.keys(s).length}; };
const FB = {a: faceBytes('a'), b: faceBytes('b')}, FK = {a: figKB('a'), b: figKB('b')};
const rsvg = k => JSON.parse(fs.readFileSync(path.join(here, V[k].dir, 'rsvg', 'report.json'), 'utf8'));
const RS = {}; for (const k in V) { const r = rsvg(k), f = Object.values(r.files); RS[k] = {ver: r.librsvg, n: f.length, err: f.filter(x => x.error).length}; }

const img = (src, w, h, alt, cls = '') => `<img src="a-noodle-faces/${src}" ${w ? `width="${w}"` : ''} ${h ? `height="${h}"` : ''} alt="${alt}" loading="lazy"${cls ? ` class="${cls}"` : ''}>`;
const head = (k, e, suf = '', px = 220) => img(`${V[k].dir}/svg/head-${e}${suf}.svg`, Math.round(px * 56 / 60), px, `${V[k].name}: ${e}${suf}`);
let H = '';
const sec = (id, title, sub, body) => { H += `<section id="${id}"><h2>${title}</h2><p class="sub">${sub}</p>${body}</section>\n`; };

// 1. side by side
sec('compare', '1 · The two variants, same twenty expressions', 'Left of each pair is A (dot eyes, no whites). Right is B (big whites with pupils). Both are drawn from one table of parameters per variant, so each expression is one entry. Lines under the names are from <code>core/copy.js</code>.',
  `<div class="cmp">${EXPR.map(([e, t, q]) => `<div class="stage cell"><div class="two"><figure>${head('a', e, '', 300)}<figcaption>A</figcaption></figure><figure>${head('b', e, '', 300)}<figcaption>B</figcaption></figure></div><div class="cap c">${t} <code>${e}</code><span>${q}</span></div></div>`).join('')}</div>`);

// 2. turned + blink
const turned = k => `<h3 class="group">${V[k].name}</h3><div class="turn">${EXPR.map(([e, t]) => `<div class="stage tcell"><div class="four">${head(k, e, '-tqL', 96)}${head(k, e, '', 96)}${head(k, e, '-tqR', 96)}${head(k, e, '-blink', 96)}</div><div class="cap c">${e}<span>left · front · right · blink</span></div></div>`).join('')}</div>`;
sec('turned', '2 · Turned heads and the blink', 'Each expression at three-quarter left (turn -0.6), front, three-quarter right (+0.6), and with the lids fully closed. Asymmetric faces (smug, suspicious, shush) keep their handedness as the head turns; the pose mirror flips them.', turned('a') + turned('b'));

// 3. in-betweens
const TW = [['neutral', 'panic'], ['strain', 'relief'], ['bored', 'surprised'], ['nudge', 'plead']];
const tween = k => `<h3 class="group">${V[k].name}</h3><div class="tw"><div class="stage strip"><span class="tag">blink, five frames</span>${[0, 1, 2, 3, 4].map(i => head(k, 'neutral', `-blink-${i}`, 120)).join('')}</div>${TW.map(([a, b]) => `<div class="stage strip"><span class="tag">${a} to ${b}</span>${[0, 1, 2, 3, 4].map(i => img(`${V[k].dir}/svg/tween-${a}-${b}-${i}.svg`, 112, 120, `${a} to ${b} frame ${i}`)).join('')}</div>`).join('')}</div>`;
sec('tween', '3 · Blink frames and in-betweens', 'Every frame here is <code>blendExpr(a, b, t)</code> at t = 0, .25, .5, .75, 1: the numbers interpolate and the comic marks switch at the half-way frame. No frame is drawn by hand.', tween('a') + tween('b'));

// 4. full character
sec('figures', '4 · On the full character, expression matched to the action', 'Every app state and stretch, in the desk outfit and one other. A on the left of each pair, B on the right. The gaze goes to what the hands are doing: the raised finger, the watch, the window, the screen.',
  `<div class="figs">${POSES.map(([p, t, x]) => { const oa = other('a', p), ob = other('b', p); return `<div class="stage fcell"><div class="quad">${img(`a-dots/svg/${p}-L-desk.svg`, 178, 233, `A ${p} desk`)}${img(`b-eyes/svg/${p}-L-desk.svg`, 178, 233, `B ${p} desk`)}${img(`a-dots/svg/${p}-R-${oa}.svg`, 178, 233, `A ${p} ${oa}`)}${img(`b-eyes/svg/${p}-R-${ob}.svg`, 178, 233, `B ${p} ${ob}`)}</div><div class="cap c">${t} <code>${p}</code><span>${x} · A, B in desk · A, B mirrored in ${oa}</span></div></div>`; }).join('')}</div>`);

// 5. outfits on heads
const OUT = ['panic', 'shush', 'celebrate', 'smug', 'plead', 'strain'];
sec('outfits', '5 · Hats, hoods, glasses and other skins', 'Six expressions on the hoodie (beanie, spinach), the chef (hat, glasses, squid ink) and the raincoat (no hair, tomato). These outfits have no curl, so the expression must stand without it.',
  ['a', 'b'].map(k => `<h3 class="group">${V[k].name}</h3><div class="outf">${OUT.map(e => `<div class="stage strip">${['hoodie', 'knit', 'rain'].map(o => head(k, e, '-' + o, 132)).join('')}<span class="tag">${e}</span></div>`).join('')}</div>`).join(''));

// 6. small sizes
const px = (src, n, zoom) => `<img src="a-noodle-faces/${src}" width="${n * zoom}" height="${n * zoom}" class="px" alt="">`;
const smallRow = k => `<h3 class="group">${V[k].name}</h3>
<div class="small"><div class="stage sm"><span class="tag">96 px card, simplified face (lod small), librsvg pixels</span><div class="row">${SMALL.map(p => `<figure><img src="a-noodle-faces/${V[k].dir}/rsvg/sm-${p}-small@96.png" height="96" alt="${p} at 96"><figcaption>${p}</figcaption></figure>`).join('')}</div></div>
<div class="stage sm"><span class="tag">48 px, real size, then the same pixels x3</span><div class="row">${SMALL.map(p => `<figure><img src="a-noodle-faces/${V[k].dir}/rsvg/sm-${p}-small@48.png" height="48" alt="${p} at 48"></figure>`).join('')}</div><div class="row">${SMALL.map(p => `<figure><img src="a-noodle-faces/${V[k].dir}/rsvg/sm-${p}-small@48.png" height="144" class="px" alt=""><figcaption>${p}</figcaption></figure>`).join('')}</div></div>
<div class="bar"><span class="tag">tray, 24 px and 16 px at real size on the top bar</span><div class="row">${STATES.map(s => px(`${V[k].dir}/rsvg/tray-${s}@24.png`, 24, 1)).join('')}<i></i>${STATES.map(s => px(`${V[k].dir}/rsvg/tray-${s}@16.png`, 16, 1)).join('')}</div>
<span class="tag">24 px, x4</span><div class="row">${STATES.map(s => `<figure>${px(`${V[k].dir}/rsvg/tray-${s}@24.png`, 24, 4)}<figcaption>${s}</figcaption></figure>`).join('')}</div>
<span class="tag">16 px, x6</span><div class="row">${STATES.map(s => `<figure>${px(`${V[k].dir}/rsvg/tray-${s}@16.png`, 16, 6)}<figcaption>${s}</figcaption></figure>`).join('')}</div></div></div>`;
sec('small', '6 · Small sizes', 'Cards show him at 96 and 48 px; the top bar and tray icon is a separate head-only drawing at 24 and 16 px, one per app state (the eleven keys of <code>quip</code>). Everything in this section is a PNG rendered by librsvg, the way GNOME Shell loads it, not the browser\'s rendering.', smallRow('a') + smallRow('b'));

// 7. before / after
sec('before', '7 · Before and after', 'Today\'s face (the hands sheet) next to both variants, same pose, same crop.',
  `<div class="ba">${BA.map(p => `<div class="stage bcell"><div class="three"><figure>${img(`before/${p}.svg`, 150, 150, `today ${p}`)}<figcaption>today</figcaption></figure><figure>${img(`crops/a-${p}.svg`, 150, 150, `A ${p}`)}<figcaption>A</figcaption></figure><figure>${img(`crops/b-${p}.svg`, 150, 150, `B ${p}`)}<figcaption>B</figcaption></figure></div><div class="cap c">${p}</div></div>`).join('')}</div>
<div class="bar" style="margin-top:14px"><span class="tag">tray today (six states): 24 px x4, then 16 px x6</span><div class="row">${['fresh', 'slump', 'due', 'late', 'held', 'brk'].map(s => `<figure>${px(`before/tray-${s}@24.png`, 24, 4)}<figcaption>${s}</figcaption></figure>`).join('')}<i></i>${['fresh', 'slump', 'due', 'late', 'held', 'brk'].map(s => `<figure>${px(`before/tray-${s}@16.png`, 16, 6)}<figcaption>${s}</figcaption></figure>`).join('')}</div></div>`);

// 8. enhancement pass
const fix = (k, list) => `<div class="fix">${list.map(([e, why, suf = '']) => `<div class="stage xcell"><div class="two"><figure>${img(`draft/${V[k].dir}/head-${e}${suf}.svg`, 150, 160, `draft ${e}`)}<figcaption>agent's draft</figcaption></figure><figure>${head(k, e, suf, 160)}<figcaption>after my pass</figcaption></figure></div><div class="cap c">${e}${suf}<span>${why}</span></div></div>`).join('')}</div>`;
sec('pass', '8 · What I changed in the enhancement pass', 'Each variant came back from its agent as a working rig with all files. These are the faults I found reviewing the renders and what I did about each.',
  `<h3 class="group">${V.a.name}</h3>` + fix('a', [
    ['slump', 'The wobbling mouth had two and a half waves and read as a moustache. Wobble is now one and a half waves; slump gets a slack open frown instead.'],
    ['plead', 'Same moustache. Now a small trembling frown under bigger beans.'],
    ['panic', 'Mild worry with a small mouth and four "pale" strokes that read as a fringe. Now round pin dots of two sizes, set wide, a wailing mouth, taller head; the strokes are gone.'],
    ['shush', 'The gaze pushed both eyes so far over that the wink went thin. Gaze eased, wink widened, the cocked brow arched.'],
    ['nudge', 'Too close to neutral. Now a cheeky off-centre grin, one brow higher, glossier eyes.'],
    ['bored', 'Lidded beans shrank to small shields. Lidded eyes (bored, sulk, smug, suspicious) are 10% wider so the lid has something to cut.'],
  ]) + `<h3 class="group">${V.b.name}</h3>` + fix('b', [
    ['neutral', 'The whites touched and shared an outline: goggles. The eyes now sit apart with skin between them.'],
    ['bored', 'Flat top and bottom lids with a full-weight ring drew a pair of spectacles. Now a heavy upper lid line, a light ring, no bottom lid: half-moons hanging under a lid.'],
    ['deadpan', 'Square glasses. Same fix.'],
    ['smug', 'Slits too narrow to hold a pupil. Opened up, cheek push removed.'],
    ['strain', 'The chevrons pointed outwards and met as a diamond. They now point at the nose: > <.'],
    ['celebrate', 'The two ^ arcs joined into an M. Shut eyes are narrower so they stay two eyes.'],
    ['relief', 'The two u arcs joined into a w. Same fix.'],
    ['neutral', 'The blink was one line across both eyes. Now two.', '-blink'],
  ]));

// 9. critique + recommendation
const kb = n => (n / 1024).toFixed(1);
const note = (t, body) => `<div class="note"><h3>${t}</h3>${body}</div>`;
sec('critique', '9 · Critique and recommendation', 'My read after looking at every render above, zoomed in and at size.',
  `<div class="notes">
${note('Today\'s face', `<ul><li>Two small black ovals with no white: he cannot look at anything. <code>look</code> only moves a highlight.</li><li>Brows are hairlines used in three poses; they vanish at 96 px.</li><li>The lid is a flat cut with a line, so "sleepy" reads as annoyed, and slump and held wear the same face.</li><li>Mouths are small, centred, symmetric. Teeth once, no corners, no cheeks.</li><li>Nothing reaches the head: fixed blush, fixed curl, a perfect circle every time.</li><li>The acting is off: late is mild worry, held is bored, every stretch is the same serene shut eyes.</li><li>The tray face is the full face with fatter strokes; fresh, brk and due are one blob at 16 px.</li></ul>`)}
${note('A · Dots that act', `<p><b>Works.</b> Still unmistakably Noodle, and the cutest of the two at rest. Celebrate, strain, relief, proud, plead, sleepy, ouch (the head melts and a small ghost leaves) and deadpan are clear with no label. Brows now carry the face. The curl springs straight in a fright and wilts in a slump. Turned heads are clean on all twenty. The tray set is the clearer one: all eleven states separate at 16 px by eye shape, mouth, tilt, headphones or a drop.</p><p><b>Doesn't.</b> Gaze. Without a pupil the whole face has to slide to look somewhere, and on the figure at card size you cannot tell that he is looking at his watch or the window. Bored, sulk, smug and suspicious all rely on a lid cutting a small dark shape and sit close together. Nudge is still the weakest: pleasant, not pointed. Dark eyes have little contrast on the squid-ink skin. Panic is funnier than it was but stays polite.</p>`)}
${note('B · Big cartoon eyes', `<p><b>Works.</b> He can act. Pupils go to the watch, the finger, the window, the screen, and you read it on the full figure. Panic (tall eyes of two sizes, pin pupils, brows off the top of the head, jaw on the floor) and surprised are properly funny. Bored, deadpan, suspicious and sulk are four different looks. The whites match the white gloves, so he reads as one rubber-hose character. Strain's clenched teeth and the wrist wince with one eye peeking are the best stretch faces on the sheet.</p><p><b>Doesn't.</b> At rest he stares a little; A's neutral is warmer. Slump and sleepy have peaked lids that read as weary but are busy. Proud reads teary before it reads moved. The sprung curl hides the flown-off brows in panic. Under 48 px the whites and rings go grey: the tray set is weaker than A's at 16 px (fresh, lean, held and snoozed are close). It costs the most bytes.</p>`)}
${note('Recommendation', `<p><b>B for the character, A's drawing for the tray.</b> The brief for this round was a face that can act, and looking somewhere is half of acting; only B does it at the sizes the cards use. At 24 and 16 px the whites are a liability and the dot face is the natural simplification of the same character (a pupil with no room for its white), so use A's tray icons. The two already share the brows, the blush, the curl moods and the head squash, so they sit together.</p><p>If the owner prefers A's warmth, A is a safe, finished choice and the cheaper one; the price is that he never visibly looks at anything.</p><p><b>Where I would push next:</b> soften B's resting face (slightly larger pupils and a hint of lower lid from the smile); give B's lidded eyes a skin-coloured lid shape that follows the head shading; a second pass on nudge in both; a dedicated 48 px bust face; then wire two or three real animations (blink, late, stretch to relief) from the in-betweens to see timing.</p>`)}
${note('How expressions are stored', `<p>Each rig has <code>EXPRESSIONS = {name: {params}}</code> over a default; a new expression is one line. A pose's <code>face</code> is a name, <code>{expr, look: [x, y], ...overrides}</code> or <code>{mix: [a, b, t]}</code>. <code>blendExpr(a, b, t)</code> interpolates; <code>opts.blink</code> 0..1 closes any expression; <code>mirror()</code> swaps the sides. <code>renderHead(expr, outfit, opts)</code> draws the head alone.</p><p class="mono">A&nbsp; smug: {ew: 1.1, lidT: [.5, .44], lidTA: [-6, -10], by: [-7.8, -5.6], ba: [4, -10], smile: 1, tilt: 1.2, mx: .8, cheek: .3, curl: .7}</p><p class="mono">B&nbsp; bored: {gaze: [.75, .3], pupil: [1.7, 1.7], eyeGap: .7, lidT: [.46, .46], browY: [-.6, -.3], mouthW: 2, curve: -.1, asym: -.35, mouthX: 1, blush: .25, curl: -.3}</p>`)}
${note('librsvg and size cost', `<ul><li>A: ${RS.a.n} SVG files rendered by librsvg ${RS.a.ver}, ${RS.a.err} errors. B: ${RS.b.n} files, ${RS.b.err} errors. Static check clean on both: no script, filter, style, animation, blend mode, image or external reference.</li><li>Face bytes per head: today about 0.85 KB (0.5 to 1.1). A ${FB.a ? `${kb(FB.a.mean)} KB mean (${kb(FB.a.min)} to ${kb(FB.a.max)})` : 'about 2.1 KB mean'}. B ${FB.b ? `${kb(FB.b.mean)} KB mean (${kb(FB.b.min)} to ${kb(FB.b.max)})` : 'about 3.2 KB mean'}; B at lod small about 2.4 KB.</li><li>Whole figures: A ${FK.a.min} to ${FK.a.max} KB, B ${FK.b.min} to ${FK.b.max} KB, against 22.5 to 67 KB today. The face adds roughly 1.2 KB (A) or 2.4 KB (B) to a 45 KB figure.</li></ul>`)}
</div>`);

const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="draftboard:size" content="1600x15700">
<meta name="viewport" content="width=1600">
<title>Noodle: faces</title>
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Fredoka:wght@400;500;600;700&family=Nunito:wght@500;600;700;800;900&family=JetBrains+Mono:wght@400;500&display=swap">
<link rel="stylesheet" href="../theme.css">
<style>
:root { --c-stage-ink: #fff2e0; --c-stage-muted: #d4b3bf; --c-topbar: #0d090c; }
* { box-sizing: border-box; margin: 0; padding: 0; }
html, body { margin: 0; background: var(--c-canvas); color: var(--c-ink); font-family: "Nunito", system-ui, sans-serif; -webkit-font-smoothing: antialiased; }
body { width: 1600px; padding: 48px 56px 64px; }
.kicker { font-family: "Fredoka", sans-serif; font-weight: 500; font-size: 12.5px; letter-spacing: 1.4px; text-transform: uppercase; color: var(--c-muted); }
.mono, code { font-family: ui-monospace, "JetBrains Mono", monospace; font-size: .9em; }
.sheet-head { display: flex; align-items: flex-end; justify-content: space-between; gap: 40px; margin-bottom: 28px; }
.sheet-head h1 { font-family: "Fredoka", sans-serif; font-weight: 600; font-size: 44px; line-height: 1; letter-spacing: -.6px; margin-top: 8px; }
.sheet-head p { max-width: 760px; font-size: 16px; line-height: 1.5; color: var(--c-muted); font-weight: 600; margin-top: 10px; }
.bet { max-width: 560px; padding: 16px 20px; border-radius: 14px; background: var(--c-surface); box-shadow: inset 0 0 0 1px var(--c-line); font-size: 14.5px; line-height: 1.5; font-weight: 600; }
.bet b { display: block; font-family: "Fredoka", sans-serif; font-weight: 600; font-size: 13px; letter-spacing: 1.2px; text-transform: uppercase; color: var(--c-accent); margin-bottom: 4px; }
section { margin-top: 52px; }
section > h2 { font-family: "Fredoka", sans-serif; font-weight: 600; font-size: 22px; margin-bottom: 4px; }
section > .sub { font-size: 14px; color: var(--c-muted); font-weight: 600; margin-bottom: 14px; max-width: 1100px; line-height: 1.45; }
h3.group { font-family: "Fredoka", sans-serif; font-weight: 600; font-size: 16px; margin: 22px 0 10px; }
.stage { background: radial-gradient(700px 420px at 80% 10%, rgba(255,150,90,.16), transparent 60%), linear-gradient(160deg, #3a1a30, #261322 60%, #1d0f1a); color: var(--c-stage-ink); border-radius: 18px; position: relative; overflow: hidden; }
.stage img { display: block; }
.tag { font-family: "Fredoka", sans-serif; font-size: 11px; letter-spacing: 1.2px; text-transform: uppercase; color: var(--c-stage-muted); display: block; }
.cap { padding: 6px 10px 12px; font-size: 13.5px; font-weight: 700; }
.cap span { display: block; font-weight: 600; color: var(--c-stage-muted); font-size: 12.5px; line-height: 1.4; }
.cap.c { text-align: center; }
.cap code { color: var(--c-stage-muted); font-weight: 500; }
figure { display: flex; flex-direction: column; align-items: center; }
figcaption { font-family: "Fredoka", sans-serif; font-size: 11px; letter-spacing: 1px; text-transform: uppercase; color: var(--c-stage-muted); margin-top: 2px; }
.cmp { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 14px; }
.two { display: flex; justify-content: center; gap: 6px; padding-top: 10px; }
.cmp .two img { margin: -14px -28px -22px; }
.cmp figcaption { font-size: 13px; }
.turn { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px; }
.four { display: flex; justify-content: center; padding-top: 6px; }
.four img:last-child { margin-left: 4px; opacity: .92; }
.tw, .outf { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
.outf { grid-template-columns: repeat(3, minmax(0, 1fr)); }
.strip { display: flex; justify-content: center; align-items: center; padding: 22px 8px 8px; }
.strip .tag { position: absolute; top: 8px; left: 12px; }
.figs { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px; }
.quad { display: flex; justify-content: center; padding-top: 8px; }
.quad img:nth-child(3) { margin-left: 14px; }
.small { display: grid; gap: 10px; }
.sm { padding: 12px 16px; }
.row { display: flex; align-items: flex-end; gap: 14px; margin: 8px 0 10px; flex-wrap: wrap; }
.row i { width: 28px; }
.px { image-rendering: pixelated; }
.bar { background: var(--c-topbar); border-radius: 14px; padding: 12px 16px; color: var(--c-stage-ink); }
.ba { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; }
.three { display: flex; justify-content: center; gap: 4px; padding-top: 8px; }
.fix { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px; }
.notes { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px; }
.note { background: var(--c-surface); border-radius: 16px; box-shadow: inset 0 0 0 1px var(--c-line); padding: 16px 18px; font-size: 14px; line-height: 1.5; font-weight: 600; color: var(--c-ink); }
.note h3 { font-family: "Fredoka", sans-serif; font-weight: 600; font-size: 15px; margin-bottom: 6px; }
.note ul { padding-left: 18px; color: var(--c-muted); }
.note li + li { margin-top: 3px; }
.note p { color: var(--c-muted); }
.note p + p { margin-top: 8px; }
.note b { color: var(--c-ink); }
.note .mono { font-size: 12px; word-break: break-word; }
</style>
</head>
<body>
<header class="sheet-head">
  <div>
    <div class="kicker">Round two · 2.5D · Noodle</div>
    <h1>Noodle, faces</h1>
    <p>Two finished variants of a face that can act, on the body, hands and outfits that are already settled. Twenty expressions taken from the app's own moments, each one entry in a table, blendable, drawn on a turning head, and simplified for 96, 48, 24 and 16 px.</p>
  </div>
  <div class="bet"><b>Recommendation</b>B for the character, because he can look at things, with A's dot drawing for the 24 and 16 px tray icons, where whites turn to mush. Reasons and caveats in section 9.</div>
</header>
${H}
<script src="zoom.js" defer></script>
</body>
</html>
`;
fs.writeFileSync(path.join(here, '..', 'a-noodle-faces.html'), html);
console.log('wrote a-noodle-faces.html', (html.length / 1024).toFixed(0) + ' KB;', 'face bytes', JSON.stringify(FB), 'figures', JSON.stringify(FK), 'rsvg', JSON.stringify(RS));
