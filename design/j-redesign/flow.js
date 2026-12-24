/* The three directions and the long build, each a picture drawn from the time alone. */
import {C, CHIP, NX, BAR, LAND, Fig, Drop, Break, desktop, h, at, span, mix, show, clamp, idle, noodleIn, noodleOut, under, closed, rmix, alpha, I} from './kit.js';
import {old, OldChip, OldCard, fill} from './today.js';

/* Hang: a panel that pours out of the chip with Noodle on it, holds, and tucks back in. Returns how visible the words
   are. Every reminder in the new design is this one function with other numbers. */
export function hang(sc, d, f, t, {t0 = 0, t1 = 1e9, w, hh, H = hh - 30, pose = 'due', expr, calm = false, edge, ek = 1, c = C.plum, lc = C.pasta, fuse = null, fc = lc, nx = NX(sc), live, floor = BAR + hh - 16}) {
  const u = t - t0, v = t - t1;
  if (u < 0 || v > 700) { d.set({w: 0}); f && f.hide(); return 0; }
  w = Math.min(w, sc.W - 30);
  let k = calm ? at(u, 0, 900, 'sine') : at(u, 400, 820, 'back');
  if (v >= 0) k = 1 - at(v, calm ? 220 : 110, calm ? 700 : 330, 'inq');
  const lit = calm ? at(u, 500, 1900, 'sine') : at(u, LAND - 60, LAND + 160);
  d.set(rmix(closed(sc), under(sc, w, hh), k), {op: k > .01 ? 1 : 0, edge, ek: edge ? ek * lit : 0, c, fuse, fc, light: {x: nx - (sc.W - 24 - w), y: hh - 14, r: H * .85, c: lc, k: lit}});
  if (f) {
    let s = v >= 0 ? noodleOut(v, {x: nx, floor, H, pose, expr, calm}) : noodleIn(u, {x: nx, floor, H, pose, expr, calm});
    if (live && v < 0 && u > (calm ? 1100 : LAND + 420)) s = {...s, sy: 1, blink: 0, ...live(u)};
    f.set(s);
  }
  return v >= 0 ? 1 - at(v, 0, 120) : calm ? at(u, 650, 1100, 'sine') : at(u, 480, 700);
}
export const words = (l, o, dy = 8) => show(l, o, `translateY(${(1 - o) * dy}px)`);
export const step = (t, list) => { let r = list[0]; for (const s of list) if (t >= s[0]) r = s; return r; };

// ---------------------------------------------------------------- the three directions, same moments
export const HERO = {dur: 10400, stops: [[1700, 'In the bar'], [4600, 'A break is due'], [8000, 'The break']]};
const heroChip = [[0, {...CHIP.rest, fill: .2}], [500, {...CHIP.rest, fill: .5}], [1000, {...CHIP.rest, face: 'lean', fill: .75}], [1500, {...CHIP.rest, face: 'slump', text: '3m', fill: .94}],
  [2400, {...CHIP.due, text: 'now'}], [5700, {...CHIP.brk, text: ''}], [9700, {...CHIP.rest, text: '', fill: .02}]];

export function dirA(sc) { // out of the bar: no panels, he does everything
  const chip = desktop(sc), dim = h('<div class="shade" style="z-index:15"></div>'), f = new Fig(sc);
  sc.el.append(dim);
  const b = h('<div class="bubble" style="z-index:21">Up. Both of us.</div>'), bt = h('<div class="dl" style="z-index:21"><span class="b1">Stand up</span></div>'), b2 = h('<div class="bubble" style="z-index:21">Reach up. Higher.</div>');
  sc.el.append(b, bt, b2);
  const x0 = sc.W - 100, x1 = sc.W * .62, fl = sc.H - 18, H = sc.H * .66;
  Object.assign(b.style, {right: sc.W - x0 + H * .24 + 'px', top: fl - H * .84 + 'px'}); Object.assign(bt.style, {right: sc.W - x0 + H * .24 + 12 + 'px', top: fl - H * .84 + 56 + 'px'});
  Object.assign(b2.style, {right: sc.W - x1 + H * .34 + 'px', top: fl - H * .62 + 'px'});
  return t => {
    chip.keys(heroChip, t);
    const go = at(t, 5600, 6200, 'io'), out = t - 9300, x = mix(x0, x1, go), dk = go * (1 - at(t, 9300, 9700));
    dim.style.visibility = dk > .01 ? 'visible' : 'hidden'; dim.style.background = `radial-gradient(${H * .75}px ${H * .72}px at ${x}px ${fl - H * .45}px, rgba(29,15,26,0) 60%, rgba(29,15,26,${.84 * dk}) 100%)`;
    if (out >= 0) f.set(noodleOut(out, {x, floor: fl, H, pose: 'standing', tox: x0}));
    else if (t < 5600) f.set(noodleIn(t - 2400, {x: x0, floor: fl, H, pose: 'due'}));
    else if (t < 6200) f.set({x, y: fl - Math.sin(go * Math.PI) * 26, h: H, from: 'due', pose: 'standing', k: go});
    else f.set({x, y: fl, h: H, anim: 'reach', ms: t - 6200 + 300});
    const o = span(t, 3400, 5500), p = span(t, 6500, 9200); show(b, o, `scale(${mix(.7, 1, at(t, 3400, 3640, 'back'))})`); words(bt, span(t, 3560, 5480)); show(b2, p, `scale(${mix(.7, 1, at(t, 6500, 6740, 'back'))})`);
  };
}
export function dirB(sc) { // the tide: one quiet line that rises
  const chip = desktop(sc, {}), band = h('<div class="shade" style="z-index:14;bottom:auto;visibility:visible;overflow:hidden"></div>');
  sc.el.append(band);
  const due = h(`<div class="dl" style="z-index:15;left:18px;right:16px;top:${BAR + 11}px;display:flex;align-items:center;gap:12px"><span class="st1" style="flex:1;font-size:19px">Time to stand up</span><span class="b2">5 more</span><span class="b1">Start</span></div>`);
  const brk = h(`<div class="dl" style="z-index:15;left:0;right:0;top:${sc.H * .36}px;text-align:center"><div class="st1 huge">Reach up.</div><div class="st2">Your screen comes back as this drains.</div></div>`);
  sc.el.append(due, brk);
  return t => {
    chip.keys(heroChip, t);
    const fillw = at(t, 0, 2300, 'lin'), o1 = at(t, 2400, 2900), o2 = at(t, 5600, 6500, 'io'), dr = at(t, 6900, 9700, 'lin');
    const H = t < 5600 ? mix(3, 62, o1) : mix(mix(62, sc.H - BAR, o2), 3, dr);
    Object.assign(band.style, {top: BAR + 'px', height: H + 'px', width: t < 2400 ? fillw * 100 + '%' : '100%', opacity: 1,
      background: t < 2400 ? C.pasta : `linear-gradient(180deg, rgba(67,36,59,.97), rgba(42,21,36,.97))`, boxShadow: `inset 0 -3px 0 ${o2 > .1 ? C.mint : C.pasta}`});
    words(due, span(t, 2620, 5500), -8); words(brk, span(t, 6200, 8300));
  };
}
export function dirC(sc) { // one stage: the bar opens
  const chip = desktop(sc), d = new Drop(sc), f = new Fig(sc), b = new Break(sc);
  const w = Math.min(sc.W - 30, 390), hh = 158, l = d.layer('<div class="st1">Up.<br>Both of us.</div><div class="sb"><span class="b1">Stand up</span></div>', 'left:22px;top:20px;width:200px');
  const card = under(sc, w, hh), full = {x: 0, y: 0, w: sc.W, h: sc.H, r: 0};
  return t => {
    chip.keys(heroChip, t);
    if (t < 5600) { b.set({op: 0}); words(l, hang(sc, d, f, t, {t0: 2400, w, hh, fuse: 1 - at(t, 3500, 7000, 'lin')})); d.el.style.zIndex = 10; return; }
    const k = at(t, 5600, 6300, 'io'), z = at(t, 9300, 9800, 'io');
    words(l, 1 - at(t, 5600, 5720));
    d.set(z > 0 ? rmix(full, closed(sc), z) : rmix(card, full, k), {att: 1 - k, c: '#2b1424', a: mix(1, .94, k), op: z >= 1 ? 0 : 1, z: 40, light: {x: mix(NX(sc) - card.x, sc.W / 2, k), y: mix(hh - 14, b.floor, k), r: mix(110, sc.H * .62, k), c: C.pasta, k: 1 - z}});
    const x = mix(NX(sc), b.x, k), y = mix(BAR + hh - 16, b.floor, k), H = mix(hh - 30, b.fh, k);
    if (t >= 9300) f.set({...noodleOut(t - 9300, {x: b.x, floor: b.floor, H: b.fh, pose: 'standing', tox: NX(sc)}), z: 45});
    else if (t < 6300) f.set({x, y: y - Math.sin(k * Math.PI) * 20, h: H, from: 'due', pose: 'standing', k, z: 45});
    else f.set({x, y, h: H, anim: 'reach', ms: t - 6300 + 200, z: 45});
    b.set({op: at(t, 6150, 6450) * (1 - at(t, 9250, 9400)), ring: at(t, 6300, 9250, 'lin'), title: 'Reach <em>up.</em>', sub: '', dy: (1 - at(t, 6150, 6450)) * 12});
  };
}

// ---------------------------------------------------------------- the build: fifty minutes to a break and back
const B = {soon: 1100, card: 3200, fold: 6400, big: 8000, last: 10900, warn: 13700, open: 16200, done: 23600, shut: 25500, end: 27000};
export const BUILD = {dur: B.end, stops: [[1900, '2 min before'], [4900, 'Due'], [7200, 'Ignored'], [9600, '3 min late'], [12700, '8 min late'], [15000, 'Warning'], [20500, 'Break'], [24600, 'Done']]};
const STEPS = [[B.open + 700, 'standUp', 'Stand <em>up.</em>', 'All the way.', 1500], [B.open + 2300, 'reach', 'Reach <em>up.</em>', 'Both arms. Higher.', 300], [B.open + 4800, 'sideLean', 'Lean <em>over.</em>', 'Let your arm pull you.', 700], [B.done, 'celebrate', 'You look <em>taller.</em>', 'Your screen is back.', 200]];

export function buildNew(sc) {
  const chip = desktop(sc), shade = h('<div class="shade" style="z-index:8"></div>'); sc.el.append(shade);
  const d = new Drop(sc), f = new Fig(sc), b = new Break(sc);
  const small = sc.W < 700, w1 = Math.min(sc.W - 30, 440), h1 = 184, w2 = Math.min(sc.W - 30, 570), h2 = 236, w3 = Math.min(sc.W - 40, 640), h3 = 300;
  const st = 'left:24px;top:24px;';
  const l1 = d.layer('<div class="st1">Up. Both of us.</div><div class="st2">That was 50 minutes.</div><div class="sb"><span class="b1">Stand up</span><span class="b2">5 min <em><i></i><i></i></em></span></div>', st + 'width:260px');
  const l2 = d.layer(`<div class="st1 big pasta">Still here?<br>Me too.</div><div class="st2">I came out of the bar for this.</div><div class="sb"><span class="b1">Stand up</span><span class="b2">${small ? '5' : 'Last 5'} min <em><i></i><i class="o"></i></em></span></div>`, `left:24px;top:38px;width:${w2 - 170}px`);
  const l3 = d.layer(`<div class="st1 huge">Final notice.</div><div class="st2" style="font-size:17px">One of us has to stand up.<br>I already am.</div><div class="sb"><span class="b1">Stand up</span><span class="lk">Skip it</span></div>`, `left:30px;top:66px;width:${w3 - 210}px`);
  const l4 = d.layer('<div class="st1" style="font-size:24px">Break screen in</div><div class="st1 pasta cnt" style="font-size:96px;line-height:1.05">10</div><div class="sb" style="margin-top:6px"><span class="b1">Go now</span><span class="b2">In a call</span></div>', `left:30px;top:40px;width:${w3 - 210}px`);
  const cnt = l4.querySelector('.cnt');
  const r2 = under(sc, w2, h2), r3 = {x: (sc.W - w3) / 2, y: (sc.H - h3) / 2 + 10, w: w3, h: h3, r: 32}, full = {x: 0, y: 0, w: sc.W, h: sc.H, r: 0};
  const n3 = {x: r3.x + w3 - (small ? 96 : 118), y: r3.y + h3 - 18, H: 268};
  const keys = [[0, {...CHIP.rest, face: 'slump', text: '3m', fill: .94}], [B.soon, {...CHIP.soon, text: '2m'}], [B.card, {...CHIP.due, text: 'now'}], [B.big, {...CHIP.late, text: '3m late'}], [B.last, {...CHIP.late, text: '8m late'}], [B.open, {...CHIP.brk, text: ''}], [B.shut + 350, {...CHIP.rest, text: '', fill: 0}]];
  return t => {
    chip.keys(keys, t); chip.bounce(t > B.shut + 380 ? Math.exp(-(t - B.shut - 380) / 160) * Math.cos((t - B.shut - 380) / 60) : 0);
    // the room: nothing until the last call, then it dims and warms from the edges
    const room = at(t, B.last, B.last + 900, 'sine') * (1 - at(t, B.open, B.open + 600)), heat = room * (.75 + .25 * Math.cos((t - B.last) / 1700 * Math.PI * 2));
    shade.style.visibility = room > .01 ? 'visible' : 'hidden'; shade.style.background = `rgba(29,15,26,${.5 * room})`; shade.style.boxShadow = `inset 0 0 ${sc.W * .12}px ${alpha(C.tomato, .75 * heat)}`;
    for (const l of [l1, l2, l3, l4]) words(l, 0);
    b.set({op: 0});
    if (t < B.card) { d.set({w: 0}); // a look, and back up
      const u = t - B.soon; f.set(u < 0 ? {h: 0} : u < 1500 ? noodleIn(Math.min(u, 480), {x: NX(sc), floor: 200, H: 158}) : {x: NX(sc), y: mix(88, BAR - 8, at(u, 1500, 1680, 'inq')), h: 158, rot: 180, pose: 'neutral', expr: 'nudge', sh: 0});
      return; }
    if (t < B.fold + 420) { words(l1, hang(sc, d, f, t, {t0: B.card, t1: B.fold, w: w1, hh: h1, H: 160, fuse: 1 - at(t, B.card + 900, B.fold, 'lin')})); return; }
    if (t < B.last) { // ignored: the panel folds, he stays, hanging. Then the same panel again, bigger
      const u = t - B.big;
      if (u < 0) { d.set({w: 0}); const p = noodleIn(clamp(t - B.fold - 420, 0, 480), {x: NX(sc), floor: 0, H: 158}); f.set({...p, rot: 180 + Math.sin((t - B.fold) / 300) * 5, expr: 'suspicious', blink: 0}); return; }
      words(l2, hang(sc, d, f, t + 480, {t0: B.big, w: w2, hh: h2, H: 206, pose: 'late', expr: 'panic', edge: C.tomato, ek: .55, lc: C.tomato, live: q => ({anim: 'panic', ms: q})}));
      return; }
    if (t < B.open) { // it lets go of the bar and comes to the middle
      const k = at(t, B.last, B.last + 620, 'io'), q = at(t, B.warn, B.warn + 260);
      d.set(rmix(r2, r3, k), {att: 1 - k, c: C.deep, edge: C.tomato, ek: mix(.55, 1, k), light: {x: mix(NX(sc) - r2.x, n3.x - r3.x, k), y: mix(h2 - 14, h3 - 16, k), r: mix(170, 220, k), c: C.tomato}, fuse: t < B.warn ? null : 1 - at(t, B.warn, B.open, 'lin'), fc: C.tomato, z: 10});
      words(l2, 1 - at(t, B.last, B.last + 130)); words(l3, at(t, B.last + 420, B.last + 660) * (1 - at(t, B.warn, B.warn + 120))); words(l4, at(t, B.warn + 130, B.warn + 350));
      cnt.textContent = Math.max(1, Math.ceil(10 * (1 - at(t, B.warn, B.open, 'lin'))));
      const x = mix(NX(sc), n3.x, k), y = mix(BAR + h2 - 16, n3.y, k) - Math.sin(k * Math.PI) * 30, H = mix(206, n3.H, k);
      f.set(k < 1 ? {x, y, h: H, from: 'late', pose: 'hip', k, expr: 'deadpan', sh: 1 - Math.sin(k * Math.PI)} : q > 0 ? {x, y, h: H, anim: 'tapWatch', ms: t - B.warn} : {x, y, h: H, pose: 'hip', expr: 'deadpan', ...idle(t)});
      return; }
    const k = at(t, B.open, B.open + 700, 'io'), z = at(t, B.shut, B.shut + 480, 'io'), s = step(t, STEPS), done = t >= B.done;
    words(l4, 1 - at(t, B.open, B.open + 120));
    d.set(z > 0 ? rmix(full, closed(sc), z) : rmix(r3, full, k), {att: 0, c: '#2b1424', a: mix(1, .94, k), op: z >= 1 ? 0 : 1, z: 40, edge: C.tomato, ek: 1 - k, light: {x: mix(n3.x - r3.x, sc.W / 2, k), y: mix(h3 - 16, b.floor, k), r: mix(220, sc.H * .62, k), c: C.pasta, k: 1 - z}});
    if (t >= B.shut) f.set({...noodleOut(t - B.shut, {x: b.x, floor: b.floor, H: b.fh, pose: 'standing', tox: NX(sc)}), z: 45});
    else if (k < 1) f.set({x: mix(n3.x, b.x, k), y: mix(n3.y, b.floor, k) - Math.sin(k * Math.PI) * 24, h: mix(n3.H, b.fh, k), from: 'hip', pose: 'standing', k, z: 45});
    else f.set(s[1] === 'standUp' ? {x: b.x, y: b.floor, h: b.fh, pose: 'standing', expr: 'proud', ...idle(t), z: 45} : {x: b.x, y: b.floor, h: b.fh, anim: s[1], ms: t - s[0] + s[4], z: 45});
    const o = Math.min(at(t, s[0] - 80, s[0] + 180), t < B.done ? 1 - at(t, (step(t + 170, STEPS)[0] || 0) - 170, step(t + 170, STEPS)[0], 'lin') * (step(t + 170, STEPS) !== s ? 1 : 0) : 1) * (1 - at(t, B.shut - 60, B.shut + 80));
    const nx = STEPS[STEPS.indexOf(s) + 1], e = nx ? nx[0] : B.shut;
    b.set({op: k < .8 ? 0 : o, ring: done ? 1 : at(t, s[0], e, 'lin'), title: s[2], sub: s[3], top: done ? '' : `${['5:00', '4:40', '4:10'][STEPS.indexOf(s)]}`, dy: (1 - o) * 10});
  };
}
export function buildOld(sc) {
  desktop(sc, {chip: false}); const chip = new OldChip(sc);
  const grey = h('<div class="shade" style="z-index:8;backdrop-filter:saturate(.08)"></div>'), glow = h('<div class="shade" style="z-index:9;box-shadow:inset 0 0 120px rgba(255,111,97,.95)"></div>'); sc.el.append(grey, glow);
  const a = new OldCard(sc, old.nudge()), n = new OldCard(sc, old.nag()), p = new OldCard(sc, old.press(), 'center');
  const wide = sc.W > 700, tk = fill(sc, old.take(wide), wide ? 1440 : 760, wide ? 810 : 1010), e = new OldCard(sc, old.toast('done', 'Break done. You look taller.', '', '', true));
  const keys = [[0, 'slump', '3m', 'fresh'], [B.soon, 'headsUp', '2m', 'warn'], [B.card, 'due', 'now', 'due'], [B.big, 'late', '+3m', 'late'], [B.last, 'late', '+8m', 'late'], [B.open, 'brk', '4:30', 'brk'], [B.done, 'fresh', '50m', 'fresh']];
  return t => {
    chip.keys(keys, t); a.draw(t, B.card, B.fold); n.draw(t, B.big, B.last); p.draw(t, B.last, B.open); e.draw(t, B.done, B.done + 2600);
    const on = t >= B.last && t < B.open;
    grey.style.visibility = glow.style.visibility = on ? 'visible' : 'hidden'; grey.style.opacity = at(t, B.last, B.last + 2600, 'sine'); glow.style.opacity = on ? .72 + .28 * Math.cos((t - B.last) / 900 * Math.PI) : 0;
    tk.draw(at(t, B.open, B.open + 450) * (1 - at(t, B.done, B.done + 350, 'inq')));
  };
}
