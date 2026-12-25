/* Every surface, today beside new. Each side is a picture drawn from the time alone, both on one clock. */
import {C, CHIP, Chip, NX, BAR, Fig, Drop, Break, desktop, h, at, mix, show, clamp, idle, noodleIn, noodleOut, under, closed, rmix, I} from './kit.js';
import {old, OldChip, OldCard, fill, fig} from './today.js';
import {hang, words, step} from './flow.js';

const rest = (o = {}) => ({...CHIP.rest, fill: .5, ...o});
const oldScene = (keys, html, a, b, place) => sc => { desktop(sc, {chip: false}); const c = new OldChip(sc), k = html && new OldCard(sc, html(), place); return t => { c.keys(keys, t); if (k) k.draw(t, a, b); }; };
// a reminder on the shared stage: opt as for hang(), plus keys (the chip), html and its box
const stage = (keys, html, opt, box = 'left:24px;top:24px;width:250px') => sc => {
  const chip = desktop(sc, opt.desk), d = new Drop(sc), f = opt.nofig ? null : new Fig(sc), l = d.layer(html, box), ex = opt.mount ? opt.mount(sc, l, d) : null;
  return t => { chip.keys(keys, t, opt.calm ? 700 : 260); const fu = opt.fuse; const o = hang(sc, d, f, t, {...opt, fuse: fu ? 1 - at(t, fu[0], fu[1], 'lin') : null}); words(l, o); if (ex) ex(t, o); };
};
const none = msg => sc => { desktop(sc, {chip: false}); new OldChip(sc).keys([[0, 'slump', '14m', 'fresh']], 0); sc.el.append(h(`<div style="position:absolute;inset:30px 0 0;display:grid;place-items:center;z-index:20"><span style="background:rgba(11,7,9,.75);border-radius:99px;padding:10px 18px;font:600 16px Fredoka">${msg}</span></div>`)); return () => {}; };

// ---------------------------------------------------------------- the menu
const MW = 380;
const menuHtml = `<div class="mhead"><div class="st1 pasta" style="font-size:44px;line-height:1">19 min</div><div class="st2" style="font-size:16px">then we both stand up</div></div>`;
const road = [[I.eye, 'Rest your eyes', '9 min', C.sky], [I.stand, 'Stand up', '19 min', C.pasta], [I.pray, 'Asr', '14:39', C.lilac], [I.water, 'Water', '3 of 8 <span class="plus">+1</span>', C.sky]];
function menuNew(sc) {
  const chip = desktop(sc), d = new Drop(sc), f = new Fig(sc), H = 500;
  const l = d.layer(menuHtml, 'left:24px;top:34px;width:210px');
  const rows = road.map(([i, n, w, c], j) => d.layer(`<div class="rd ${j ? '' : 'first'}"><b style="color:${c};display:flex">${i}</b><span>${n}</span><small>${w}</small></div>`, `left:14px;right:14px;top:${170 + j * 44}px`));
  const go = d.layer('<span class="b1 full">Stand up now</span>', 'left:18px;right:18px;top:354px'), q = d.layer(`<div class="quick"><span class="b2">${I.call}In a call</span><span class="b2">${I.moon}Done today</span></div>`, 'left:18px;right:18px;top:404px');
  const foot = d.layer(`<div class="mfoot"><span>${I.stats}Today</span><span>${I.look}Noodle</span><span>${I.gear}Settings</span></div>`, 'left:18px;right:18px;top:454px');
  // the Today page: the same panel turns
  const t2 = d.layer(`<div class="st1 pasta" style="font-size:44px;line-height:1">4 times</div><div class="st2" style="font-size:16px">you stood up today</div>`, 'left:24px;top:34px;width:220px');
  const day = d.layer(dayStrip(332), 'left:24px;top:214px;width:332px'), wk = d.layer(weekDots(), 'left:24px;top:352px;width:332px'), bk = d.layer('<div class="mfoot"><span>Back</span><span>All history</span></div>', 'left:18px;right:18px;top:454px');
  return t => {
    chip.keys([[0, rest({face: 'slump', fill: .62})]], t);
    const u = t - 600, open = u < 0 ? 0 : at(u, 0, 300, 'out'), out = at(t, 8600, 8820, 'inq'), k = open * (1 - out), tr = at(t, 4600, 4900, 'io'), A = 1 - tr;
    d.set(rmix(closed(sc), under(sc, Math.min(MW, sc.W - 30), H), k), {op: k > .01 ? 1 : 0, light: {x: MW - 88, y: 158, r: 120, c: C.pasta, k: open}});
    const fl = BAR + 160;
    f.set(k <= .02 ? {h: 0} : {x: NX(sc), y: mix(BAR, fl, at(u, 60, 320, 'back')), h: 142, op: k, ...(tr < 1 ? {pose: 'slump', expr: 'slump', ...idle(t)} : {pose: 'thumbs', expr: 'smug', ...idle(t)}), sx: tr > 0 && tr < 1 ? Math.abs(1 - 2 * tr) * .9 + .1 : 1});
    const v = (l, a, s) => show(l, at(u, a, a + 160) * (1 - out) * (s ? tr : A), `translate(${s ? (1 - tr) * 26 : -tr * 26}px, ${(1 - at(u, a, a + 200)) * 8}px)`);
    v(l, 120); rows.forEach((r, i) => v(r, 170 + i * 35)); v(go, 300); v(q, 330); v(foot, 330);
    v(t2, 0, 1); v(day, 0, 1); v(wk, 0, 1); v(bk, 0, 1);
    day.style.clipPath = `inset(-30px ${(1 - at(t, 4850, 5900, 'io')) * 100}% -30px 0)`;
    wk.querySelectorAll('i').forEach((e, i) => { e.style.transform = `scale(${at(t, 5500 + i * 60, 5760 + i * 60, 'back')})`; });
  };
}
// the day as sitting hills: the longer the sit, the higher the hill
function dayStrip(w) {
  const sits = [[0, 50, 1], [55, 58, 1], [118, 112, 0], [235, 50, 1], [290, 52, 1], [347, 30, 2]], T = 390, x = m => m / T * w;
  return `<svg width="${w}" height="112" viewBox="0 0 ${w} 112" style="display:block;overflow:visible">${sits.map(([a, l, ok]) => { const H = 12 + l * .7, c = ok === 0 ? C.tomato : C.pasta; return `<path d="M${x(a)} 88 C${x(a + l * .25)} ${88 - H * 1.25} ${x(a + l * .75)} ${88 - H * 1.25} ${x(a + l)} 88Z" fill="${c}" opacity="${ok === 2 ? .55 : 1}"/>` + (ok === 1 ? `<circle cx="${x(a + l + 2.5)}" cy="88" r="4.5" fill="${C.mint}"/>` : ''); }).join('')}<path d="M0 88H${w}" stroke="rgba(255,242,224,.25)" stroke-width="2"/><text x="${x(174)}" y="-9" text-anchor="middle" fill="#ffb2a8" font-family="Fredoka" font-weight="600" font-size="14">1 h 52, ouch</text><g fill="#d4b3bf" font-family="Nunito" font-weight="700" font-size="13"><text x="0" y="108">09:00</text><text x="${w}" y="108" text-anchor="end">now</text></g></svg>`;
}
const weekDots = () => `<div style="display:flex;justify-content:space-between">${[['Thu', 3], ['Fri', 5], ['Sat', 0], ['Sun', 4], ['Mon', 6], ['Tue', 5], ['Now', 4]].map(([d, n]) => `<span style="text-align:center;font:700 13px Nunito;color:#d4b3bf"><i style="display:grid;place-items:center;font:600 16px Fredoka;width:38px;height:38px;border-radius:50%;margin-bottom:4px;${n >= 4 ? `background:${C.mint};color:#08321f` : 'box-shadow:inset 0 0 0 2px rgba(255,242,224,.25);color:#d4b3bf'}">${n}</i>${d}</span>`).join('')}</div>`;

// ---------------------------------------------------------------- settings, look, first run
const kinds = [[I.stand, 'Breaks', 'every 50 min', C.pasta, 1], [I.eye, 'Eyes', 'every 20 min', C.sky, 1], [I.water, 'Water', 'a nudge, 8 a day', C.sky, 0], [I.pray, 'Prayer times', 'five a day', C.lilac, 0]];
const kindCard = ([i, n, s, c], x, y, w) => `<div class="kindc" style="left:${x}px;top:${y}px;width:${w}px"><b style="color:${c}">${i}</b><strong>${n}</strong><small>${s}</small><span class="sw"><i></i></span></div>`;
const flip = (el, k, c) => { const s = el.querySelector('.sw'); s.style.background = k > .5 ? c : '#6b5160'; s.firstElementChild.style.transform = `translateX(${16 * k}px)`; };
function settingsNew(sc) {
  sc.el.classList.add('desk2');
  const W = Math.min(sc.W - 24, 520), w = (W - 54) / 2, win = h(`<div class="win2" style="left:${(sc.W - W) / 2}px;top:14px;width:${W}px;height:${sc.H - 28}px"><header>Fasla</header></div>`); sc.el.append(win);
  const ks = kinds.map((k, i) => { const e = h(kindCard(k, 20 + (i % 2) * (w + 14), 54 + (i >> 1) * 102, w)); win.append(e); return e; });
  const box = h(`<div style="position:absolute;left:20px;right:20px;top:264px;height:176px;border-radius:18px;background:#3d2136;overflow:hidden"><div class="st1" style="position:absolute;left:16px;top:16px">When you ignore him</div><div style="position:absolute;left:16px;top:56px;display:flex;flex-direction:column;gap:6px;font:600 15px Fredoka">${['Gentle', 'Balanced', 'Strict'].map(n => `<span style="padding:6px 14px;border-radius:99px;width:112px">${n}</span>`).join('')}</div><div class="say st2" style="position:absolute;left:146px;top:62px;width:${W - 330}px"></div></div>`); win.append(box);
  const lv = [...box.children[1].children], say = box.lastElementChild, more = h(`<div style="position:absolute;left:20px;right:20px;top:452px;display:flex;justify-content:space-between;font:600 15px Fredoka;color:#d4b3bf"><span>Quiet times</span><span>Times and numbers</span></div>`); win.append(more);
  const f = new Fig(sc), fx = (sc.W + W) / 2 - 76, S = [[0, 'late', 'panic', 'Up to a full-screen break after 15 min.', 1], [2300, 'watch', 'fresh', 'A card, twice. Never your screen.', 0], [3800, 'hip', 'deadpan', 'Full screen, no snooze, no early exit.', 2], [5400, 'late', 'panic', 'Up to a full-screen break after 15 min.', 1]];
  return t => {
    const on = [1, 1, at(t, 700, 860), at(t, 1300, 1460)]; ks.forEach((e, i) => flip(e, on[i], kinds[i][3]));
    const s = step(t, S); lv.forEach((e, i) => { e.style.background = i === s[4] ? C.pasta : 'rgba(255,242,224,.07)'; e.style.color = i === s[4] ? '#3b1609' : C.ink; }); say.textContent = s[3];
    const q = t - s[0], p = S[S.indexOf(s) - 1] || s; f.set({x: fx, y: 14 + 264 + 170, h: 168, from: p[1], pose: s[1], expr: s[2], k: s[0] ? at(q, 0, 260, 'io') : 1, ...idle(t)});
  };
}
function settingsOld(sc) {
  sc.el.classList.add('desk2');
  const W = Math.min(sc.W - 24, 520), rows = [['Time between move breaks', 'Minutes', 50], ['Length of a move break', 'Minutes', 5], ['Time away that counts as a break', 'Minutes', 5], ['Eye breaks', 'A small card that never blocks anything', 'on'], ['Time between eye breaks', 'Minutes', 20], ['Length of an eye break', 'Seconds', 20], ['Posture wiggle', 'Noodle shimmies in the bar halfway between eye breaks', 'on'], ['Warning in the bar', 'Minutes before the break is due', 2], ['Bigger card on every screen', 'Minutes ignored', 3], ['Screen loses its colour', 'Minutes ignored', 8], ['Take over the screens', 'The break starts by itself and covers every monitor', 'on'], ['Takeover', 'Minutes ignored', 15], ['Snoozes per break', '', 2], ['Length of a snooze', 'Minutes', 5], ['The microphone is live', '', 'on'], ['The camera is on', '', 'on'], ['The screen is shared or recorded', '', 'on'], ['A fullscreen video is playing', 'A fullscreen editor does not count', 'on'], ['Do Not Disturb is on', '', 'on'], ['Glasses of water per day', '', 8], ['Sounds', 'With the nag, the takeover, and when a break ends', 'on'], ['Little confirmations', 'A short line from Noodle after you snooze, hold or pause', 'on'], ['Check for updates', 'Once a day. He only tells you', 'on']];
  const win = h(`<div class="win2" style="left:${(sc.W - W) / 2}px;top:14px;width:${W}px;height:${sc.H - 28}px;background:#222226"><header style="background:#2e2e32">Settings</header><div style="position:relative;margin:0 22px">${rows.map(r => `<div class="adwr"><span>${r[0]}<small>${r[1]}</small></span><b>${r[2]}</b></div>`).join('')}</div></div>`); sc.el.append(win);
  win.firstElementChild.style.cssText += ';position:relative;z-index:2'; const l = win.lastElementChild;
  return t => { l.style.transform = `translateY(${-(l.offsetHeight - sc.H + 80) * at(t, 700, 6000, 'sine')}px)`; };
}
const looks = [[0, {}], [1300, {top: 'bow'}], [2600, {top: 'strands', outfit: 'hoodie', skin: 'egg', hat: null}], [3900, {outfit: 'dungas', face: 'eyes', skin: 'egg', hat: null}], [5200, {outfit: 'rain', skin: 'egg'}], [6500, {}]];
function lookNew(sc) {
  sc.el.classList.add('desk2');
  const W = Math.min(sc.W - 24, 520), win = h(`<div class="win2" style="left:${(sc.W - W) / 2}px;top:14px;width:${W}px;height:${sc.H - 28}px;background:radial-gradient(60% 40% at 29% 92%,rgba(255,201,92,.26),rgba(255,201,92,0)),#231320"><header>Make him yours</header><div style="position:absolute;right:18px;top:60px;width:206px;display:flex;flex-direction:column;gap:12px">${[['Head', ['Bare', 'Bow', 'Hair']], ['Outfit', ['Desk', 'Hoodie', 'Dungarees', 'Raincoat']], ['Eyes', ['Dots', 'Big']]].map(([n, o]) => `<div><div class="sk">${n}</div><div style="display:flex;flex-wrap:wrap;gap:6px;font:600 14px Fredoka">${o.map(x => `<span data-o="${x}" style="padding:7px 13px;border-radius:99px;background:rgba(255,242,224,.08)">${x}</span>`).join('')}</div></div>`).join('')}</div></div>`); sc.el.append(win);
  const figs = looks.map(([, L]) => new Fig(sc, L)), fx = (sc.W - W) / 2 + W * (sc.W < 500 ? .235 : .29), sel = L => [{bow: 'Bow', strands: 'Hair'}[L.top] || 'Bare', {hoodie: 'Hoodie', dungas: 'Dungarees', rain: 'Raincoat'}[L.outfit] || 'Desk', L.face === 'eyes' ? 'Big' : 'Dots'];
  const os = [...win.querySelectorAll('[data-o]')];
  return t => {
    let i = 0; looks.forEach(([a], j) => { if (t >= a) i = j; }); const q = t - looks[i][0], s = sel(looks[i][1]);
    os.forEach(e => { const on = s.includes(e.dataset.o); e.style.background = on ? C.pasta : 'rgba(255,242,224,.08)'; e.style.color = on ? '#3b1609' : C.ink; });
    // a spin: thin at the change, then a small landing
    const g = i ? at(q, 0, 170, 'out') : 1, n = looks[i + 1], z = n ? at(t, n[0] - 130, n[0], 'inq') : 0, sq = i ? Math.exp(-q / 110) * Math.cos(q / 55) : 0;
    figs.forEach((f, j) => j === i ? f.set({x: fx, y: sc.H - 44, h: sc.W < 500 ? 236 : 290, pose: j % 2 ? 'wave' : 'fresh', sx: Math.max(.06, g * (1 - z)) * (1 + .06 * sq), sy: 1 - .1 * sq, blink: idle(t).blink}) : f.hide());
  };
}
function lookOld(sc) { sc.el.classList.add('desk2'); const k = Math.min(1, (sc.W - 20) / 386); sc.el.append(h(`<div style="position:absolute;left:${(sc.W - 386 * k) / 2}px;top:-70px;transform-origin:0 0;transform:scale(${k})">${old.menu()}</div>`)); return () => {}; }

function introNew(sc) {
  const chip = desktop(sc), d = new Drop(sc), f = new Fig(sc), w = Math.min(sc.W - 30, 440), hh = 300;
  const a = d.layer('<div class="st1 huge">Hi. I\'m<br><span style="color:#ffc95c">Noodle.</span></div><div class="st2" style="font-size:17px">I live up here<br>and copy your spine.</div><div class="sb"><span class="b1">Hi, Noodle</span></div>', 'left:28px;top:44px;width:240px');
  const b = d.layer('<div class="st1">What should I watch?</div>', 'left:26px;top:22px;width:260px'), kw = 126;
  const ks = kinds.map((k, i) => d.layer(kindCard([k[0], k[1] === 'Prayer times' ? 'Prayer' : k[1], '', k[3]], 0, 0, kw), `left:${24 + (i % 2) * (kw + 10)}px;top:${64 + (i >> 1) * 88}px;width:${kw}px;height:78px`));
  const go = d.layer('<span class="b1">That\'s it, go</span>', 'left:24px;top:244px');
  const cl = [[0, 1500], [1, 1500], [3, 5300]];
  return t => {
    chip.keys([[0, rest({fill: 0})], [8000, rest({fill: .02})]], t); chip.bounce(t > 8050 ? Math.exp(-(t - 8050) / 170) * Math.cos((t - 8050) / 60) : 0);
    const o = hang(sc, d, f, t, {t0: 500, t1: 7600, w, hh, H: 236, pose: 'wave', expr: 'fresh', live: u => t < 3600 ? {anim: 'wave', ms: u} : {pose: t > 5300 && t < 6400 ? 'thumbs' : 'fresh', expr: t > 5300 && t < 6400 ? 'smug' : 'fresh', ...idle(t)}});
    const p = at(t, 3600, 3780), q = at(t, 3760, 4000); show(a, o * (1 - p), `translateX(${-26 * p}px)`);
    for (const [i, l] of [b, ...ks, go].entries()) { const r = at(t, 3760 + i * 45, 3980 + i * 45); show(l, o * r, `translateX(${(1 - r) * 26}px)`); }
    ks.forEach((k, i) => flip(k, i < 2 ? 1 : i === 3 ? at(t, 5300, 5460) : 0, kinds[i][3]));
  };
}

// ---------------------------------------------------------------- the break on two screens
const twoScreens = (old2) => sc => {
  sc.el.style.background = 'linear-gradient(#2b1f2a,#171016)';
  const a = h('<div class="scr2"></div>'), b = h('<div class="scr2"></div>'); sc.el.append(a, b);
  const W1 = sc.W * .63, H1 = W1 * .62, W2 = sc.W * .29, H2 = W2 * .66, y = sc.H - 24;
  Object.assign(a.style, {position: 'absolute', overflow: 'hidden', borderRadius: '10px', border: '5px solid #0c080b', left: sc.W * .025 + 'px', top: y - H1 + 'px', width: W1 + 'px', height: H1 + 'px'});
  Object.assign(b.style, {position: 'absolute', overflow: 'hidden', borderRadius: '9px', border: '5px solid #0c080b', left: sc.W * .685 + 'px', top: y - H2 + 'px', width: W2 + 'px', height: H2 + 'px'});
  const A = {el: a, W: W1 - 10, H: H1 - 10}, D = {el: b, W: W2 - 10, H: H2 - 10};
  if (old2) { desktop(A, {chip: false}); desktop(D, {bar: false});
    const m = fill(A, old.take(false), 1100, 690), s = fill(D, `<div class="app take"><div style="position:absolute;left:60px;top:40px;font:600 70px/1.1 var(--display)">Reach up.<br>Like me.<br><span style="color:var(--mint)">Higher.</span></div><div style="position:absolute;right:30px;top:20px">${fig('step-reach', 380)}</div><div class="steplist" style="position:absolute;left:60px;right:60px;top:420px">${['Reach for the ceiling, both arms.', 'Lean left, lean right, slowly.'].map((x, i) => `<div class="step ${i ? '' : 'on'}" style="font-size:26px;padding:14px 20px">${x}</div>`).join('')}</div></div>`, 860, 570);
    return t => { const o = at(t, 500, 950); m.draw(o); s.draw(o); }; }
  desktop(A); desktop(D, {bar: false});
  const mk = (S, small) => { const d = new Drop(S), f = new Fig(S), br = new Break(S, {small}); return {S, d, f, br, small}; }, P = [mk(A), mk(D, true)];
  const S = [[1000, 'reach', 'Reach <em>up.</em>', '0:20'], [4200, 'sideLean', 'Lean <em>over.</em>', '0:25']];
  return t => P.forEach(({S: q, d, f, br, small}) => {
    const k = at(t, 300, 1000, 'io'), s = step(t, S); d.set(rmix(small ? {x: q.W / 2 - 20, y: q.H, w: 40, h: 0} : closed(q), {x: 0, y: 0, w: q.W, h: q.H, r: 0}, k), {att: 0, c: '#2b1424', a: .95, z: 40, op: k > .01 ? 1 : 0, light: {x: q.W / 2, y: br.floor, r: q.H * .6, c: C.pasta}});
    if (k > .5) f.set({x: br.x, y: br.floor, h: br.fh * at(t, 640, 1000, 'back'), anim: s[1], ms: t - s[0] + 300, z: 45}); else f.hide();
    const o = at(t, s[0] - 40, s[0] + 200); br.set({op: k < 1 ? 0 : o, ring: at(t, s[0], s[0] + 3200, 'lin'), title: s[2], sub: small ? '' : 'Slowly.', top: ''});
  });
};

// ---------------------------------------------------------------- small reminders
const eyeKeys = [[0, rest()], [500, {...CHIP.eye, text: '20'}], [6700, rest({fill: .52})]];
const eyeNew = sc => { const chip = desktop(sc), d = new Drop(sc), f = new Fig(sc), w = 330, hh = 150, l = d.layer('<div class="st1">Look far away.</div><div class="st2">Out of a window is best.</div>', 'left:24px;top:34px;width:180px');
  return t => { const s = Math.max(0, Math.ceil(20 * (1 - at(t, 1500, 6000, 'lin')))); const c = eyeKeys.map(([a, k]) => [a, k.face === 'away' ? {...k, text: String(s || 20)} : k]); chip.keys(c, t, 700);
    words(l, hang(sc, d, f, t, {t0: 600, t1: 6500, w, hh, H: 128, pose: 'look', expr: 'lookfar', calm: true, lc: C.sky, fuse: 1 - at(t, 1500, 6000, 'lin'), live: u => ({anim: 'lookFar', ms: u})}), 0); }; };
const waterNew = sc => { const chip = desktop(sc), g = h(`<div style="position:absolute;z-index:29;width:26px;height:26px;color:${C.sky}">${I.water}</div>`), z = h('<div style="position:absolute;z-index:31;left:0;bottom:0;height:100%;border-radius:99px;opacity:0"></div>'); sc.el.append(g);
  const big = h(`<div style="position:absolute;z-index:20;left:50%;top:58%;transform:translate(-50%,-50%) scale(3)"></div>`); sc.el.append(big); const B2 = bigChip(big);
  const K = [[0, rest()], [900, {...rest(), fill: .5, text: 'water?', bg: '#16384f', ink: '#bfe6ff', fc: C.sky}], [3600, {...CHIP.eye, face: 'fresh', text: '4 of 8'}], [5400, rest({fill: .52})]];
  return t => { chip.keys(K, t, 420); B2.keys(K, t, 420); const v = t > 3600 ? Math.exp(-(t - 3600) / 200) * Math.cos((t - 3600) / 70) : 0; chip.bounce(v); B2.bounce(v); g.style.display = 'none'; }; };

export function bigChip(host) { const c = new Chip(host, {z: 1}); c.el.style.position = 'relative'; c.el.style.right = '0'; c.el.style.top = '0'; const b = c.bounce; c.bounce = k => { c.el.style.transform = `scale(${1 + k * .1}, ${1 - k * .12})`; }; c.el.style.transform = 'none'; return c; }

const prayKeys = [[0, rest()], [400, {...CHIP.pray, face: 'soon', bg: '#3a3157', ink: '#d9d2ff', text: 'Asr 10m'}], [2400, {...CHIP.pray, text: 'Asr'}], [8200, {...CHIP.pray, face: 'wait', bg: '#3a3157', ink: '#d9d2ff', text: 'Asr'}]];
const prayNew = sc => { const chip = desktop(sc), sh = h('<div class="shade" style="z-index:8"></div>'); sc.el.append(sh); const d = new Drop(sc), f = new Fig(sc), w = Math.min(sc.W - 30, 420), l = d.layer(`<div class="sk" style="color:${C.lilac}">${I.pray}Asr · 14:39</div><div class="st1">It's time for Asr.</div><div class="sb"><span class="b1 li">Going now</span><span class="b2">In 10 min</span></div>`, 'left:24px;top:26px;width:260px');
  const l2 = d.layer(`<div class="sk" style="color:${C.lilac}">${I.pray}Asr · 14:39</div><div class="st1 big">Asr began<br>at 14:39.</div><div class="sb"><span class="b1 li">Going now</span></div>`, 'left:28px;top:34px;width:260px');
  return t => { chip.keys(prayKeys, t, 700); const g = at(t, 5200, 6300, 'sine'), hh = mix(168, 226, g), o = hang(sc, d, f, t, {t0: 2400, t1: 8200, w: mix(w, Math.min(sc.W - 30, 480), g), hh, H: mix(144, 200, g), pose: 'still', calm: true, lc: C.lilac, edge: C.lilac, ek: .35 + .4 * g});
    words(l, o * (1 - at(t, 5200, 5500)), 0); words(l2, o * at(t, 5900, 6400), 0); const r = g * (1 - at(t, 8200, 8900, 'sine')); sh.style.visibility = r > .01 ? 'visible' : 'hidden'; sh.style.background = `radial-gradient(120% 110% at 85% 0%, rgba(195,184,255,${.26 * r}), rgba(20,14,40,${.5 * r}))`; }; };
const prayOld = sc => { desktop(sc, {chip: false}); const c = new OldChip(sc), card = new OldCard(sc, `<div class="app nudge-a"><div class="card" style="width:330px;padding:16px 18px"><i style="display:block;height:4px;border-radius:4px;background:linear-gradient(90deg,#ffd36e,#e98a5a)"></i><div class="kicker" style="color:#c3b8ff">Asr · العصر · 14:39</div><div class="card-title">It's time for Asr.</div><div class="btns"><span class="btn" style="background:#c3b8ff;color:#1d1440">Going now</span><span class="btn ghost">In 10 minutes</span></div></div>${fig('released', 160)}</div>`); return t => { c.keys([[0, 'fresh', '21m', 'fresh']], t); card.draw(t, 2400, 8200); }; };

const callNew = sc => { const chip = desktop(sc), d = new Drop(sc), f = new Fig(sc), l = d.layer('<div class="st1">Call\'s over.<br>You owe me one.</div><div class="sb"><span class="b1">Stand up</span></div>', 'left:24px;top:24px;width:230px');
  return t => { chip.keys([[0, {...CHIP.held, text: ''}], [1300, {...CHIP.held, text: '', tally: C.pasta}], [4400, {...CHIP.due, text: 'now'}], [8200, {...CHIP.due, text: 'now'}]], t); chip.bounce(t > 1300 && t < 2200 ? Math.exp(-(t - 1300) / 150) * Math.cos((t - 1300) / 60) : 0); words(l, hang(sc, d, f, t, {t0: 4400, w: 420, hh: 168, H: 148, pose: 'due', expr: 'smug', fuse: 1 - at(t, 5400, 9000, 'lin')})); }; };

const upNew = sc => { const chip = desktop(sc), d = new Drop(sc), f = new Fig(sc), bx = 'left:24px;top:26px;width:250px';
  const L = [d.layer(`<div class="sk" style="color:${C.mint}">Version 0.1.4</div><div class="st1">There's a newer me.</div><div class="sb"><span class="b1 mi">See what's new</span><span class="b2">Later</span></div>`, bx), d.layer('<div class="st1">Hold still.<br>I\'m changing.</div>', bx), d.layer('<div class="st1">That didn\'t take.</div><div class="st2">Nothing broke. I\'m still the old me.</div><div class="sb"><span class="b1 mi">Try again</span><span class="b2">Later</span></div>', bx)];
  return t => { chip.keys([[0, rest({tally: C.mint})], [9000, rest({tally: C.mint})]], t); const o = hang(sc, d, f, t, {t0: 700, t1: 8800, w: 430, hh: 166, H: 144, lc: C.mint, pose: 'thumbs', expr: 'smug', calm: true, fuse: t > 3600 && t < 6000 ? at(t, 3700, 5800, 'lin') * .7 : null, fc: C.mint, live: u => t > 6000 ? {pose: 'neutral', expr: 'ouch', ...idle(t)} : t > 3600 ? {pose: 'fresh', expr: 'surprised', sx: 1 + Math.sin(t / 40) * .02} : idle(t)}); const e = [0, 3600, 6000, 1e9]; L.forEach((l, i) => { const a = i ? at(t, e[i] + 120, e[i] + 320) : 1, z = at(t, e[i + 1], e[i + 1] + 120); show(l, o * a * (1 - z), `translateX(${(1 - a) * 22 - z * 22}px)`); }); }; };

const taken = [[0, {...CHIP.brk, text: ''}], [700, rest({text: '', fill: 0})]];
export const PAIRS = [
  {id: 's-menu', title: 'The menu', cap: 'What is next, then one button. Stats open in the same panel, no new window.', tags: ['g', 'w', 'M'], dur: 8800, poster: 3000, stops: [[2600, 'Menu'], [7400, 'Today']], H: 590,
    a: sc => { desktop(sc, {chip: false}); new OldChip(sc).keys([[0, 'slump', '19m', 'fresh']], 0); const m = new OldCard(sc, old.menu()); return t => m.draw(t, 600, 8600); }, b: menuNew},
  {id: 's-card', title: 'A break is due', cap: 'Six words and a button. A draining line replaces the countdown sentence, two dots replace "2 snoozes left".', tags: ['g', 'w', 'M'], dur: 7200, poster: 3000, H: 300,
    a: oldScene([[0, 'headsUp', '1m', 'warn'], [500, 'due', 'now', 'due']], old.nudge, 500, 6600), b: stage([[0, {...CHIP.soon, text: '1m'}], [500, {...CHIP.due, text: 'now'}]], '<div class="st1">Up. Both of us.</div><div class="st2">That was 50 minutes.</div><div class="sb"><span class="b1">Stand up</span><span class="b2">5 min <em><i></i><i></i></em></span></div>', {t0: 500, t1: 6600, w: 440, hh: 184, H: 160, fuse: [1500, 6600]})},
  {id: 's-nag', title: 'You ignored him', cap: 'The same panel, bigger and warmer, on every screen. Skip moves out of the button row.', tags: ['g', 'w', 'M'], dur: 5600, poster: 3000, H: 330,
    a: oldScene([[0, 'due', 'now', 'due'], [500, 'late', '+3m', 'late']], old.nag, 500, 1e9), b: stage([[0, {...CHIP.due, text: 'now'}], [500, {...CHIP.late, text: '3m late'}]], '<div class="st1 big pasta">Still here?<br>Me too.</div><div class="st2">I came out of the bar for this.</div><div class="sb"><span class="b1">Stand up</span><span class="b2">Last 5 <em><i></i><i class="o"></i></em></span><span class="lk">Skip</span></div>', {t0: 500, w: 540, hh: 236, H: 204, pose: 'late', expr: 'panic', edge: C.tomato, ek: .55, lc: C.tomato, live: u => ({anim: 'panic', ms: u})}, 'left:24px;top:38px;width:300px')},
  {id: 's-break', title: 'The break, on two screens', cap: 'The accepted Stage, now opened from the panel. The second screen follows in step.', tags: ['g', 'd', 'M'], dur: 7400, poster: 3000, H: W => Math.round(W * .47), a: twoScreens(true), b: twoScreens(false)},
  {id: 's-done', title: 'Welcome back', cap: 'He says one line and goes home. No card to read, whether you took the break or walked away.', tags: ['g', 'w', 'S'], dur: 5200, poster: 2200, H: 260,
    a: oldScene([[0, 'fresh', '50m', 'fresh']], () => old.toast('done', 'Break done. You look taller.', '', '', true), 500, 5000), b: stage(taken, '<div class="st1 big">You look<br><span style="color:#7ef0c4">taller.</span></div>', {t0: 300, t1: 3400, w: 330, hh: 168, H: 148, lc: C.mint, pose: 'brk', expr: 'celebrate', live: u => ({anim: 'celebrate', ms: u})}, 'left:26px;top:44px;width:170px')},
  {id: 's-eye', title: 'Rest your eyes', cap: 'Slow and quiet. He looks away first, and you follow. Nothing to click.', tags: ['g', 'w', 'S'], dur: 7600, poster: 3000, H: 250,
    a: sc => { desktop(sc, {chip: false}); const c = new OldChip(sc), k = new OldCard(sc, old.toast('eye', 'Look far away.', 'Something 6 metres off. A window counts. A second monitor does not.', '<div style="display:flex;gap:8px;align-items:center;margin-top:4px"><span class="toast-count">12 s</span><span class="dim">Keep typing if you like. I\'ll leave on my own.</span></div>')); return t => { c.keys([[0, 'fresh', '30m', 'fresh'], [600, 'fresh', 'eyes 12', 'eye'], [6700, 'fresh', '30m', 'fresh']], t); k.draw(t, 600, 6700); }; }, b: eyeNew},
  {id: 's-water', title: 'Water', cap: 'Only the chip asks (shown three times larger too). One click counts a glass. Today it never asks.', tags: ['g', 'd', 'S'], dur: 6600, poster: 2600, H: 210, a: none('Only a +1 in the menu'), b: waterNew},
  {id: 's-pray', title: 'Prayer', cap: 'Calm but it stays: it grows once, in a soft sky light, then waits in the bar until you answer. His prayer clothes are not drawn yet.', tags: ['g', 'w', 'M'], dur: 9600, poster: 4600, stops: [[1700, '10 min before'], [4600, 'At the time'], [7400, 'No answer'], [9400, 'Waiting']], H: 300, alab: 'Earlier proposal, not built', a: prayOld, b: prayNew},
  {id: 's-call', title: 'You are on a call', cap: 'He whispers from the bar. One dot means one break is waiting. The panel comes after the call.', tags: ['g', 'w', 'S'], dur: 9000, poster: 2600, stops: [[2600, 'On a call'], [6400, 'Call over']], H: 280,
    a: oldScene([[0, 'held', '2m', 'held'], [1300, 'held', 'held', 'held'], [4400, 'due', 'now', 'due']], () => old.nudge('owed').replace('Minute 50 · break is due', 'Call over · break owed').replace('Psst. Down here.', "Call's over. You owe me one.").replace("That's 50 minutes. Stand up with me for 5?", 'I kept quiet through the whole thing. 5 minutes, on your feet.'), 4400, 1e9), b: callNew},
  {id: 's-first', title: 'First run', cap: 'He drops in, says who he is and asks what to watch. Then he shows you where he lives by going there.', tags: ['g', 'w', 'M'], dur: 8800, poster: 2800, stops: [[2800, 'Hello'], [5800, 'Choose'], [8400, 'Home']], H: 390,
    a: oldScene([[0, 'fresh', '50m', 'fresh']], () => old.toast('intro', "Hi. I'm Noodle.", 'I live up here and copy your spine. Every 50 minutes we stand up together. Click me for the details.', '', true), 500, 8000), b: introNew},
  {id: 's-set', title: 'Settings', cap: 'Four switches and one choice, with Noodle acting out what the choice means. The numbers move one level down.', tags: ['p', 'd', 'M'], dur: 6800, poster: 6800, H: 520, a: settingsOld, b: settingsNew},
  {id: 's-look', title: 'Make him yours', cap: 'He spins into each outfit on his own stage. Today the button is there but greyed out.', tags: ['q', 'd', 'M'], dur: 7800, poster: 3000, H: 430, a: lookOld, b: lookNew},
  {id: 's-up', title: 'Updates and errors', cap: 'A dot in the bar, then one calm panel for new, working and failed. GNOME stops at the first step.', tags: ['g', 'w', 'S'], dur: 9400, poster: 2600, stops: [[2600, 'New version'], [5000, 'Working'], [7600, 'It failed']], H: 270,
    a: oldScene([[0, 'fresh', '31m', 'fresh']], () => `<div class="app nudge-a"><div class="card" style="width:360px"><div class="kicker mint">Version 0.1.4 is out</div><div class="card-title">There's a newer me on GitHub.</div><div class="card-body" style="font-size:14px">I can't swap myself while I'm running. Download it from the release page, or run git pull && ./install.sh where you keep me.</div><div class="btns"><span class="btn go">See the release</span><span class="btn ghost">Not now</span></div><div class="dim" style="text-decoration:underline">Skip this version</div></div>${fig('due', 172)}</div>`, 700, 8800), b: upNew},
];

// ---------------------------------------------------------------- the bar through a cycle
const minute = t => clamp(t / 7000) * 50;
export const BARS = {dur: 11500, poster: 6800, stops: [[600, 'Minute 5'], [4800, 'Minute 34'], [6200, 'Minute 44'], [7600, 'Due'], [9800, 'Late']]};
export function barOld(sc) { desktop(sc, {chip: false, win: false}); const c = new OldChip(sc), g = h('<div style="position:absolute;left:50%;top:58%;transform:translate(-50%,-50%) scale(3)"></div>'); sc.el.append(g); const c2 = new OldChip({el: g}); c2.el.style.position = 'relative'; c2.el.style.right = '0'; c2.el.style.top = '0'; c2.el.style.background = '';
  return t => { const m = minute(t), l = Math.ceil(50 - m), s = t < 7000 ? (l <= 2 ? ['headsUp', l + 'm', 'warn'] : [m < 22 ? 'fresh' : m < 40 ? 'lean' : 'slump', l + 'm', 'fresh']) : t < 9000 ? ['due', 'now', 'due'] : ['late', `+${Math.floor(3 + (t - 9000) / 700)}m`, 'late']; for (const q of [c, c2]) q.keys([[0, ...s]], t); if (!s[2] || s[2] === 'fresh') c2.el.style.background = '#0b0709'; else c2.el.style.background = ''; }; }
export function barNew(sc) { const c = desktop(sc, {win: false}), g = h('<div style="position:absolute;left:50%;top:58%;transform:translate(-50%,-50%) scale(3)"></div>'); sc.el.append(g); const c2 = bigChip(g);
  return t => { const m = minute(t), l = Math.ceil(50 - m), base = rest({fill: m / 50, face: m < 22 ? 'fresh' : m < 40 ? 'lean' : 'slump'}); const a = t < 5600 ? base : {...base, text: Math.max(l, 1) + 'm'};
    const K = [[0, base], [5600, a], [6720, {...CHIP.soon, text: Math.max(1, l) + 'm'}], [7000, {...CHIP.due, text: 'now'}], [9000, {...CHIP.late, text: `${Math.floor(3 + (Math.max(t, 9000) - 9000) / 700)}m late`}]]; c.keys(K, t); c2.keys(K, t); }; }
export const STATES = [
  ['Most of the hour', ['fresh', '31m', 'fresh'], rest()], ['Last ten minutes', ['slump', '8m', 'fresh'], rest({face: 'slump', text: '8m', fill: .84})], ['Break due', ['due', 'now', 'due'], {...CHIP.due, text: 'now'}], ['Ignored', ['late', '+3m', 'late'], {...CHIP.late, text: '3m late'}],
  ['On a break', ['brk', '4:12', 'brk'], {...CHIP.brk}], ['Eye rest', ['fresh', 'eyes 12', 'eye'], {...CHIP.eye, text: '12'}], ['Water', null, {...rest(), text: 'water?', bg: '#16384f', ink: '#bfe6ff', fc: C.sky}], ['Prayer is near', null, {...CHIP.pray, bg: '#3a3157', ink: '#d9d2ff', face: 'soon', text: 'Asr 9m'}],
  ['Prayer, unanswered', null, {...CHIP.pray, text: 'Asr'}], ['On a call or DND', ['held', 'held', 'held'], {...CHIP.held}], ['Break waiting', ['held', 'held', 'held'], {...CHIP.held, tally: C.pasta}], ['Snoozed', ['snoozed', 'zz 4m', 'warn'], {...CHIP.soon, face: 'snoozed', text: '4m', fill: .4}],
  ['Done for today', ['paused', 'off', 'held'], {...CHIP.off}], ['New version', ['fresh', '31m', 'fresh'], rest({tally: C.mint})],
];

// ---------------------------------------------------------------- the moves, in two gears
export const MOVES = [
  ['Peek', ['260 ms, back', 'colour, 700 ms'], 'A look before anything moves. Calm kinds only tint the chip.'],
  ['Pour', ['420 ms, back', '900 ms, sine'], 'The chip opens downward. He flips out and lands.'],
  ['Hold', ['20 s', 'no limit'], 'Still, except a breath and one draining line.'],
  ['Grow', ['620 ms, in-out', '1100 ms, sine'], 'Never a second popup. The same panel gets bigger.'],
  ['Turn', ['240 ms', '500 ms'], 'New words slide in. The panel does not move.'],
  ['Open', ['700 ms, in-out', 'not used'], 'The panel becomes the screen. Breaks only.'],
  ['Tuck', ['330 ms, in', '700 ms, sine'], 'Back into the chip, so you know where he went.'],
];
export const MDUR = 3000;
export const move = (i, gear) => sc => {
  const chip = desktop(sc, {win: false}), d = new Drop(sc), f = new Fig(sc), b = new Break(sc), W = sc.W - 30, x = sc.W - 98, G = () => gear.calm;
  const A = d.layer('', 'left:16px;top:18px;width:120px'), B2 = d.layer('', 'left:16px;top:18px;width:120px');
  chip.el.style.right = '66px'; sc.el.querySelector('.gclk').textContent = '15:18';
  let last = null;
  return t => {
    const calm = G(), col = calm ? C.lilac : C.pasta, K = calm ? {...CHIP.pray, text: 'Asr'} : {...CHIP.due, text: 'now'}, R = rest(), h1 = 116, H = 100, fl = BAR + h1 - 12;
    if (last !== calm) { last = calm; const w = calm ? ['Asr', 'It is time'] : ['Up!', 'Again.']; A.innerHTML = `<div class="st1">${w[0]}</div>`; B2.innerHTML = `<div class="st1">${w[1]}</div>`; }
    b.set({op: 0}); words(A, 0); words(B2, 0); d.set({w: 0}); f.hide();
    const cl = {x: x - 28, y: BAR - 10, w: 56, h: 10, r: 8}, un = {x: 15, y: BAR, w: W, h: h1, r: 22}, base = calm ? {pose: 'still'} : {pose: 'due'}, pan = (r, o = {}) => d.set(r, {light: {x: x - r.x, y: r.h - 12, r: 80, c: col}, z: 10, ...o});
    const wh = {x, y: fl, h: H, ...base, ...idle(t)};
    if (i === 0) { chip.keys([[0, R], [700, calm ? K : R], [2400, R]], t, calm ? 700 : 260); if (!calm) f.set(t < 700 ? {h: 0} : t < 2200 ? noodleIn(Math.min(t - 700, 480), {x, floor: 150, H: 120}) : {x, y: mix(88, BAR - 8, at(t, 2200, 2380, 'inq')), h: 120, rot: 180, expr: 'nudge', sh: 0}); }
    else if (i === 1) { chip.keys([[0, R], [500, K]], t, calm ? 700 : 260); const u = t - 500, k = u < 0 ? 0 : calm ? at(u, 0, 900, 'sine') : at(u, 400, 820, 'back'); pan(rmix(cl, un, k), {op: k > .01 ? 1 : 0}); if (u > 0) f.set(noodleIn(u, {x, floor: fl, H, ...base, calm})); words(A, calm ? at(u, 650, 1100, 'sine') : at(u, 480, 700)); }
    else if (i === 2) { chip.keys([[0, K]], t); pan(un, {fuse: calm ? null : 1 - t / MDUR, fc: col}); f.set(wh); words(A, 1); }
    else if (i === 3) { chip.keys([[0, K], [900, calm ? K : {...CHIP.late, text: '3m late'}]], t); const k = calm ? at(t, 900, 2000, 'sine') : at(t, 900, 1520, 'back'), S = {x: 15, y: BAR, w: W * .72, h: 84, r: 20}, s2 = {...S, x: 15 + W * .28}, T = {...un, h: 150}; const r = rmix(s2, T, k); pan(r, {edge: calm ? C.lilac : C.tomato, ek: k * .8, light: {x: x - r.x, y: r.h - 12, r: 80, c: calm ? col : k > .5 ? C.tomato : col}}); f.set({x, y: BAR + r.h - 12, h: mix(70, 134, k), ...(calm ? {pose: 'still'} : {from: 'due', pose: 'late', k, expr: k > .5 ? 'panic' : undefined}), ...idle(t)}); }
    else if (i === 4) { chip.keys([[0, K]], t); pan(un); const D = calm ? 500 : 240, p = at(t, 1100, 1100 + D * .5), q = at(t, 1100 + D * .4, 1100 + D); show(A, 1 - p, `translateX(${-24 * p}px)`); show(B2, q, `translateX(${24 * (1 - q)}px)`); f.set({...wh, ...(calm ? {} : {from: 'due', pose: 'watch', k: at(t, 1100, 1400, 'io')})}); }
    else if (i === 5) { chip.keys([[0, K]], t); if (calm) { pan(un); f.set(wh); words(A, 1); return; } const k = at(t, 700, 1400, 'io'), r = rmix(un, {x: 0, y: 0, w: sc.W, h: sc.H, r: 0}, k); pan(r, {att: 1 - k, c: '#2b1424', z: k > 0 ? 40 : 10, light: {x: mix(x, sc.W / 2, k) - r.x, y: mix(h1 - 12, b.floor, k), r: 100, c: col}}); words(A, 1 - at(t, 700, 820)); f.set({x: mix(x, b.x, k), y: mix(fl, b.floor, k), h: mix(H, b.fh, k), from: 'due', pose: 'reach', k, z: 45, ...idle(t)}); b.set({op: at(t, 1350, 1600), ring: at(t, 1500, 3000, 'lin'), title: 'Reach <em>up.</em>'}); }
    else { const a = 1100; chip.keys([[0, K], [a + (calm ? 500 : 280), R]], t); chip.bounce(!calm && t > a + 300 ? Math.exp(-(t - a - 300) / 150) * Math.cos((t - a - 300) / 60) : 0); const v = t - a, k = v < 0 ? 1 : 1 - at(v, calm ? 220 : 110, calm ? 700 : 330, 'inq'); pan(rmix(cl, un, k), {op: k > .01 ? 1 : 0}); f.set(v < 0 ? wh : noodleOut(v, {x, floor: fl, H, ...base, calm})); words(A, 1 - at(v, 0, 120)); }
  };
};
