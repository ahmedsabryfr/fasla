/* The prayer proposal's mocks. Each mock is built from the same small data (the five prayers, the words in English and
   Arabic), so the strip of prayers and the language switch restyle every one of them.

     <div data-mock="card"></div>                    follows the page's prayer and language
     <div data-mock="card" data-pr="maghrib" data-lang="ar"></div>     fixed

   Sample times: Cairo, Thursday 17 December 2026, Egyptian preset, standard Asr, as computed in how-it-works.html.
   Behaviour and numbers follow how-it-works.html, which is the reference. */
import {start, mount, fitAll, setFace} from './prayer-figs.js';
import {waveItem, drawWave, waveSvg, gesture, DUR, STEP, STILLS} from './gesture.js';

export const PR = {
  fajr:    {en: 'Fajr',    ar: 'الفجر',  h: 5,  m: 12},
  sunrise: {en: 'Sunrise', ar: 'الشروق', h: 6,  m: 45},
  dhuhr:   {en: 'Dhuhr',   ar: 'الظهر',  h: 11, m: 52},
  jumuah:  {en: "Jumu'ah", ar: 'الجمعة', h: 11, m: 52},   // Friday's Dhuhr under its Friday name
  asr:     {en: 'Asr',     ar: 'العصر',  h: 14, m: 39},
  maghrib: {en: 'Maghrib', ar: 'المغرب', h: 16, m: 58},
  isha:    {en: 'Isha',    ar: 'العشاء', h: 18, m: 21},
};
export const ORDER = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'];
const state = {pr: 'asr', lang: 'en'};
const sky = k => k === 'jumuah' ? 'dhuhr' : k;

const AR_D = '٠١٢٣٤٥٦٧٨٩';
const ard = s => String(s).replace(/\d/g, d => AR_D[d]);
const num = (n, lang) => lang === 'ar' ? ard(n) : String(n);
// 24 hour, as on the other page
function clock(k, lang) {
  const {h, m} = PR[k], s = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  return lang === 'ar' ? ard(s) : s;
}
const name = (k, lang) => PR[k][lang];
const icon = (k, cls = 'pi') => `<svg class="${cls}" aria-hidden="true"><use href="#i-${sky(k)}"/></svg>`;
// the card's label: both names in the English interface ("Asr · العصر · 14:39"), the Arabic one alone in Arabic
const kick = (k, lang) => lang === 'ar' ? `${PR[k].ar} · ${clock(k, 'ar')}` : `${PR[k].en} · <bdi class="arn" lang="ar">${PR[k].ar}</bdi> · ${clock(k, 'en')}`;

export const T = {
  en: {
    soonTitle: (n, min) => `${n} in ${min} minutes`, soonBody: 'A good moment to wrap up.',
    nowTitle: n => `It's time for ${n}.`, mergeLine: 'This counts as your break too.',
    go: 'Going now', later: 'In 10 minutes', close: 'Dismiss',
    beganTitle: (n, t) => `${n} began at ${t}.`, lastTitle: n => `${n} ends in 20 minutes.`, noLast: 'Isha has no last call.',
    backTitle: 'Welcome back.',
    nextRow: (n, t, d) => `Next prayer · ${n} ${t} · in ${d}`, sunrise: 'Sunrise (Fajr ends)',
    where: 'Cairo · Egyptian General Authority of Survey',
    pause: 'Pause prayer reminders', pauseOpts: ['For today', 'For 3 days', 'For 7 days', 'Until I turn them back on'],
    paused: 'Prayer reminders paused until Sunday', resume: 'Turn back on',
    min: 'm', hr: 'h', minL: 'min', hrL: 'h',
  },
  ar: {
    soonTitle: (n, min) => `${n} بعد ${ard(min)} ${min <= 10 ? 'دقائق' : 'دقيقة'}`, soonBody: 'وقت مناسب لتُنهي ما في يدك.',
    nowTitle: n => `حان وقت صلاة ${n}.`, mergeLine: 'تُحسب هذه استراحتك أيضًا.',
    go: 'سأذهب الآن', later: 'بعد ١٠ دقائق', close: 'إغلاق',
    beganTitle: (n, t) => `دخل وقت ${n} الساعة ${t}.`, lastTitle: n => `ينتهي وقت ${n} بعد ٢٠ دقيقة.`, noLast: 'لا تذكير أخير لصلاة العشاء.',
    backTitle: 'أهلًا بعودتك.',
    nextRow: (n, t, d) => `الصلاة القادمة · ${n} ${t} · بعد ${d}`, sunrise: 'الشروق (نهاية وقت الفجر)',
    where: 'القاهرة · الهيئة المصرية العامة للمساحة',
    pause: 'إيقاف تذكير الصلاة', pauseOpts: ['اليوم', '٣ أيام', '٧ أيام', 'حتى أعيد تشغيله'],
    paused: 'تذكير الصلاة متوقف حتى الأحد', resume: 'إعادة التشغيل',
    min: 'د', hr: 'س', minL: 'د', hrL: 'س',
  },
};

const dirOf = lang => lang === 'ar' ? 'rtl' : 'ltr';
const sideOf = lang => lang === 'ar' ? ' data-side="R"' : '';
// in a toast the figure stands on the start side of the words, so it faces the other way round
const sideIn = lang => lang === 'ar' ? '' : ' data-side="R"';
const xBtn = t => `<span class="prx" role="img" aria-label="${t.close}" title="${t.close}"><svg class="ic" viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg></span>`;

// ---------------------------------------------------------------- the top bar part
// What the bar says about the prayer. With the default setting ("During the heads-up") it is one of:
//   none (break timer only) | soon ("Asr 9m", heads-up) | now ("Asr", from the time until an answer)
// "Always" is: always ("Asr 1h 12m" in place of the break minutes). Forms that were compared: far, name, icon.
function part(k, lang, st, mins) {
  const n = name(k, lang), t = T[lang], sp = lang === 'ar' ? ' ' : '';
  const label = st === 'far' ? `${n} ${clock(k, lang)}` : st === 'soon' ? `${n} ${num(mins, lang)}${sp}${t.min}`
    : st === 'always' ? `${n} ${num(1, lang)}${sp}${t.hr} ${num(12, lang)}${sp}${t.min}` : st === 'icon' ? '' : n;
  const cls = {soon: 'soon', now: 'now'}[st] || '';
  return `<span class="prpart ${cls}" dir="${dirOf(lang)}" data-pr="${sky(k)}">${icon(k)}${label ? `<span>${label}</span>` : ''}</span>`;
}
const brkTxt = (brk, lang) => lang === 'ar' ? ard(brk).replace('m', ' د').replace('held', 'مؤجَّل') : brk;
const head = (tray, txt, cls = '') => `<span class="ind ${cls}"><span class="fig" data-kind="tray" data-pose="${tray}" data-h="20" data-nozoom></span>${txt}</span>`;
// Fasla's one item in the bar: Noodle and the break countdown, and the prayer only when there is something to say
const item = (k, lang, st, mins, tray = 'fresh', brk = '38m', cls = '') =>
  `<span class="fitem app prtok" dir="${dirOf(lang)}">${head(tray, st === 'always' ? '' : brkTxt(brk, lang), cls)}${st === 'none' ? '' : `<i class="sep"></i>${part(k, lang, st, mins)}`}</span>`;
const sys = '<span class="sys"><i></i><i></i><i style="width:20px"></i></span>';

const M = {
  bar(k, lang, d) {
    const st = d.st || 'none', kind = d.os || 'gnome', mins = +d.mins || 9;
    const it = item(k, lang, st, mins, d.tray || 'fresh', d.brk || '38m', d.cls || '');
    if (kind === 'mac') return `<div class="barrow mac" dir="ltr">${it}${sys}<span style="white-space:nowrap">Thu 14:30</span></div>`;
    if (kind === 'win') return `<div class="barrow wtb" dir="ltr"><span class="pill app prtok" style="height:32px;font-size:14px;padding:0 6px 0 8px;gap:6px"><span class="fig" data-kind="tray" data-pose="${d.tray || 'fresh'}" data-h="22" data-nozoom></span>${brkTxt(d.brk || '38m', lang)}${st === 'none' ? '' : `<i style="width:1px;height:14px;background:rgba(255,255,255,.28)"></i>${part(k, lang, st, mins)}`}</span>${sys}<span>14:30</span></div>`;
    if (d.compact) return `<div class="barrow compact" dir="ltr">${it}${sys}</div>`;
    return `<div class="barrow" dir="ltr"><span class="clk">Thu 14:30</span>${it}${sys}</div>`;
  },

  item(k, lang, d) { return item(k, lang, d.st || 'none', +d.mins || 9, d.tray || 'fresh', d.brk || '38m', d.cls || ''); },

  soon(k, lang, d) {
    const t = T[lang], n = name(k, lang);
    return `<div class="app card prtoast" dir="${dirOf(lang)}" data-pr="${sky(k)}">
      <span class="fig" data-pose="soon" data-h="128"${sideIn(lang)}></span>
      <div class="toast-col"><span class="kicker pr">${icon(k)}${kick(k, lang)}</span>
        <div class="card-title">${t.soonTitle(n, +d.mins || 10)}</div><div class="card-body">${t.soonBody}</div></div></div>`;
  },

  // the card. d.late: the "began at" form (after In 10 minutes, after a share, after a sleep). d.used: both waits are spent.
  // d.merge: a break is close.
  card(k, lang, d) {
    const t = T[lang], n = name(k, lang), v = d.v || 'still';
    const fig = v === 'words' ? '' : v === 'lantern'
      ? `<span class="fig" data-pose="lantern" data-prop="lantern" data-h="${d.fh || 176}"${sideOf(lang)}></span>`
      : `<span class="fig" data-pose="${v === 'aside' ? 'wait' : 'still'}" data-h="${v === 'aside' ? 120 : (d.fh || 176)}"${sideOf(lang)}></span>`;
    return `<div class="app prcard${v === 'words' ? ' wordsonly' : ''}" dir="${dirOf(lang)}" data-pr="${sky(k)}">
      <div class="card">
        <div class="skyband"></div>
        <span class="kicker pr">${icon(k)}${kick(k, lang)}</span>
        <div class="card-title">${d.late ? t.beganTitle(n, clock(k, lang)) : t.nowTitle(n)}</div>
        ${d.merge ? `<div class="card-body">${t.mergeLine}</div>` : ''}
        <div class="btns"><button class="btn prgo" type="button">${t.go}</button>${d.used ? '' : `<button class="btn ghost" type="button">${t.later}</button>`}${xBtn(t)}</div>
      </div>${fig}</div>`;
  },
  merge(k, lang, d) { return M.card(k, lang, {...d, merge: '1'}); },
  late(k, lang, d) { return M.card(k, lang, {...d, late: '1'}); },

  // no answer after 10 minutes: the same card on every screen
  screens(k, lang) {
    const one = `<div class="mon"><div class="bar"></div><div>${M.card(k, lang, {fh: 190})}</div></div>`;
    return `<div class="prscreens">${one}${one}</div>`;
  },
  // after 20 minutes, and (d.last) once more before the next prayer: the calm full screen
  full(k, lang, d) {
    const t = T[lang], n = name(k, lang);
    if (d.last && k === 'isha') return `<div class="app prfull" dir="${dirOf(lang)}" data-pr="isha" style="justify-content:center;padding:0"><div class="big">${t.noLast}</div></div>`;
    return `<div class="app prfull" dir="${dirOf(lang)}" data-pr="${sky(k)}"><span class="fig" data-pose="still" data-h="250"${sideIn(lang)}></span>
      <div><span class="kicker pr">${icon(k)}${kick(k, lang)}</span><div class="big">${d.last ? t.lastTitle(n) : t.nowTitle(n)}</div>
        <div class="btns"><button class="btn prgo" type="button">${t.go}</button><button class="btn ghost" type="button">${t.later}</button></div></div></div>`;
  },

  // the screen is shared: the small wave (gesture.js), on each of the three bars, or large
  wave(k, lang, d) {
    const it = h => waveItem({name: name(k, lang), time: clock(k, lang), icon: icon(k), brk: `<span style="color:#c9f8e6">${brkTxt('held', lang)}</span>`, h, dir: dirOf(lang)});
    if (d.os === 'item') return `<span class="fitem app prtok">${it(20)}</span>`;
    if (d.os === 'big') return `<div class="wavebig prtok" dir="ltr">${it(84)}</div>`;
    if (d.os === 'mac') return `<div class="barrow mac" dir="ltr"><span class="fitem app prtok">${it(18)}</span>${sys}<span style="white-space:nowrap">Thu 14:39</span></div>`;
    if (d.os === 'win') return `<div class="barrow wtb" dir="ltr"><span class="pill app prtok" style="height:32px;font-size:14px;padding:0 10px 0 8px">${it(22)}</span>${sys}<span>14:39</span></div>`;
    return `<div class="barrow" dir="ltr"><span class="clk">Thu 14:39</span><span class="fitem app prtok">${it(20)}</span>${sys}</div>`;
  },

  back(k, lang) {
    const t = T[lang];
    return `<div class="app card prtoast" dir="${dirOf(lang)}" data-pr="${sky(k)}">
      <span class="fig" data-pose="back" data-h="128"${sideOf(lang)}></span>
      <div class="toast-col"><div class="card-title">${t.backTitle}</div></div></div>`;
  },

  // today's prayers inside the menu: the list (A, the pick) or the strip (B). d.plain: the times alone.
  block(k, lang, d) {
    const t = T[lang];
    const until = {fajr: [10, 45], dhuhr: [null, 24], jumuah: [null, 24], asr: [1, 12], maghrib: [null, 41], isha: [1, 5]}[k];
    const dur = (until[0] ? `${num(until[0], lang)} ${t.hrL} ` : '') + `${num(until[1], lang)} ${t.minL}`;
    const nx = sky(k);
    const cells = ORDER.map(p => {
      const cls = p === nx ? 'next' : '', nm = p === 'dhuhr' && k === 'jumuah' ? 'jumuah' : p;
      return d.v === 'strip'
        ? `<div class="prcell ${cls}" data-pr="${p}">${icon(p)}<span class="nm">${name(nm, lang)}</span><span class="tm">${clock(p, lang)}</span></div>`
        : `<div class="prrow ${cls}" data-pr="${p}">${icon(p)}<span class="nm">${name(nm, lang)}</span>${lang === 'en' && d.both ? `<span class="both">${PR[nm].ar}</span>` : ''}<span class="tm">${clock(p, lang)}</span></div>` +
          (p === 'fajr' ? `<div class="prrow sun" data-pr="sunrise">${icon('sunrise')}<span>${t.sunrise}</span><span class="tm">${clock('sunrise', lang)}</span></div>` : '');
    }).join('');
    const body = `<div class="${d.v === 'strip' ? 'prstrip' : 'prlist'}">${cells}</div>`;
    if (d.plain) return `<div class="prblock">${body}</div>`;
    return `<div class="prblock"><div class="prblock-head"><span class="nx">${t.nextRow(name(k, lang), clock(k, lang), dur)}</span></div>
      ${body}
      <div class="prwhere">${t.where}</div>
      <div class="prrow prmenu"><span>${t.pause}</span><span class="chev" aria-hidden="true"></span></div></div>`;
  },

  // the pause submenu, and the menu while paused
  pause(k, lang, d) {
    const t = T[lang];
    if (d.paused) return `<div class="app pop prpausebox" dir="${dirOf(lang)}"><div class="prblock"><div class="prblock-head"><span class="nx quiet">${t.paused}</span></div><div class="prrow prmenu on"><span>${t.resume}</span></div></div></div>`;
    return `<div class="app pop prpausebox" dir="${dirOf(lang)}"><div class="prblock"><div class="prrow prmenu"><span>${t.pause}</span><span class="chev open" aria-hidden="true"></span></div>
      <div class="prlist sub">${t.pauseOpts.map(o => `<div class="prrow">${o}</div>`).join('')}</div></div></div>`;
  },

  pop(k, lang, d) {
    const ar = lang === 'ar';
    const L = ar
      ? {k: 'الدقيقة ١٢ من ٥٥', t: '٣٨ دقيقة<br>ثم نقف', q: 'ظهر مستقيم كعود المعكرونة.', eyes: 'العينان كل ٢٠ دقيقة', mv: 'حركة، ٥ دقائق', b: 'استراحة الآن، أنا واقف', st: 'الإحصاءات', mk: 'اجعله يشبهك', se: 'الإعدادات', t1: ['٣ من ٤', 'استراحات'], t2: ['٢ من ٨', 'أكواب'], t3: ['٤ أيام', 'متتالية']}
      : {k: 'Minute 12 of 55', t: '38 min till<br>you stand up', q: 'Spine like a breadstick. Enjoy it.', eyes: 'eyes every 20 min', mv: 'move, 5 min', b: "Break now, I'm standing", st: 'Stats', mk: 'Make him yours', se: 'Settings', t1: ['3 of 4', 'move breaks'], t2: ['2 of 8', 'glasses'], t3: ['4 days', 'streak']};
    return `<div class="app pop" dir="${dirOf(lang)}" data-pr="${sky(k)}">
      <div class="pop-head"><div class="stage" style="width:116px;height:170px"><span class="fig" data-pose="fresh" data-h="166"${sideOf(lang)}></span></div>
        <div class="pop-headcol"><span class="kicker">${L.k}</span><div class="pop-title">${L.t}</div><div class="pop-quip">${L.q}</div></div></div>
      <div><div class="cycle" dir="ltr"><div class="cycle-track"><div class="cycle-fill" style="width:24%"></div><div class="cycle-move"></div></div><i class="cycle-eye past" style="left:calc(24% - 5px)"></i><i class="cycle-eye" style="left:36%"></i><i class="cycle-eye" style="left:72%"></i></div>
        <div class="cycle-labels"><span class="dim">${L.eyes}</span><span class="dim">${L.mv}</span></div></div>
      ${M.block(k, lang, d)}
      <div class="tiles">${[L.t1, L.t2, L.t3].map(x => `<div class="tile"><div class="tile-big">${x[0]}</div><div class="tile-cap">${x[1]}</div></div>`).join('')}</div>
      <button class="btn go" type="button">${L.b}</button>
      <div class="foot-btns"><span class="fb"><svg class="ic"><use href="#i-chart"/></svg>${L.st}</span><span class="fb"><svg class="ic"><use href="#i-shirt"/></svg>${L.mk}</span><span class="fb"><svg class="ic"><use href="#i-gear"/></svg>${L.se}</span></div>
    </div>`;
  },
};

function render(root = document) {
  for (const el of root.querySelectorAll('[data-mock]')) {
    const k = el.dataset.pr || state.pr, lang = el.dataset.lang || state.lang;
    const fn = M[el.dataset.mock];
    if (!fn) continue;
    el.innerHTML = fn(k, lang, el.dataset);
    mount(el);
  }
  for (const el of document.querySelectorAll('[data-follow]')) el.dataset.pr = state.pr;
  for (const b of document.querySelectorAll('[data-set-pr]')) b.setAttribute('aria-pressed', String(b.dataset.setPr === state.pr));
  for (const b of document.querySelectorAll('[data-set-lang]')) b.setAttribute('aria-pressed', String(b.dataset.setLang === state.lang));
  drawWaves();
  fitAll();
}

// ---------------------------------------------------------------- the wave: one time for all the bars, played or dragged
const wave = {t: DUR, stills: false, from: 0, raf: 0};
function drawWaves() {
  for (const el of document.querySelectorAll('[data-mock="wave"] .wv')) drawWave(el, wave.t, {stills: wave.stills});
  const r = document.getElementById('wavescrub'), o = document.getElementById('wavetime');
  if (r) { r.value = wave.t; o.textContent = wave.t.toFixed(1) + ' s'; }
}
function playWave() {
  cancelAnimationFrame(wave.raf);
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) { wave.t = DUR; drawWaves(); return; }
  wave.from = performance.now();
  const step = now => {
    wave.t = Math.min(DUR, Math.max(0, now - wave.from) / 1000);
    drawWaves();
    if (wave.t < DUR) wave.raf = requestAnimationFrame(step);
  };
  wave.raf = requestAnimationFrame(step);
}
function waves() {
  const r = document.getElementById('wavescrub'); if (!r) return;
  r.max = DUR;
  r.addEventListener('input', () => { cancelAnimationFrame(wave.raf); wave.t = +r.value; drawWaves(); });
  document.getElementById('waveplay').addEventListener('click', playWave);
  for (const b of document.querySelectorAll('[data-wave]')) b.addEventListener('click', () => {
    wave.stills = b.dataset.wave === 'stills';
    for (const x of document.querySelectorAll('[data-wave]')) x.setAttribute('aria-pressed', String(x === b));
    playWave();
  });
  // the four pictures GNOME swaps, each drawn at the first moment it is used
  const label = {rest: 'Rest', half: 'Half up', out: 'Out', in: 'In'};
  document.getElementById('wavepics').innerHTML = Object.keys(label).map(n => `<div>${waveSvg(gesture(STILLS.indexOf(n) * STEP, {stills: true}), {idp: 'pic_' + n})}${label[n]}</div>`).join('');
  const io = new IntersectionObserver(es => { if (es[0].isIntersecting) { io.disconnect(); playWave(); } }, {threshold: .6});
  io.observe(document.querySelector('[data-mock="wave"][data-os="big"]'));
}

// ---------------------------------------------------------------- a day in the life
function timeline() {
  const el = document.getElementById('timeline'); if (!el) return;
  const T0 = 8.5, T1 = 19, W = 1200, X0 = 24, X1 = W - 24;
  const x = h => X0 + (h - T0) / (T1 - T0) * (X1 - X0);
  const hm = (h, m) => h + m / 60;
  const work = [[9, 0, 9, 50], [9, 55, 10, 45], [10, 50, 11, 52], [12, 5, 12, 55], [13, 0, 13, 50], [13, 55, 14, 59], [15, 11, 16, 1], [16, 6, 16, 30], [17, 28, 18, 21]];
  const brk = [[9, 50, 9, 55], [10, 45, 10, 50], [12, 55, 13, 0], [13, 50, 13, 55], [16, 1, 16, 6]];
  const away = [[11, 52, 12, 5, 'dhuhr'], [14, 59, 15, 11, 'asr'], [17, 15, 17, 28, 'maghrib'], [18, 21, 18, 35, 'isha']];
  const call = [16, 30, 17, 15];
  const due = [[11, 40], [14, 45], [16, 56]];                 // a break that came due and was held for the prayer / the call
  const Y = 132, H = 30;
  const C = {pasta: '#ffc95c', mint: '#7ef0c4', sky: '#8fd6ff', pr: '#c3b8ff', held: '#5c8f7d', ink: '#fff2e0', muted: '#d4b3bf', dim: '#9c7a89'};
  let s = `<svg viewBox="0 0 ${W} 300" role="img" aria-label="One working day in Cairo, 17 December 2026, from 9:00 to 18:35: five breaks on their own and four prayers, each of which also counts as a break.">`;
  s += `<defs><linearGradient id="tlsky" x1="0" x2="1"><stop offset="0" stop-color="#bfe0f5"/><stop offset=".3" stop-color="#fff1bf"/><stop offset=".6" stop-color="#f6c97a"/><stop offset=".8" stop-color="#f29aa8"/><stop offset=".9" stop-color="#8f7be0"/><stop offset="1" stop-color="#2f2a78"/></linearGradient></defs>`;
  s += `<rect width="${W}" height="300" rx="14" fill="#2a1726"/><rect x="${X0}" y="20" width="${X1 - X0}" height="10" rx="5" fill="url(#tlsky)"/>`;
  for (let h = 9; h <= 19; h++) s += `<path d="M${x(h)} 196 v8" stroke="${C.dim}" stroke-width="1.5"/><text x="${x(h)}" y="222" text-anchor="middle" fill="${C.dim}" style="font:700 14px Nunito,sans-serif">${h}:00</text>`;
  s += `<path d="M${X0} ${Y + H + 34} H${X1}" stroke="rgba(255,214,170,.16)" stroke-width="1.5"/>`;
  // the call
  s += `<rect x="${x(hm(call[0], call[1]))}" y="${Y - 6}" width="${x(hm(call[2], call[3])) - x(hm(call[0], call[1]))}" height="${H + 12}" rx="10" fill="rgba(126,240,196,.12)" stroke="${C.held}" stroke-dasharray="5 4" stroke-width="1.5"/>`;
  s += `<text x="${x(hm(16, 30)) + 6}" y="${Y + 20}" text-anchor="start" fill="#c9f8e6" style="font:600 13.5px Fredoka,sans-serif">call</text>`;
  // eye rest is dropped from a prayer's heads-up until 15 minutes after its time
  const quiet = h => ORDER.some(p => { const t = hm(PR[p].h, PR[p].m); return h > t - 10 / 60 && h < t + .25; });
  for (const w of work) {
    const a = hm(w[0], w[1]), b = hm(w[2], w[3]);
    s += `<rect x="${x(a) + 1}" y="${Y}" width="${x(b) - x(a) - 2}" height="${H}" rx="8" fill="${C.pasta}" opacity=".9"/>`;
    for (const e of [20, 40]) if (a + e / 60 < b - .02 && !quiet(a + e / 60)) s += `<circle cx="${x(a + e / 60)}" cy="${Y + H / 2}" r="5" fill="#1a0814" stroke="${C.sky}" stroke-width="2.5"/>`;
  }
  for (const w of brk) s += `<rect x="${x(hm(w[0], w[1])) - 1}" y="${Y - 5}" width="${Math.max(9, x(hm(w[2], w[3])) - x(hm(w[0], w[1])) + 2)}" height="${H + 10}" rx="5" fill="${C.mint}"/>`;
  for (const d of due) s += `<path d="M${x(hm(d[0], d[1]))} ${Y - 4} v${H + 8}" stroke="${C.mint}" stroke-width="2.5" stroke-dasharray="3 3"/>`;
  const note = (xx, y, lines, anchor = 'middle') => lines.map((l, i) => `<text x="${xx}" y="${y + i * 17}" text-anchor="${anchor}" fill="${C.muted}" style="font:700 13.5px Nunito,sans-serif">${l}</text>`).join('');
  const NOTES = {dhuhr: ['break due at 11:40 waits', 'for the prayer: one stop'], asr: ['no answer: every screen at 14:49,', 'the full screen at 14:59'], maghrib: ['a silent card,', 'away at 17:15'], isha: ['day ends']};
  for (const w of away) {
    const a = hm(w[0], w[1]), b = hm(w[2], w[3]), p = PR[w[4]], px = x(hm(p.h, p.m));
    s += `<rect x="${x(a)}" y="${Y - 5}" width="${x(b) - x(a)}" height="${H + 10}" rx="7" fill="${C.pr}"/>`;
    s += `<path d="M${px} 34 V${Y - 6}" stroke="${C.pr}" stroke-width="2"/><circle cx="${px}" cy="25" r="13" fill="#2a1726" stroke="${C.pr}" stroke-width="2"/>`;
    s += `<svg x="${px - 8}" y="17" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="${C.pr}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><use href="#i-${w[4]}"/></svg>`;
    const lx = px + 9, an = 'start';
    s += `<text x="${lx}" y="62" text-anchor="${an}" fill="${C.pr}" style="font:600 16px Fredoka,sans-serif">${p.en} ${clock(w[4], 'en')}</text>`;
    s += note(lx, 81, NOTES[w[4]], an);
    if (w[4] === 'asr') for (const m of [49, 59]) s += `<circle cx="${x(hm(14, m))}" cy="${Y - 14}" r="4.5" fill="#2a1726" stroke="${C.pr}" stroke-width="2"/>`;
  }
  s += note(X0, 258, ['Before you sat down: Fajr 05:12, sunrise 06:45. Fajr had ended by 9:00, so nothing was shown and nothing is marked as missed.'], 'start');
  s += note(X0, 280, ['The day: 5 breaks on their own, 4 prayers that each count as a break. 9 stops instead of 13. Each time away is logged as a plain break.'], 'start');
  s += `</svg>`;
  el.innerHTML = s;
}

// ---------------------------------------------------------------- page controls
function theme() {
  const b = document.getElementById('themebtn'); if (!b) return;
  const order = ['auto', 'light', 'dark'], cur = () => document.documentElement.dataset.theme || 'auto';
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
  render();
  timeline();
  waves();
  start();
  theme();
  document.addEventListener('click', e => {
    const p = e.target.closest('[data-set-pr]'), l = e.target.closest('[data-set-lang]'), f = e.target.closest('[data-set-face]');
    if (p) { state.pr = p.dataset.setPr; render(); }
    if (l) { state.lang = l.dataset.setLang; render(); }
    if (f) { setFace(f.dataset.setFace); for (const b of document.querySelectorAll('[data-set-face]')) b.setAttribute('aria-pressed', String(b === f)); fitAll(); }
  });
  document.documentElement.dataset.figs = 'ready';
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
