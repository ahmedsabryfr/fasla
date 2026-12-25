/* Puts the mocks on the page: the three directions on one clock, the build, the bar, the moves, the pairs. */
import {Scene, Player, Chip, h, reduced, resetText, LOOK} from './kit.js';
import {HERO, dirA, dirB, dirC, BUILD, buildNew, buildOld} from './flow.js';
import {PAIRS, BARS, barOld, barNew, STATES, MOVES, MDUR, move, bigChip} from './surfaces.js';
import {OldChip} from './today.js';

const $ = (q, r = document) => r.querySelector(q);
const root = document.documentElement;

// theme
const tb = $('.themebtn'), modes = ['auto', 'light', 'dark']; let m = 0;
tb.onclick = () => { m = (m + 1) % 3; if (m) root.dataset.theme = modes[m]; else delete root.dataset.theme; tb.textContent = 'Theme: ' + modes[m]; };

await Promise.all(['600 14px Fredoka', '700 14px Fredoka', '600 14px Nunito', '700 14px Nunito'].map(f => document.fonts.load(f))).catch(() => {});
resetText();

// 1. three directions
new Player($('#hero-ctl'), [[dirA, 'dir-a'], [dirB, 'dir-b'], [dirC, 'dir-c']].map(([mount, id]) => new Scene($('#' + id), {min: 400, max: 460, H: innerWidth < 760 ? 214 : 296, mount})), {...HERO, poster: 4600, loop: true, rest: 500, label: 'the three directions'});

// 2. the build, new or today on the same clock
{
  const hn = $('#build-new'), ho = $('#build-old'), H = W => W < 700 ? 560 : 600;
  const s1 = new Scene(hn, {min: 460, H, mount: buildNew}), s2 = new Scene(ho, {min: 460, H, mount: buildOld});
  const p = new Player($('#build-ctl'), [s1, s2], {...BUILD, poster: 9600, label: 'the hour'});
  const bs = document.querySelectorAll('#build-seg button');
  const pick = v => { ho.style.display = v === 'old' ? '' : 'none'; hn.style.display = v === 'new' ? '' : 'none'; bs.forEach(b => b.setAttribute('aria-pressed', b.dataset.v === v)); for (const s of [s1, s2]) if (!s.cw || s.host.clientWidth !== s.cw) s.fit(); p.go(p.t); };
  bs.forEach(b => { b.onclick = () => pick(b.dataset.v); }); pick('new');
}

// 3. moves
{
  const gear = {calm: false}, ps = [], g = $('#moves');
  MOVES.forEach(([n, d, c], i) => {
    const e = h(`<div class="move"><div class="scene"></div><div></div><h3>${n}<small></small></h3><p>${c}</p></div>`); g.append(e);
    e._d = d; const s = new Scene(e.children[0], {min: 250, max: 300, H: 214, mount: move(i, gear)}); ps.push(new Player(e.children[1], [s], {dur: MDUR, poster: 1900, loop: true, rest: 700, slim: true, label: n}));
  });
  const bs = document.querySelectorAll('#gear button');
  const set = v => { gear.calm = v === 'calm'; bs.forEach(b => b.setAttribute('aria-pressed', b.dataset.v === v)); [...g.children].forEach(e => { $('small', e).textContent = e._d[gear.calm ? 1 : 0]; }); ps.forEach(p => { if (reduced.matches) p.go(p.t); else { p.t = 0; p.go(0); p.play(); } }); };
  bs.forEach(b => { b.onclick = () => set(b.dataset.v); }); set('lively');
}

// 4. the bar
{
  const o = {min: 340, H: 170};
  new Player($('#bar-ctl'), [new Scene($('#bar-old'), {...o, mount: barOld}), new Scene($('#bar-new'), {...o, mount: barNew})], {...BARS, label: 'an hour in the bar'});
  const g = $('#states');
  for (const [n, a, b] of STATES) {
    const e = h(`<div class="state"><span>${n}</span><span class="slot">${a ? '' : '<span class="none">nothing</span>'}</span><span class="slot"></span></div>`); g.append(e);
    if (a) { const c = new OldChip({el: e.children[1]}); c.keys([[0, ...a]], 0); Object.assign(c.el.style, {position: 'static', opacity: 1}); }
    const c = bigChip(e.children[2]); c.put(b, b, 1);
  }
}

// 5. the pairs
{
  const T = {g: ['ok', 'GNOME ok'], d: ['ok', 'Desktop ok'], w: ['gap', 'Desktop: workaround'], p: ['gap', 'GNOME: system rows, a picture of him'], q: ['gap', 'GNOME: a picture that swaps, no spin'], S: ['', 'Small'], M: ['', 'Medium'], L: ['', 'Large']}, g = $('#pairs');
  for (const p of PAIRS) {
    const e = h(`<section class="surf2" id="${p.id}"><h3>${p.title}</h3><p class="cap">${p.cap}</p><div class="pbox"><div class="pair"><div><div class="plab">${p.alab || 'Today'}</div><div class="scene"></div></div><div><div class="plab new">New</div><div class="scene"></div></div></div><div></div></div><div class="tags">${p.tags.map(t => `<span class="tag ${T[t][0]}">${T[t][1]}</span>`).join('')}</div></section>`); g.append(e);
    const s = e.querySelectorAll('.scene'), o = {min: 440, H: p.H};
    new Player($('.pbox', e).lastElementChild, [new Scene(s[0], {...o, mount: p.a}), new Scene(s[1], {...o, mount: p.b})], {dur: p.dur, poster: p.poster, stops: p.stops, label: p.title});
  }
}

// 6. sounds, made here from sine waves: nothing is loaded
{
  let ac; const S = {knock: [[0, 190, .09, .5], [.16, 170, .1, .5]], done: [[0, 523, .25, .22], [.12, 659, .25, .22], [.24, 784, .5, .22]], calm: [[0, 392, 1.6, .16], [.02, 588, 1.4, .07]]};
  document.querySelectorAll('.snd button').forEach(b => { b.onclick = () => { ac ||= new AudioContext(); ac.resume(); const t = ac.currentTime + .03; for (const [at, f, d, v] of S[b.dataset.s]) { const o = ac.createOscillator(), g = ac.createGain(); o.type = 'sine'; o.frequency.value = f; if (b.dataset.s === 'knock') o.frequency.exponentialRampToValueAtTime(f * .6, t + at + d); g.gain.setValueAtTime(0, t + at); g.gain.linearRampToValueAtTime(v, t + at + .008); g.gain.exponentialRampToValueAtTime(.0001, t + at + d); o.connect(g).connect(ac.destination); o.start(t + at); o.stop(t + at + d + .05); } }; });
}

// 7. decisions: my picks are ticked, the line at the bottom is the answer to send
{
  const ds = [...document.querySelectorAll('.dq')], out = $('#ans'); const upd = () => { out.textContent = ds.map((d, i) => `${i + 1}${$('input:checked', d).value}`).join(' '); };
  ds.forEach((d, i) => { d.querySelectorAll('label').forEach((l, j) => { const v = 'ABC'[j]; l.innerHTML = `<input type="radio" name="q${i}" value="${v}" ${j ? '' : 'checked'}><span><b>${v}.</b> ${l.innerHTML}</span>`; }); $('legend', d).prepend(`${i + 1}. `); d.onchange = upd; }); upd();
  $('#copy').onclick = async e => { const b = e.currentTarget; try { await navigator.clipboard.writeText(out.textContent); b.textContent = 'Copied'; } catch { const r = document.createRange(); r.selectNodeContents(out); getSelection().removeAllRanges(); getSelection().addRange(r); b.textContent = 'Selected'; } setTimeout(() => { b.textContent = 'Copy'; }, 1500); };
}
root.dataset.ready = '1';
