/* takeover.html: builds every mock on the page and runs the players. Each mock screen is built at its own virtual
   size (e.g. 1440 x 900) with --u = 1% of its height, then scaled to the column. Figures are the real rig
   (takeover-figs.js). Nothing here touches the apps. */
import {start, mount, fitAll, fitScreen} from './takeover-figs.js';
import {ALL_ANIMS} from './takeover-anims.js';

// ================================================================ the break
// A 5-minute break: five stretches, then the rest is a walk. Lengths fit the engine's 5-minute default.
export const STEPS = [
  {do: 'Stand up. <em>All the way.</em>', short: 'Stand up', coach: 'Push off the desk. Feet flat. Tall.', sec: 20, anim: 'standUp', pose: 'standing'},
  {do: 'Reach for <em>the ceiling.</em>', short: 'Reach up', coach: 'Up on your toes. Two slow breaths at the top.', sec: 30, anim: 'reach', pose: 'reach'},
  {do: 'Lean left, <em>lean right.</em>', short: 'Lean left and right', coach: 'Slowly. Let your arm pull you over.', sec: 40, anim: 'sideLean', pose: 'side'},
  {do: 'Arm across <em>your chest.</em>', short: 'Arm across your chest', coach: 'Hold it with the other hand. Then swap.', sec: 40, anim: 'crossArm', pose: 'shoulder'},
  {do: 'Ease <em>your neck.</em>', short: 'Ease your neck', coach: 'Ear to shoulder, then chin down. No rolling.', sec: 30, anim: 'neckTilt', pose: 'neck'},
  {do: 'Now walk somewhere <em>with a door.</em>', short: 'Walk somewhere', coach: 'Come back when the clock runs out.', sec: 0, anim: 'wave', pose: 'wave', walk: true},
];
const TOTAL = 300;

export function at(t, total = TOTAL) {
  let acc = 0;
  t = Math.max(0, Math.min(total, t));
  for (let i = 0; i < STEPS.length; i++) {
    const d = STEPS[i].sec || (total - acc);
    if (t < acc + d || i === STEPS.length - 1) {
      return {t, i, step: STEPS[i], next: STEPS[i + 1] || null, stepLeft: Math.max(0, acc + d - t), stepFrac: Math.min(1, (t - acc) / d),
        left: total - t, frac: t / total, walk: !!STEPS[i].walk, half: t / total >= .5, start: acc};
    }
    acc += d;
  }
}
const mmss = s => `${Math.floor(Math.ceil(s) / 60)}:${String(Math.ceil(s) % 60).padStart(2, '0')}`;
const vbOf = anim => (ALL_ANIMS[anim].viewBox || '0 -14 200 260').split(/\s+/).map(Number);
const r1 = x => Math.round(x * 10) / 10;

// a figure whose feet land at feetY (screen px); centred on cx (or left:50% with st-fig)
function fig(anim, h, feetY, {cx = null, cls = '', label = '', off = 0} = {}) {
  const vb = vbOf(anim);
  const top = feetY - h * (240 - vb[1]) / vb[3];
  const w = h * vb[2] / vb[3];
  const left = cx === null ? '' : `left:${r1(cx - w / 2)}px;`;
  const style = cls.includes('inflow') ? '' : ` style="${left}top:${r1(top)}px"`;
  return `<span class="fig ${cls}" data-anim="${anim}" data-h="${Math.round(h)}" data-fps="${h > 280 ? 40 : 30}"${off ? ` data-off="${off}"` : ''} data-label="${label || 'Noodle, ' + (ALL_ANIMS[anim].title || anim)}"${style}></span>`;
}
const still = (pose, h, extra = '') => `<span class="fig" data-pose="${pose}" data-h="${Math.round(h)}" ${extra}></span>`;
const bust = (pose, h) => `<span class="fig" data-kind="bust" data-pose="${pose}" data-h="${Math.round(h)}" data-nozoom></span>`;
const ico = id => `<svg class="ic" aria-hidden="true" data-nozoom><use href="#${id}"/></svg>`;

// ================================================================ a screen and the work on it
function units(w, h) { const u = h / 100; return {u, k: Math.min(u, w / 130)}; }
export function screen(w, h, inner, cls = '') {
  const {u, k} = units(w, h);
  return `<div class="app scr ${cls}" style="width:${w}px;height:${h}px;--u:${u}px;--k:${k}px">${inner}</div>`;
}

function rng(seed) { let x = seed % 2147483647 || 7; return () => (x = (x * 16807) % 2147483647) / 2147483647; }
const CODE_COLS = ['#c792ea', '#82aaff', '#c3e88d', '#f78c6c', '#89ddff', '#676e95', '#d6deeb', '#ffcb6b'];
function work(kind, w, h, seed = 3) {
  const R = rng(seed * 977), {u} = units(w, h);
  const osbar = `<div class="osbar"><span>● ● ●</span><span>Tue 10:42</span><span><i>50m</i></span></div>`;
  if (kind === 'video') {
    return `<div class="wk-video"><div class="stage-v"></div><div class="slide"><b>Defaults are decisions</b><i></i><i style="width:56%"></i><i style="width:64%"></i></div>
      <div class="speaker"><i class="hd"></i><i class="bd"></i></div><div class="podium"></div>
      <div class="subs"><span>…and that is why the default matters more than the option.</span></div>
      <div class="ctl"><span class="play"></span><span>18:04</span><span class="bar"><i></i></span><span>47:30</span></div></div>`;
  }
  if (kind === 'doc') {
    const lines = Array.from({length: 18}, (_, i) => i % 6 === 5 ? '<i class="gap"></i>' : `<i style="width:${60 + R() * 40 | 0}%"></i>`).join('');
    return `<div class="wk wk-doc">${osbar}<div class="aw"><div class="page"><i class="h"></i>${lines}</div></div></div>`;
  }
  if (kind === 'sheet') {
    let cells = '';
    for (let r = 0; r < 26; r++) for (let c = 0; c < 9; c++) if (R() > .35) cells += `<i style="left:calc(var(--u)*${c * 12 + 1});top:calc(var(--u)*${r * 3 + 1});width:calc(var(--u)*${3 + R() * 7 | 0})"></i>`;
    return `<div class="wk wk-sheet">${osbar}<div class="aw"><div class="tb"></div><div class="grid">${cells}</div></div></div>`;
  }
  // code
  const side = Array.from({length: 14}, (_, i) => `<i style="width:${45 + R() * 50 | 0}%" class="${i === 4 ? 'on' : ''}"></i>`).join('');
  let lines = '';
  const n = Math.floor((h - 10 * u) / (2.15 * u));
  for (let i = 0; i < n; i++) {
    const ind = [0, 1, 1, 2, 2, 3][R() * 6 | 0], toks = 1 + (R() * 4 | 0);
    let t = `<i style="width:calc(var(--u)*2.2);background:#3b3f51"></i><i style="width:calc(var(--u)*${ind * 2.4});background:transparent"></i>`;
    for (let j = 0; j < toks; j++) t += `<i style="width:calc(var(--u)*${2 + R() * 10 | 0});background:${CODE_COLS[R() * CODE_COLS.length | 0]}"></i>`;
    lines += R() > .9 ? '<div class="ln"></div>' : `<div class="ln">${t}</div>`;
  }
  return `<div class="wk wk-code">${osbar}<div class="aw"><div class="side">${side}</div><div class="ed"><div class="tbs"><i></i><i></i><i></i></div>${lines}</div></div></div>`;
}

// ================================================================ the recommended break screen: Stage
const KICK = s => s.forced ? (s.strict ? 'Takeover · strict' : 'Takeover · ignored for 15 min') : 'Break · your 3rd today';
function frostWork(w, h, s, light = false) {
  const {u} = units(w, h);
  const f = light ? `filter:blur(${r1(u * .8)}px) brightness(.85) saturate(.8);transform:scale(1.02)` : `filter:blur(${r1(u * 1.6)}px) brightness(.8) saturate(.75);transform:scale(1.04)`;
  return `<div class="frost" style="${f}">${work(s.work || 'code', w, h, s.seed || 3)}</div>`;
}
function ringSVG(rw, rh, frac, colour) {
  const rx = rw / 2 - 3, ry = rh / 2 - 3, cx = rw / 2, cy = rh / 2;
  const d = `M${cx} ${cy + ry} A${rx} ${ry} 0 1 1 ${cx} ${cy - ry} A${rx} ${ry} 0 1 1 ${cx} ${cy + ry}`;
  return `<svg viewBox="0 0 ${rw} ${rh}" data-nozoom aria-hidden="true"><path d="${d}" fill="rgba(255,201,92,.06)" stroke="rgba(255,242,224,.12)" stroke-width="${r1(rh / 9)}"/>
    <path data-b="ring" d="${d}" fill="none" stroke="${colour}" stroke-width="${r1(rh / 9)}" stroke-linecap="round" pathLength="100" stroke-dasharray="${r1(frac * 100)} 100"/></svg>`;
}
function dock(s, a) {
  const g = Array.from({length: 8}, (_, i) => `<i class="${i < (s.water || 2) ? 'f' : ''}"></i>`).join('');
  const leave = s.strict ? `<span class="strict">Strict: no skipping. A call folds it by itself.</span>`
    : `<button class="db leave ${a.half ? 'counts' : ''}" type="button" data-act="leave" data-hold><span class="fillh"></span>${ico(a.half ? 'i-check' : 'i-exit')}<span>${a.half ? 'Finish now · it counts' : 'Leave early · a skip'}</span></button>`;
  return `<div class="dock" data-b="dock">
    <button class="db" type="button" data-act="next">${ico('i-skip')}Next stretch</button>
    <button class="db water" type="button" data-act="water">${ico('i-drop')}I drank a glass <span class="gl" data-b="gl">${g}</span></button>
    <span class="sep"></span>
    <button class="db" type="button" data-act="meeting">${ico('i-phones')}I'm in a meeting</button>
    ${leave}</div>`;
}
export function stage(w, h, s) {
  const {u, k} = units(w, h), portrait = h > w;
  const a = at(s.t ?? 40);
  const glow = `<div class="st-glow" style="top:${r1(u * 12)}px;width:${r1(u * 80)}px;height:${r1(u * 80)}px"></div>`;
  const top = `<div class="st-top"><span class="st-kick ${s.forced ? 'hot' : ''}">${s.kicker || KICK(s)}</span>
    <span class="st-segs" aria-label="Stretches">${STEPS.map((x, j) => `<i class="${x.walk ? 'walk ' : ''}${j < a.i ? 'done' : ''}">${j === a.i ? `<b data-b="seg" style="width:${r1(a.stepFrac * 100)}%"></b>` : ''}</i>`).join('')}</span>
    <span class="st-left"><span data-b="left">${mmss(a.left)}</span><small>left</small></span></div>`;
  const figH = portrait ? u * 40 : u * 54, feet = portrait ? u * 58 : u * 67;
  const ringW = figH * .62, ringH = figH * .13;
  const wordsTop = feet + u * (portrait ? 4 : 3.4);
  let body = '';
  if (s.phase === 'done') {
    body = `${fig('celebrate', figH * 1.02, feet, {cls: 'st-fig'})}
      <div class="st-words" style="top:${r1(wordsTop)}px"><div class="st-do">Done. <em>You look taller.</em></div>
      <div class="st-chips"><span><b>5 of 5</b> stretches</span><span><b>3rd</b> break today</span><span><b>4 days</b> in a row</span><span><b>${s.water || 2} of 8</b> glasses</span></div>
      <button class="backbtn" type="button" data-act="back">Back to work <small data-b="auto">in 5</small></button></div>`;
  } else if (s.phase === 'held') {
    body = `${fig('shush', figH, feet, {cls: 'st-fig'})}
      <div class="st-words" style="top:${r1(wordsTop)}px"><div class="st-do">Held for <em>your call.</em></div>
      <div class="st-coach">I'll ask again a minute after it ends. This one is still owed.</div></div>`;
  } else {
    const anim = a.step.anim;
    const fh = a.walk ? figH * .82 : figH;
    body = `<div class="st-ring" style="top:${r1(feet - ringH / 2)}px;width:${r1(ringW)}px;height:${r1(ringH)}px">${ringSVG(ringW, ringH, a.walk ? 1 - a.frac : a.stepFrac, a.walk ? '#8fd6ff' : '#7ef0c4')}</div>
      ${fig(anim, fh, feet, {cls: 'st-fig'})}
      <div class="bubble ${s.tease ? '' : 'off'}" data-b="tease" style="left:calc(50% + ${r1(fh * .2)}px);top:${r1(feet - fh * 1.02)}px">That was 14 keys. Your hands aren't on a break either.</div>
      <div class="st-words" style="top:${r1(wordsTop)}px">
        <div class="st-do">${a.step.do}</div>
        ${a.walk ? `<div class="clockbig" data-b="left">${mmss(a.left)}</div>` : `<div class="st-coach"><span>${a.step.coach}</span><b data-b="sl">${mmss(a.stepLeft)}</b></div>`}
      </div>
      ${a.next ? `<div class="st-next"><div class="bw">${bust(a.next.pose, k * 5)}</div><div><div class="t1">Next</div><div class="t2">${a.next.short}</div></div></div>` : ''}
      <div class="st-hint"><span class="kc">Esc</span> hold to leave · move the mouse for more</div>
      ${dock(s, a)}`;
  }
  return screen(w, h, `${frostWork(w, h, s)}<div class="veil plum"></div>${glow}${top}${body}`, `stage ${s.cls || ''} ${s.dock ? 'docked' : ''}`);
}

// the warning before the screen is covered
export function countdown(w, h, s) {
  const {u, k} = units(w, h);
  const n = Math.ceil(s.count ?? 8), tot = s.countTotal || 10;
  const forced = s.forced;
  const btns = forced
    ? `<button class="go" type="button" data-act="start">Start now</button>${s.strict ? '' : '<button class="gh" type="button" data-act="snooze">5 more minutes</button>'}<button class="gh" type="button" data-act="meeting">I'm in a meeting</button>`
    : `<button class="go" type="button" data-act="start">Start now</button><button class="gh" type="button" data-act="notnow">Not now</button>`;
  const card = `<div class="app card cd-card">${fig('tapWatch', k * 22, 0, {cls: 'inflow'})}
    <div class="col"><span class="kk ${forced ? 'hot' : ''}">${forced ? 'Ignored for 15 minutes' : 'You asked for a break'}</span>
      <div class="tt"><span class="n" data-b="cd">${n}</span>${forced ? 'Finish your sentence.' : 'Stand up.'}</div>
      <div class="bd">${forced ? 'Then I cover your screens for 5 minutes. Save what you need.' : 'Let go of the mouse. Your work stays right where it is.'}</div>
      <div class="bt">${btns}</div>
      <div class="fuse"><i data-b="fuse" style="width:${r1(n / tot * 100)}%"></i></div></div></div>`;
  return screen(w, h, `<div class="frost" style="filter:blur(${r1(u * (1 - n / tot) * .8)}px)" data-b="cdfrost">${work(s.work || 'code', w, h, s.seed || 3)}</div><div class="cd-edge"></div>${card}`, 'count');
}

// the hand back: your work, the frost clearing, one small note
export function handback(w, h, s) {
  const {k} = units(w, h);
  return screen(w, h, `${frostWork(w, h, s)}<div class="veil plum"></div>
    <div class="app card toastback" style="right:${r1(k * 3)}px;top:${r1(k * 5)}px">${bust('thumbs', k * 7)}<div><b>Welcome back.</b><span>3 of 4 breaks today. The clock starts again.</span></div></div>`, 'back');
}

// the other screens during a break
export function companion(w, h, s) {
  const {u, k} = units(w, h), portrait = h > w;
  if (s.phase === 'count') return screen(w, h, `${work(s.work || 'doc', w, h, s.seed || 5)}<div class="cd-edge"></div>`);
  if (s.phase === 'back') return screen(w, h, work(s.work || 'doc', w, h, s.seed || 5));
  const a = at(s.t ?? 40);
  const figH = portrait ? u * 30 : u * 40, feet = portrait ? u * 56 : u * 62;
  const anim = s.phase === 'done' ? 'celebrate' : s.phase === 'held' ? 'shush' : a.step.anim;
  const words = s.phase === 'done' ? `<div class="cp-do">Done.</div>` : s.phase === 'held' ? `<div class="cp-do">Held for your call.</div>`
    : `<div class="cp-do">${a.step.short}</div><div class="cp-t" data-b="${a.walk ? 'left' : 'sl'}">${mmss(a.walk ? a.left : a.stepLeft)}</div>`;
  return screen(w, h, `${frostWork(w, h, {...s, work: s.work || 'doc', seed: s.seed || 5})}<div class="veil plum"></div>
    <div class="st-glow" style="top:${r1(feet - figH * 1.05)}px;width:${r1(figH * 1.3)}px;height:${r1(figH * 1.3)}px"></div>
    ${fig(anim, figH, feet, {cls: 'st-fig'})}
    <div class="cp-words" style="top:${r1(feet + u * 3)}px">${words}</div>
    <div class="cp-hint">Click to bring the break here</div>`, 'comp');
}

// ================================================================ the other two directions
export function frosted(w, h, s) {
  const {u} = units(w, h);
  const a = at(s.t ?? 40);
  return screen(w, h, `${frostWork(w, h, s, true)}<div class="veil plum-soft"></div>
    <div class="fr-card"><div class="lft">${fig(a.step.anim, u * 44, 0, {cls: 'inflow'})}</div>
      <div class="rgt"><span class="st-kick">${KICK(s)}</span><div class="do">${a.step.do}</div><div class="co">${a.step.coach}</div>
        <div class="pr"><div class="row"><span>${a.walk ? 'The walk' : `Stretch ${a.i + 1} of 5`}</span><b data-b="sl">${mmss(a.walk ? a.left : a.stepLeft)}</b></div>
        <div class="bar"><i data-b="bar" style="width:${r1(a.frac * 100)}%"></i></div>
        <div class="row"><span>Whole break</span><span data-b="left">${mmss(a.left)}</span></div></div>
        <div class="bt"><span>Next stretch</span><span>I drank a glass</span><span>I'm in a meeting</span><span>Leave early</span></div></div></div>`, 'frosted');
}
const mix = (c1, c2, t) => '#' + [0, 2, 4].map(i => Math.round(parseInt(c1.slice(1 + i, 3 + i), 16) * (1 - t) + parseInt(c2.slice(1 + i, 3 + i), 16) * t).toString(16).padStart(2, '0')).join('');
function skyAt(f) {
  const top = f < .5 ? mix('#1c1033', '#5b2d6e', f * 2) : mix('#5b2d6e', '#f08a6b', (f - .5) * 2);
  const bot = f < .5 ? mix('#3d1e4a', '#d4687a', f * 2) : mix('#d4687a', '#ffd59a', (f - .5) * 2);
  return `linear-gradient(180deg, ${top}, ${bot})`;
}
export function sunrise(w, h, s) {
  const {u} = units(w, h);
  const a = at(s.t ?? 40);
  const sunD = u * 22, sunTop = u * (70 - a.frac * 48);
  const hillTop = u * 72;
  return screen(w, h, `<div class="sun-sky" data-b="sky" style="background:${skyAt(a.frac)}"></div>
    <div class="sun-disc" data-b="sun" style="left:${r1(w * .62 - sunD / 2)}px;top:${r1(sunTop)}px;width:${r1(sunD)}px;height:${r1(sunD)}px"></div>
    <div class="sun-hill" style="left:-25%;width:95%;top:${r1(u * 77)}px;height:${r1(u * 70)}px;background:#3b1a3a"></div>
    <div class="sun-hill" style="left:30%;width:95%;top:${r1(hillTop)}px;height:${r1(u * 80)}px;background:#2a1029"></div>
    ${fig(a.step.anim, u * 40, hillTop + u * 1.2, {cx: w * .74})}
    <div class="sun-words"><span class="k">${KICK(s)}</span><div class="do">${a.step.do.replace(/<\/?em>/g, '')}</div><div class="co">${a.step.coach}</div>
      <div class="sun-dots">${STEPS.map((x, j) => `<i class="${j < a.i ? 'done' : j === a.i ? 'on' : ''}"></i>`).join('')}</div></div>
    <div class="sun-time" data-b="left">${mmss(a.left)}</div>`, 'sunrise');
}

// ================================================================ stand & watch
function swCorner(w, h, s, a) {
  const {u} = units(w, h);
  const anim = s.phase === 'done' ? 'celebrate' : a.step.anim;
  const rs = u * 6.4, r = rs / 2 - u * .45, C = 2 * Math.PI * r;
  const frac = s.phase === 'done' ? 1 : a.walk ? a.frac : a.stepFrac;
  const ring = `<div class="ring"><svg viewBox="0 0 ${r1(rs)} ${r1(rs)}" data-nozoom aria-hidden="true"><circle cx="${rs / 2}" cy="${rs / 2}" r="${r1(r)}" fill="rgba(18,6,14,.6)" stroke="rgba(255,242,224,.14)" stroke-width="${r1(u * .55)}"/><circle data-b="cring" data-c="${r1(C)}" cx="${rs / 2}" cy="${rs / 2}" r="${r1(r)}" fill="none" stroke="#7ef0c4" stroke-width="${r1(u * .55)}" stroke-linecap="round" stroke-dasharray="${r1(C * frac)} ${r1(C)}" transform="rotate(-90 ${rs / 2} ${rs / 2})"/></svg><b data-b="${a.walk ? 'left' : 'sl'}">${s.phase === 'done' ? '✓' : Math.ceil(a.walk ? a.left : a.stepLeft)}</b></div>`;
  const text = s.phase === 'done' ? `<div class="do">Done. Counted as a standing break.</div>`
    : `<div class="do">${a.step.short}</div><div class="meta"><span>${a.walk ? 'The walk' : `Stretch ${a.i + 1} of 5`}</span><span class="dots">${STEPS.map((x, j) => `<i class="${j < a.i ? 'done' : j === a.i ? 'on' : ''}"></i>`).join('')}</span></div>`;
  return `<div class="sw-corner ${s.corner === 'left' ? 'left' : ''}"><div class="pl"><span class="tag">STAND &amp; WATCH</span>${ring}${fig(anim, u * 21, 0, {cls: 'inflow'})}</div><div class="tx">${text}</div>${s.acts ? '<div class="acts"><span>Pause</span><span>I\'m done</span><span>Move</span></div>' : ''}</div>`;
}
function swRail(w, h, s, a) {
  const {u} = units(w, h);
  return `<div class="sw-rail"><span class="k">Stand &amp; watch</span><span class="t" data-b="${a.walk ? 'left' : 'sl'}">${mmss(a.walk ? a.left : a.stepLeft)}</span>
    <div class="pl">${fig(a.step.anim, u * 38, 0, {cls: 'inflow'})}</div><div class="do">${a.step.short}</div>
    <div class="steps">${STEPS.map((x, j) => `<i class="${j < a.i ? 'done' : j === a.i ? 'on' : ''}"></i>`).join('')}</div></div>`;
}
function swLow(w, h, s, a) {
  const {u} = units(w, h);
  return `<div class="sw-low"><div class="pl">${fig(a.step.anim, u * 15, 0, {cls: 'inflow'})}</div>
    <div class="mid"><span class="k">Stand &amp; watch · ${a.walk ? 'the walk' : `stretch ${a.i + 1} of 5`}</span><div class="do">${a.step.short}</div><div class="bar"><i data-b="bar" style="width:${r1(a.frac * 100)}%"></i></div></div>
    <div class="t" data-b="${a.walk ? 'left' : 'sl'}">${mmss(a.walk ? a.left : a.stepLeft)}</div></div>`;
}
export function watch(w, h, s) {
  const {u} = units(w, h);
  const a = at(s.t ?? 40);
  const content = work(s.work || 'video', w, h, s.seed || 3);
  let over = '';
  if (s.phase === 'offer') {
    over = `<div class="app card sw-offer">${fig('tapWatch', u * 15, 0, {cls: 'inflow'})}<div class="col"><span class="kk">Break due · a video is playing</span><b>Stand up and keep watching?</b><div class="bt"><i class="go">Stand &amp; watch</i><i>After the video</i></div></div></div>`;
  } else if (s.phase !== 'none') {
    const v = s.variant || 'corner';
    over = v === 'rail' ? swRail(w, h, s, a) : v === 'lower' ? swLow(w, h, s, a) : swCorner(w, h, s, a);
    if (s.phase === 'ask') over += `<div class="sw-ask" style="bottom:${r1(u * (9 + 26 + 9.5 + 1.6))}px"><b>You're typing. Sat back down?</b><span>A few clicks are fine. Typing means the break is over.</span><div class="bt"><i>Yes, I'm back</i><i class="g">Still standing</i></div></div>`;
  }
  return screen(w, h, `${content}${s.dim ? '<div class="sw-dim"></div>' : ''}${over}`, 'watch');
}
export function eyeBreak(w, h, s) {
  const {u} = units(w, h);
  return screen(w, h, `${work(s.work || 'code', w, h, 3)}<div class="eye-corner">${fig('lookFar', u * 17, 0, {cls: 'inflow'})}<div class="col"><span class="n" data-b="eye">17</span><b>Look far away.</b><span>Something 6 metres off. Keep typing if you like.</span></div></div>`, 'eye');
}

// ================================================================ desks: screens side by side
// mon: {x, base (bottom of the screen body, desk px), w (desk px), vw, vh, lap, label, html}
function monHTML(m, i) {
  const pad = 7, inW = m.w - pad * 2, inH = inW * m.vh / m.vw, H = inH + pad * 2 + (m.lap ? 3 : 0);
  const top = m.base - H;
  const stand = m.lap ? `<i class="deck" style="top:${r1(H)}px"></i>` : `<i class="neck" style="top:${r1(H)}px;height:${r1(474 - m.base - 6)}px"></i><i class="foot" style="top:${r1(474 - m.base + H - 8)}px"></i>`;
  return `<div class="mon ${m.lap ? 'lap' : ''} ${m.cls || ''}" data-mi="${i}" style="left:${r1(m.x)}px;top:${r1(top)}px;width:${r1(m.w)}px;height:${r1(H)}px">
    <div class="bez"><div class="vs" data-vw="${m.vw}" data-vh="${m.vh}"><div class="vs-in">${m.html}</div></div></div>${stand}
    ${m.label ? `<div class="mlab" style="top:-34px">${m.label}</div>` : ''}</div>`;
}
export function desk(mons, extra = '') {
  return `<div class="desk" style="width:1200px;height:520px">${extra}${mons.map(monHTML).join('')}</div>`;
}

// ================================================================ live demos: rebuild on structure change, else update numbers
const demos = [];
const demoIO = new IntersectionObserver(es => { for (const e of es) if (e.target._demo) e.target._demo.vis = e.isIntersecting; }, {rootMargin: '120px'});
function demo(el, build, opts = {}) {
  const d = {el, build, key: '', vis: false, speed: opts.speed ?? 6, off: opts.off ?? 0, state: opts.state || (() => ({})), onBuild: opts.onBuild};
  el._demo = d; demos.push(d); demoIO.observe(el);
  render(d, true);
  return d;
}
function demoT(d) { return ((performance.now() / 1000) * d.speed + d.off) % (TOTAL + 12); }
function render(d, force) {
  const s = d.state(d);
  const t = s.t ?? Math.min(TOTAL, demoT(d));
  const a = at(t);
  const key = JSON.stringify([s.key ?? '', a.i, s.phase]);
  if (force || key !== d.key) {
    d.key = key;
    d.el.innerHTML = d.build({...s, t});
    mount(d.el);
    for (const v of d.el.querySelectorAll('.vs')) fitScreen(v);
    d.onBuild && d.onBuild(d);
  }
  bind(d.el, {...s, t}, a);
}
export function bind(root, s, a) {
  for (const e of root.querySelectorAll('[data-b]')) {
    switch (e.dataset.b) {
      case 'left': e.textContent = mmss(a.left); break;
      case 'sl': e.textContent = e.closest('.ring') ? Math.ceil(a.stepLeft) : mmss(a.stepLeft); break;
      case 'seg': e.style.width = r1(a.stepFrac * 100) + '%'; break;
      case 'ring': e.setAttribute('stroke-dasharray', `${r1((a.walk ? 1 - a.frac : a.stepFrac) * 100)} 100`); break;
      case 'cring': { const C = +e.dataset.c; e.setAttribute('stroke-dasharray', `${r1(C * (a.walk ? a.frac : a.stepFrac))} ${C}`); break; }
      case 'bar': e.style.width = r1(a.frac * 100) + '%'; break;
      case 'sky': e.style.background = skyAt(a.frac); break;
      case 'sun': { const u = parseFloat(e.closest('.scr').style.getPropertyValue('--u')); e.style.top = r1(u * (70 - a.frac * 48)) + 'px'; break; }
    }
  }
}
function tickDemos() {
  for (const d of demos) if (d.vis && d.el.isConnected) render(d, false);
}

// ================================================================ the page's mocks
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

function buildHero() {
  const el = $('#hero-mock');
  if (!el) return;
  demo(el, s => desk([
    {x: 130, base: 400, w: 560, vw: 1440, vh: 900, label: '<b>Main</b> · where you were working', html: stage(1440, 900, {...s, work: 'code'})},
    {x: 760, base: 430, w: 330, vw: 1440, vh: 900, lap: true, label: 'Laptop · a small Noodle, in step', html: companion(1440, 900, {...s, work: 'doc'})},
  ]), {speed: 6, off: 30});
}

// --- part 1: desks
function buildDesks() {
  const one = $('#desk-one');
  if (one) demo(one, s => desk([{x: 330, base: 410, w: 540, vw: 1440, vh: 900, lap: true, label: '<b>One screen</b> · the whole break', html: stage(1440, 900, {...s, work: 'code'})}]), {off: 60});
  const lap = $('#desk-lap');
  if (lap) demo(lap, s => desk([
    {x: 90, base: 390, w: 600, vw: 2560, vh: 1440, label: '<b>Main</b> · external, where your window is', html: stage(2560, 1440, {...s, work: 'code'})},
    {x: 760, base: 430, w: 360, vw: 1440, vh: 900, lap: true, label: 'Laptop · companion', html: companion(1440, 900, {...s, work: 'sheet'})},
  ]), {off: 95});
  const three = $('#desk-three');
  if (three) demo(three, s => desk([
    {x: 40, base: 410, w: 210, vw: 1080, vh: 1920, label: 'Turned on its side', html: companion(1080, 1920, {...s, work: 'doc'})},
    {x: 300, base: 400, w: 560, vw: 2560, vh: 1440, label: '<b>Main</b>', html: stage(2560, 1440, {...s, work: 'code'})},
    {x: 900, base: 400, w: 270, vw: 1920, vh: 1080, label: 'Companion', html: companion(1920, 1080, {...s, work: 'sheet', seed: 9})},
  ]), {off: 130});
  const portrait = $('#desk-portrait');
  if (portrait) demo(portrait, s => desk([
    {x: 160, base: 420, w: 250, vw: 1080, vh: 1920, label: '<b>Main</b> on a turned screen', html: stage(1080, 1920, {...s, work: 'code'})},
    {x: 470, base: 400, w: 570, vw: 2560, vh: 1440, label: 'Companion', html: companion(2560, 1440, {...s, work: 'doc'})},
  ]), {off: 20});
  const dpi = $('#desk-dpi');
  if (dpi) demo(dpi, s => desk([
    {x: 70, base: 400, w: 580, vw: 2560, vh: 1440, label: '<b>27″ 4K at 150%</b> · 2560 × 1440 points', html: stage(2560, 1440, {...s, work: 'code'})},
    {x: 700, base: 400, w: 440, vw: 1920, vh: 1080, label: '24″ 1080p at 100% · 1920 × 1080', html: companion(1920, 1080, {...s, work: 'doc'})},
  ]), {off: 160});
  // the four ways to treat the other screens
  const opt = (id, kind) => {
    const el = $(id);
    if (!el) return;
    demo(el, s => {
      const right = kind === 'mirror' ? stage(1920, 1080, {...s, work: 'doc'}) : kind === 'comp' ? companion(1920, 1080, s)
        : kind === 'dim' ? screen(1920, 1080, `${frostWork(1920, 1080, {work: 'doc', seed: 5})}<div class="veil plum"></div>`) : screen(1920, 1080, work('doc', 1920, 1080, 5));
      return desk([
        {x: 60, base: 420, w: 540, vw: 1920, vh: 1080, html: stage(1920, 1080, {...s, work: 'code'})},
        {x: 640, base: 420, w: 500, vw: 1920, vh: 1080, html: right},
      ]);
    }, {off: 45});
  };
  opt('#opt-mirror', 'mirror'); opt('#opt-comp', 'comp'); opt('#opt-dim', 'dim'); opt('#opt-none', 'none');
}

// the plug-in / unplug desk
function buildHotplug() {
  const box = $('#hotplug');
  if (!box) return;
  const host = $('.hp-desk', box), cap = $('.hp-cap', box);
  const st = {ext: true, lid: false, main: 'ext', fresh: null, note: ''};
  const caps = {
    start: 'A laptop and one monitor. The break is on the monitor, where you were working; the laptop shows the companion.',
    unplugExt: '<b>The monitor is unplugged.</b> The main break moves to the laptop within a second. The clock carries on; nothing restarts. A short line says "Moved here."',
    plugExt: '<b>A monitor is plugged in.</b> It shows your work for a moment, then the companion fades in. The main break stays where it is, so nothing jumps under your eyes.',
    lid: '<b>The lid is closed.</b> The laptop screen no longer exists for the system, so only the monitor counts. If it was the main screen, the main moves.',
    lidOpen: '<b>The lid is open again.</b> The laptop gets the companion.',
  };
  let d;
  const build = s => {
    const extHtml = st.fresh === 'ext' ? screen(2560, 1440, work('code', 2560, 1440, 3)) : st.main === 'ext' ? stage(2560, 1440, {...s, work: 'code'}) : companion(2560, 1440, {...s, work: 'code'});
    const lapHtml = st.lid ? screen(1440, 900, '') : st.fresh === 'lap' ? screen(1440, 900, work('sheet', 1440, 900, 7)) : st.main === 'lap' ? stage(1440, 900, {...s, work: 'sheet', seed: 7}) : companion(1440, 900, {...s, work: 'sheet', seed: 7});
    const mons = [];
    mons.push({x: 90, base: 390, w: 600, vw: 2560, vh: 1440, cls: (st.ext ? '' : 'gone') + (st.fresh === 'ext' ? ' new' : ''), label: st.ext ? (st.main === 'ext' ? '<b>Main</b> · monitor' : 'Monitor · companion') : '', html: extHtml});
    mons.push({x: 760, base: 430, w: 360, vw: 1440, vh: 900, lap: true, cls: st.lid ? 'lidshut' : '', label: st.lid ? 'Lid closed' : st.main === 'lap' ? '<b>Main</b> · laptop' : 'Laptop · companion', html: lapHtml});
    return desk(mons, st.note ? `<div class="toastline">${st.note}</div>` : '');
  };
  d = demo(host, build, {off: 70, state: () => ({key: JSON.stringify(st)})});
  const btn = n => $(`[data-hp="${n}"]`, box);
  function sync() {
    btn('ext').textContent = st.ext ? 'Unplug the monitor' : 'Plug the monitor in';
    btn('lid').textContent = st.lid ? 'Open the lid' : 'Close the lid';
    btn('lid').disabled = !st.ext && !st.lid;
    render(d, true);
  }
  btn('ext').addEventListener('click', () => {
    if (st.ext) { st.ext = false; st.main = 'lap'; st.lid = false; st.note = 'Moved here.'; cap.innerHTML = caps.unplugExt; }
    else {
      st.ext = true; st.fresh = 'ext'; st.note = ''; cap.innerHTML = caps.plugExt;
      setTimeout(() => { st.fresh = null; sync(); }, 1100);
    }
    sync();
  });
  btn('lid').addEventListener('click', () => {
    if (!st.lid) { st.lid = true; if (st.main === 'lap') { st.main = 'ext'; st.note = 'Moved here.'; } else st.note = ''; cap.innerHTML = caps.lid; }
    else { st.lid = false; st.fresh = 'lap'; st.note = ''; cap.innerHTML = caps.lidOpen; setTimeout(() => { st.fresh = null; sync(); }, 1100); }
    sync();
  });
  btn('reset').addEventListener('click', () => { Object.assign(st, {ext: true, lid: false, main: 'ext', fresh: null, note: ''}); cap.innerHTML = caps.start; sync(); });
  cap.innerHTML = caps.start;
  sync();
}

// --- part 2: the three directions
function buildDirections() {
  const a = $('#dir-stage'), b = $('#dir-frost'), c = $('#dir-sun');
  if (a) demo(a, s => stage(1280, 800, {...s, work: 'code'}), {off: 60});
  if (b) demo(b, s => frosted(1280, 800, {...s, work: 'code'}), {off: 60});
  if (c) demo(c, s => sunrise(1280, 800, s), {speed: 10, off: 30});
  const p = $('#stage-portrait');
  if (p) demo(p, s => stage(1080, 1920, {...s, work: 'doc'}), {off: 100});
}

// --- the recommended direction: a player with every state
const STATES = [
  {id: 'warnF', name: 'Warning, overdue', cap: '<b>Before a forced break:</b> 10 seconds of warning over your work. The edges warm up and your work slowly softens. "I&#39;m in a meeting" and one last snooze are here, not on the break itself.', s: {phase: 'count', forced: true, count: 8, countTotal: 10}},
  {id: 'warnC', name: 'Warning, you chose it', cap: '<b>A break you started:</b> 3 seconds to let go of the mouse. "Not now" cancels with no penalty, as today.', s: {phase: 'count', forced: false, count: 3, countTotal: 3}},
  {id: 'arrive', name: 'It arrives', cap: '<b>The arrival:</b> your work blurs and sinks behind a plum veil (0.7 s), then Noodle rises into the light and the words follow. Nothing pops.', s: {phase: 'step', t: 4, arrive: true}},
  {id: 'step', name: 'A stretch', cap: '<b>During a stretch</b> the screen shows three things: Noodle doing it, what to do in big type, and the ring under his feet filling for this step. The whole break is the small time at the top right.', s: {phase: 'step', t: 62}},
  {id: 'dock', name: 'Mouse moved', cap: '<b>Move the mouse</b> (or touch a key) and the controls slide up. They hide again after 3 seconds of stillness, because you are meant to be standing away from the desk. Try the buttons.', s: {phase: 'step', t: 98, dock: true}},
  {id: 'tease', name: 'Typing', cap: '<b>Typing during a break</b> gets a line from Noodle, as today. Keys are not blocked; they are counted.', s: {phase: 'step', t: 128, tease: true}},
  {id: 'half', name: 'Past halfway', cap: '<b>Past halfway</b> the red "Leave early" turns into a mint "Finish now · it counts". Same rule as today&#39;s engine, now visible on the button.', s: {phase: 'step', t: 152, dock: true}},
  {id: 'walk', name: 'The walk', cap: '<b>The last part is a walk.</b> Now the time is what matters, so the clock becomes the biggest thing on the screen, in sky blue, readable from the door.', s: {phase: 'step', t: 214}},
  {id: 'held', name: 'In a meeting', cap: '<b>"I&#39;m in a meeting":</b> Noodle shushes, the break folds away and is owed, exactly like a call starting during a takeover does today.', s: {phase: 'held', t: 120}},
  {id: 'done', name: 'Done', cap: '<b>The end is a moment:</b> a hop with jazz hands, one line, what you did today. "Back to work" hands the screen back; it goes by itself after 5 seconds.', s: {phase: 'done', t: 300}},
  {id: 'back', name: 'Hand back', cap: '<b>The hand back:</b> the veil lifts and your work comes into focus where you left it. One small note in the corner, then nothing.', s: {phase: 'back', t: 300}},
  {id: 'strict', name: 'Forced, strict', cap: '<b>Strict:</b> the same screen, with a hot kicker. No "Leave early" and no snooze. A call or camera still folds it by itself, because that is a real reason. An emergency exit stays: hold Esc for 10 seconds, logged as escaped.', s: {phase: 'step', t: 8, forced: true, strict: true, dock: true}},
  {id: 'eye', name: 'Eye break', cap: '<b>The 20-second eye break never covers anything.</b> Noodle stands in the corner shading his eyes, with a countdown. Same corner and same look as Stand &amp; watch, so the two feel like one family.', s: {phase: 'eye'}},
];
function buildPlayer() {
  const box = $('#player');
  if (!box) return;
  const host = $('.pl-screen', box), cap = $('.statecap', box), bar = $('.statebar', box), clock = $('.pl-clock', box);
  const P = {state: 'step', s: {...STATES[3].s}, playing: false, speed: 10, water: 2, dockUntil: 0, teaseUntil: 0, last: performance.now(), autoBack: 0};
  bar.innerHTML = STATES.map((x, i) => `<button type="button" data-state="${x.id}" aria-pressed="false"><span class="num">${i + 1}</span>${x.name}</button>`).join('');
  const W = 1280, H = 800;
  let key = '';
  function html() {
    const s = {...P.s, water: P.water, work: 'code'};
    if (s.phase === 'count') return countdown(W, H, s);
    if (s.phase === 'back') return handback(W, H, s);
    if (s.phase === 'eye') return eyeBreak(W, H, s);
    if (s.phase === 'none') return screen(W, H, work('code', W, H, 3));
    return stage(W, H, s);
  }
  function draw(force) {
    const a = at(P.s.t ?? 0);
    const k = JSON.stringify([P.s.phase, a.i, P.s.forced, P.s.strict, P.s.phase === 'step' ? a.half : 0, P.water]);
    if (force || k !== key) {
      key = k;
      host.innerHTML = html();
      mount(host);
      const scr = host.firstElementChild;
      if (P.s.arrive) { scr.classList.add('clear'); requestAnimationFrame(() => requestAnimationFrame(() => scr.classList.remove('clear'))); P.s.arrive = false; }
      if (P.s.phase === 'back') requestAnimationFrame(() => requestAnimationFrame(() => scr.classList.add('clear', 'toastin')));
    }
    bind(host, P.s, a);
    const now = performance.now();
    const dk = host.querySelector('[data-b="dock"]');
    if (dk) dk.classList.toggle('on', !!P.s.dock || now < P.dockUntil);
    const hint = host.querySelector('.st-hint'); if (hint) hint.style.opacity = dk && dk.classList.contains('on') ? 0 : 1;
    const nx = host.querySelector('.st-next'); if (nx) nx.style.opacity = dk && dk.classList.contains('on') ? 0 : 1;
    const tz = host.querySelector('[data-b="tease"]'); if (tz) tz.classList.toggle('off', !(P.s.tease || now < P.teaseUntil));
    if (P.s.phase === 'count') {
      const n = Math.max(0, Math.ceil(P.s.count)), e = host.querySelector('[data-b="cd"]'); if (e) e.textContent = n;
      const f = host.querySelector('[data-b="fuse"]'); if (f) f.style.width = r1(Math.max(0, P.s.count) / P.s.countTotal * 100) + '%';
      const fr = host.querySelector('[data-b="cdfrost"]'); if (fr) fr.style.filter = `blur(${r1(8 * (1 - Math.max(0, P.s.count) / P.s.countTotal) * .8)}px)`;
    }
    const au = host.querySelector('[data-b="auto"]'); if (au) au.textContent = 'in ' + Math.max(1, Math.ceil(5 - (P.autoBack || 0)));
    const ey = host.querySelector('[data-b="eye"]'); if (ey) ey.textContent = Math.max(1, Math.ceil(17 - ((now / 1000) % 17)));
    clock.textContent = P.s.phase === 'count' ? `warning, ${Math.max(0, Math.ceil(P.s.count))} s` : P.s.phase === 'step' ? `${mmss(P.s.t)} of 5:00` : P.s.phase;
  }
  function go(id) {
    const x = STATES.find(y => y.id === id);
    P.state = id; P.s = JSON.parse(JSON.stringify(x.s)); P.autoBack = 0;
    for (const b of $$('button', bar)) b.setAttribute('aria-pressed', String(b.dataset.state === id));
    cap.innerHTML = x.cap;
    draw(true);
  }
  function play(on) {
    P.playing = on;
    $('[data-pl="play"]', box).textContent = on ? 'Pause' : 'Play the whole break';
    if (on && (P.s.phase === 'done' || P.s.phase === 'back' || P.s.phase === 'eye' || P.s.phase === 'held')) go('warnF');
  }
  bar.addEventListener('click', e => { const b = e.target.closest('[data-state]'); if (b) { play(false); go(b.dataset.state); } });
  $('[data-pl="play"]', box).addEventListener('click', () => play(!P.playing));
  for (const b of $$('[data-speed]', box)) b.addEventListener('click', () => { P.speed = +b.dataset.speed; for (const c of $$('[data-speed]', box)) c.setAttribute('aria-pressed', String(c === b)); });

  // the mock's own controls
  host.addEventListener('mousemove', () => { if (P.s.phase === 'step') P.dockUntil = performance.now() + 3000; });
  host.addEventListener('keydown', e => {
    if (P.s.phase !== 'step') return;
    if (e.key === 'Escape') return;
    if (e.key.length === 1) { P.teaseUntil = performance.now() + 3500; e.preventDefault(); }
  });
  let holdT = 0;
  host.addEventListener('pointerdown', e => {
    const b = e.target.closest('[data-hold]');
    if (!b) return;
    b.classList.add('holding');
    holdT = setTimeout(() => { b.classList.remove('holding'); finish(at(P.s.t).half ? 'done' : 'skip'); }, 3000);
  });
  const cancelHold = () => { clearTimeout(holdT); for (const b of $$('.holding', host)) b.classList.remove('holding'); };
  host.addEventListener('pointerup', cancelHold); host.addEventListener('pointerleave', cancelHold);
  function finish(how) {
    if (how === 'done') { P.s = {phase: 'done', t: 300}; cap.innerHTML = STATES.find(x => x.id === 'done').cap; }
    else { P.s = {phase: 'back', t: 300}; cap.innerHTML = '<b>Left early, before halfway:</b> it goes on the record as a skip, as today. The screen comes back the same gentle way.'; }
    P.autoBack = 0; draw(true);
  }
  host.addEventListener('click', e => {
    const b = e.target.closest('[data-act]');
    if (!b) return;
    const act = b.dataset.act;
    if (act === 'start') { P.s = {phase: 'step', t: 0, arrive: true, forced: P.s.forced}; cap.innerHTML = STATES[2].cap; }
    else if (act === 'snooze') { P.s = {phase: 'none'}; cap.innerHTML = '<b>Snoozed.</b> The screen stays yours for 5 more minutes. This is the last snooze for this break (2 a break, as today).'; }
    else if (act === 'notnow') { P.s = {phase: 'none'}; cap.innerHTML = '<b>Not now.</b> Nothing was owed yet, so nothing is lost.'; }
    else if (act === 'meeting') { P.s = {phase: 'held', t: P.s.t || 0}; cap.innerHTML = STATES.find(x => x.id === 'held').cap; }
    else if (act === 'next') { const a = at(P.s.t); P.s.t = Math.min(TOTAL - 1, a.start + (a.step.sec || TOTAL) + .01); P.dockUntil = performance.now() + 3000; }
    else if (act === 'water') { P.water = Math.min(8, P.water + 1); P.dockUntil = performance.now() + 3000; }
    else if (act === 'back') { P.s = {phase: 'back', t: 300}; cap.innerHTML = STATES.find(x => x.id === 'back').cap; }
    else return;
    draw(true);
  });

  // time
  function tick() {
    const now = performance.now(), dt = Math.min(.25, (now - P.last) / 1000);
    P.last = now;
    if (host.isConnected && box._vis) {
      if (P.playing) {
        if (P.s.phase === 'count') { P.s.count -= dt * Math.min(P.speed, 2); if (P.s.count <= 0) { P.s = {phase: 'step', t: 0, arrive: true, forced: P.s.forced}; cap.innerHTML = STATES[2].cap; } }
        else if (P.s.phase === 'step') { P.s.t += dt * P.speed; if (P.s.t >= TOTAL) { P.s = {phase: 'done', t: 300}; cap.innerHTML = STATES.find(x => x.id === 'done').cap; } }
        else if (P.s.phase === 'done') { P.autoBack += dt; if (P.autoBack >= 5) { P.s = {phase: 'back', t: 300}; cap.innerHTML = STATES.find(x => x.id === 'back').cap; } }
        else if (P.s.phase === 'back' || P.s.phase === 'none' || P.s.phase === 'held') { P.autoBack += dt; if (P.autoBack > 4) play(false); }
      } else if (P.s.phase === 'done') { P.autoBack = Math.min(4.9, P.autoBack + dt * .2); }
      draw(false);
    }
    setTimeout(tick, 100);
  }
  new IntersectionObserver(es => { box._vis = es[0].isIntersecting; }).observe(box);
  go('step');
  tick();
}

// --- part 3: stand & watch
function buildWatch() {
  // three variants over a video, one screen
  for (const [id, v] of [['#sw-corner', 'corner'], ['#sw-rail', 'rail'], ['#sw-lower', 'lower']]) {
    const el = $(id);
    if (el) demo(el, s => watch(1280, 800, {...s, variant: v, phase: 'run'}), {off: 40});
  }
  // the explorer
  const box = $('#sw-explore');
  if (box) {
    const host = $('.sw-host', box);
    const st = {variant: 'corner', work: 'video', screens: 1, dim: false};
    const build = s => {
      const ss = {...s, variant: st.variant, work: st.work, dim: st.dim, phase: 'run', acts: true};
      if (st.screens === 1) return desk([{x: 260, base: 420, w: 680, vw: 1920, vh: 1080, label: st.work === 'video' ? 'A talk, full screen' : 'Your work', html: watch(1920, 1080, ss)}]);
      return desk([
        {x: 70, base: 410, w: 560, vw: 1920, vh: 1080, label: st.work === 'video' ? '<b>Noodle here</b> · the video' : '<b>Noodle here</b> · the screen you use', html: watch(1920, 1080, ss)},
        {x: 680, base: 410, w: 450, vw: 1920, vh: 1080, label: 'Other screen · left alone', html: screen(1920, 1080, work(st.work === 'video' ? 'code' : 'doc', 1920, 1080, 4))},
      ]);
    };
    const d = demo(host, build, {off: 40, state: () => ({key: JSON.stringify(st)})});
    box.addEventListener('click', e => {
      const b = e.target.closest('[data-sw]');
      if (!b) return;
      const [k, v] = b.dataset.sw.split(':');
      st[k] = k === 'screens' ? +v : k === 'dim' ? v === '1' : v;
      for (const c of $$(`[data-sw^="${k}:"]`, box)) c.setAttribute('aria-pressed', String(c === b));
      render(d, true); fitAll();
    });
  }
  // the honest flow, step by step
  const flow = [['#sw-offer', 'offer', 30], ['#sw-run', 'run', 70], ['#sw-ask', 'ask', 110], ['#sw-done', 'done', 300]];
  for (const [id, phase, t] of flow) {
    const el = $(id);
    if (el) demo(el, s => watch(1280, 800, {...s, phase, t: phase === 'done' ? 300 : undefined, variant: 'corner'}), {off: t});
  }
}

// --- settings: segmented controls and switches respond
const STRICT = {
  gentle: '<b>Gentle.</b> Noodle never covers the screen by himself; the ladder stops at the red glow. Any break can be left with one click.',
  balanced: '<b>Balanced</b> (today). The screen is covered after 15 minutes ignored. Two snoozes a break. Leaving before halfway is a skip on your record.',
  strict: '<b>Strict.</b> Once the break is on the screen there is no snooze and no early exit. A real call or camera still folds it. Emergency: hold Esc for 10 seconds, logged as escaped. Stand &amp; watch is not offered for overdue breaks.',
};
function buildSettings() {
  const root = $('#settings-mock');
  if (!root) return;
  root.addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.classList.contains('sw')) { b.setAttribute('aria-pressed', String(b.getAttribute('aria-pressed') !== 'true')); syncDeps(); return; }
    const grp = b.parentElement;
    if (grp.classList.contains('sseg') || grp.classList.contains('corners')) {
      for (const c of grp.children) c.setAttribute('aria-pressed', String(c === b));
      if (b.dataset.strict) $('.strict-desc', root).innerHTML = STRICT[b.dataset.strict];
    }
  });
  function syncDeps() {
    const on = $('[data-dep-src]', root).getAttribute('aria-pressed') === 'true';
    for (const r of $$('[data-dep]', root)) r.classList.toggle('dim-row', !on);
  }
  syncDeps();
}

function theme() {
  const b = $('#themebtn'), order = ['auto', 'light', 'dark'];
  if (!b) return;
  const cur = () => document.documentElement.dataset.theme || 'auto';
  const show = () => { b.textContent = 'Theme: ' + cur(); };
  b.addEventListener('click', () => {
    const n = order[(order.indexOf(cur()) + 1) % 3];
    if (n === 'auto') delete document.documentElement.dataset.theme; else document.documentElement.dataset.theme = n;
    try { if (n === 'auto') localStorage.removeItem('noodle-h-theme'); else localStorage.setItem('noodle-h-theme', n); } catch (e) {}
    show();
  });
  show();
}

function init() {
  theme();
  buildHero();
  buildDesks();
  buildHotplug();
  buildDirections();
  buildPlayer();
  buildWatch();
  buildSettings();
  start();
  fitAll();
  setInterval(tickDemos, 250);
  document.documentElement.dataset.figs = 'ready';
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
