/* The film's scenes. Each has html (built once) and draw(c, $), which sets everything on stage from the film time.
     c.t                       film time in seconds
     c.at('seg:word')          when that word of that narration segment is spoken ('seg' alone: its start; 'seg:end')
     c.on(cue, dur, delay)     0..1 since the cue, eased            c.in(a, b)   on at a, off at b
     $.name                    the element with data-k="name"
   Cards, toasts and the bar item are the real mocks: prayer.js fills every data-mock element. */
import {clamp, lerp, EASE, hhmm, track, mix, set, text, noodle, icon, fig} from './kit.js';
import {waveItem, drawWave} from '../gesture.js';

const PRAYERS = [['fajr', 'Fajr', 'الفجر', 5.2, '05:12'], ['dhuhr', 'Dhuhr', 'الظهر', 11 + 52 / 60, '11:52'], ['asr', 'Asr', 'العصر', 14.65, '14:39'], ['maghrib', 'Maghrib', 'المغرب', 16 + 58 / 60, '16:58'], ['isha', 'Isha', 'العشاء', 18.35, '18:21']];
const range = n => Array.from({length: n}, (_, i) => i);
const mock = (kind, a = '') => `<div data-mock="${kind}" data-pr="asr" data-lang="en" ${a}></div>`;
const bar = (items, clock = '14:39') => `<div class="f-bar"><span class="clk" data-k="clk">${clock}</span>${items.map(([k, a]) => `<span class="it" data-k="${k}">${mock('item', a)}</span>`).join('')}</div>`;
const lines = (n, w = 220) => range(n).map(i => `<i style="top:${20 + i * 22}px;width:${w * [.8, 1, .55, .9, .7, .95][i % 6]}px"></i>`).join('');
const desk = (items, clock) => `<div class="f-desk"><div class="f-win" style="left:26px;top:70px;width:300px;height:230px">${lines(9)}</div><div class="f-win" style="left:210px;top:140px;width:330px;height:190px">${lines(7, 250)}</div></div>${bar(items, clock)}`;
const pulse = (t, a, n = 2) => t < a || t > a + n * .7 ? 0 : Math.sin((t - a) / .7 * Math.PI) ** 2;
const strike = k => `<b class="f-strike" data-k="${k}"></b>`;
const line = (el, k) => { el.style.transform = `scaleX(${k.toFixed(3)})`; el.style.visibility = k < .004 ? 'hidden' : 'visible'; };
const full = (title, k) => `<div class="f-light" style="left:20px;top:120px;width:250px;height:230px"></div><div class="a" style="left:92px;top:54px">${fig('still', 226, k)}</div>
  <div class="a" style="left:236px;top:78px;width:396px"><div class="kicker pr" style="font-size:16px">${icon('asr')}Asr · <bdi class="arn" lang="ar">العصر</bdi> · 14:39</div><div class="f-h" style="font-size:33px;margin:10px 0 20px">${title}</div>
  <div class="btns" style="zoom:1.12"><button class="btn prgo" type="button" tabindex="-1">Going now</button><button class="btn ghost" type="button" tabindex="-1">In 10 minutes</button></div></div>`;

export const SCENES = [];
const scene = (id, html, draw) => SCENES.push({id, html, draw});

// ================================================================ what this adds
scene('open', `
  <div class="f-light" data-k="light" style="left:30px;top:200px;width:300px;height:190px"></div>
  <div class="a" style="left:70px;bottom:12px">${fig('soon', 300, 'n', 'data-side="R"')}</div>
  <div class="a" style="left:318px;top:38px;width:310px">
    ${[['stand', 'Stand up', 'var(--mint)'], ['eye', 'Eye rest', 'var(--sky)'], ['water', 'Water', 'var(--sky)']].map(([i, l, c], n) => `<div class="f-chip a" data-k="c${n}" style="left:0;top:${n * 56}px;font-size:23px;padding:11px 22px">${icon(i, 'pi', `color:${c}`)}${l}</div>`).join('')}
    <div class="f-chip pr a" data-k="c3" style="left:0;top:168px;font-size:24px;padding:12px 22px">${icon('maghrib')}Prayer times</div>
    <div class="a" data-k="tw" style="left:0;top:238px;display:flex;align-items:center;gap:14px;width:320px"><div class="f-tog"><i></i></div><span class="f-l">Off by default</span></div>
  </div>`,
(c, $) => {
  noodle($.n, c.t, {from: 'fresh', to: 'soon', pose: 'soon', k: c.on('open-2', .9)});
  $.light.style.opacity = (.25 + .6 * c.on('open-2', 1.5)).toFixed(3);
  ['stand', 'eyes', 'water'].forEach((w, i) => { const k = c.on('open-1:' + w, .5, -.1); set($['c' + i], {x: 26 * (1 - k), o: .3 + .7 * k}); });
  const p = c.on('open-2:pray', .6, -.7, 'back'); set($.c3, {s: .8 + .2 * p, x: 30 * (1 - p), o: clamp(p * 2)});
  const o = c.on('open-3', .4); set($.tw, {y: 14 * (1 - o), o});
});

scene('never', `
  <div class="f-light" data-k="light" style="left:400px;top:210px;width:240px;height:170px"></div>
  <div class="a" style="left:452px;bottom:12px">${fig('still', 290, 'n')}</div>
  ${[['Scores', '<div style="display:flex;align-items:flex-end;gap:5px;height:44px">' + [18, 30, 24, 44].map(h => `<i style="width:11px;height:${h}px;background:#9c7a89;border-radius:3px"></i>`).join('') + '</div>'], ['Streaks', '<span class="f-num" style="color:#9c7a89">7</span>'], ['“Did you pray?”', '<span class="f-num" style="color:#9c7a89">?</span>']].map(([l, v], i) => `<div class="a f-panel" data-k="p${i}" style="left:36px;top:${34 + i * 100}px;width:340px;height:84px;display:flex;align-items:center;gap:22px;padding:0 24px"><span style="width:62px;display:flex;justify-content:center">${v}</span><span class="f-l" style="font-size:25px;position:relative">${l}${strike('s' + i)}</span></div>`).join('')}`,
(c, $) => {
  noodle($.n, c.t, {from: 'soon', pose: 'still', k: c.on('never-2', 1.1, 0, 'io')});
  $.light.style.opacity = (.2 + .8 * c.on('never-2', 2.6)).toFixed(3);
  ['scores', 'streaks', 'record'].forEach((w, i) => {
    const a = c.on('never-1', .5, .1 + i * .15), k = c.on('never-1:' + w, .45, .1);
    set($['p' + i], {x: -30 * (1 - a), o: a * (1 - .45 * k)}); line($['s' + i], k);
  });
});

// ================================================================ one day
const work = [[9, 9 + 50 / 60], [9 + 55 / 60, 10.75], [10 + 50 / 60, PRAYERS[1][3]], [12 + 4 / 60, 12.9], [12 + 59 / 60, 13 + 49 / 60], [13.9, 14.65], [14.85, 15 + 41 / 60], [15 + 46 / 60, 16.6], [16 + 41 / 60, PRAYERS[3][3]], [17 + 10 / 60, 18]];
const brk = [[9 + 50 / 60, 9 + 55 / 60], [10.75, 10 + 50 / 60], [12.9, 12 + 59 / 60], [13 + 49 / 60, 13.9], [15 + 41 / 60, 15 + 46 / 60], [16.6, 16 + 41 / 60]];
const away = [[PRAYERS[1][3], 12 + 4 / 60], [14.65, 14.85], [PRAYERS[3][3], 17 + 10 / 60]];
const SKY = [[4, '#141230', '#2a2450'], [5.2, '#2c2d66', '#8a5f7c'], [6.75, '#4a6a9c', '#c98a7a'], [9, '#3f78a8', '#86b4cc'], [12, '#3f86b8', '#8fc0d2'], [14.65, '#55809c', '#c9a468'], [16.97, '#5c4a86', '#c4646c'], [18.35, '#231f55', '#4a3a78'], [20, '#121028', '#231d48']];
const skyAt = h => { let i = SKY.findIndex(s => s[0] > h); if (i < 0) i = SKY.length - 1; i = Math.max(1, i); const a = SKY[i - 1], b = SKY[i], k = clamp((h - a[0]) / (b[0] - a[0])); return `linear-gradient(180deg,${mix(a[1], b[1], k)},${mix(a[2], b[2], k)})`; };
scene('day', `
  <div class="a" data-k="sky" style="left:0;right:0;top:0;height:212px;overflow:hidden">
    <div class="a" data-k="sun" style="left:-32px;top:-32px;width:64px;height:64px;border-radius:50%;background:#ffe9a8;box-shadow:0 0 50px 14px rgba(255,225,140,.45)"></div>
    <div class="a" data-k="moon" style="left:500px;top:84px;color:#e9e4ff">${icon('isha', 'pi', 'width:60px;height:60px;stroke-width:1.6')}</div></div>
  <div class="a" data-k="wrap" style="left:0;top:0"><svg width="640" height="360" viewBox="0 0 640 360" style="overflow:visible;display:block"><g data-k="g"></g></svg></div>
  <div class="a" data-k="n" style="left:284px;top:112px"></div>
  <div class="f-chip a" style="left:16px;top:14px"><span class="f-num" data-k="clock" style="font-size:34px">05:00</span></div>
  <div class="f-chip a" data-k="tag" style="left:16px;top:72px"></div>
  <div class="f-chip pr a" data-k="count" style="right:16px;top:16px">Prayer = your break</div>`,
(c, $) => {
  const h = track(c.t, [[c.at('day-1'), 4.6], [c.at('day-2:five') + .4, 5.2], [c.at('day-2:its'), 5.35], [c.at('day-2:sunrise') + .5, 6.75], [c.at('day-3'), 7.1], [c.at('day-4:nine'), 9], [c.at('day-4:end'), 11.3], [c.at('day-5:forty') + .2, 11 + 40 / 60], [c.at('day-5:waits'), 11.72], [c.at('day-5:twelve') + 1, PRAYERS[1][3]], [c.at('day-5:end') - .6, 12.3], [c.at('day-6:fourteen') + .3, 14.65], [c.at('day-6:maghrib'), 15.4], [c.at('day-6:sixteen') + .3, PRAYERS[3][3]], [c.at('day-6:eighteen') + .3, 18.35], [c.at('day-6:end'), 18.5]], EASE.io);
  const z = c.on('day-7', 1.2, -.2, 'io'), px = lerp(94, 45, z), cx = lerp(h, 11.75, z), X = v => 320 + (v - cx) * px;
  $.sky.style.background = skyAt(h);
  const d = (h - 6.75) / (PRAYERS[3][3] - 6.75);
  set($.sun, {x: 60 + 520 * d, y: 200 - 150 * Math.sin(Math.PI * clamp(d, -.2, 1.2)), o: clamp(1 - Math.max(0, -d * 14, (d - 1) * 14))});
  set($.moon, {o: clamp(Math.max((6 - h) / .8, (h - 17.6) / .6)), y: -10 * Math.sin(h)});
  text($.clock, hhmm(h));
  // the band
  const Y = 212, H = 34; let s = `<rect x="-10" y="${Y}" width="660" height="160" fill="#1d0f1a"/><rect x="-10" y="${Y}" width="660" height="${H}" fill="#2a1726"/>`;
  const on = v => v <= h + .001 || z > 0 ? 1 : .32;
  const seg = (a, b, col, grow = 0) => { const e = Math.min(b, Math.max(h, a)); s += `<rect x="${(X(a) + 1).toFixed(1)}" y="${Y + 3 - grow}" width="${Math.max(0, (b - a) * px - 2).toFixed(1)}" height="${H - 6 + 2 * grow}" rx="6" fill="${col}" opacity=".28"/>`; if (e > a) s += `<rect x="${(X(a) + 1).toFixed(1)}" y="${Y + 3 - grow}" width="${Math.max(0, (e - a) * px - 2).toFixed(1)}" height="${H - 6 + 2 * grow}" rx="6" fill="${col}"/>`; };
  work.forEach(w => { seg(w[0], w[1], '#ffc95c'); if (z < .5) for (const e of [1 / 3, 2 / 3]) { const v = w[0] + e; if (v < w[1] - .03 && !PRAYERS.some(p => v > p[3] - 1 / 6 && v < p[3] + .25)) s += `<circle cx="${X(v).toFixed(1)}" cy="${Y + H / 2}" r="5.5" fill="#1a0814" stroke="#8fd6ff" stroke-width="3" opacity="${on(v)}"/>`; } });
  brk.forEach(w => seg(w[0], w[1], '#7ef0c4', 3)); away.forEach(w => seg(w[0], w[1], '#c3b8ff', 5));
  // the 11:40 break that waits for Dhuhr
  const wait = c.in('day-5:due', 'day-6', .4);
  if (wait > 0) { const bx = X(clamp(h, 11 + 40 / 60, PRAYERS[1][3])); s += `<g opacity="${wait.toFixed(2)}"><path d="M${X(11 + 40 / 60).toFixed(1)} ${Y - 8} V${Y + H + 6}" stroke="#7ef0c4" stroke-width="3" stroke-dasharray="4 4"/><rect x="${(bx - 5).toFixed(1)}" y="${Y - 2}" width="10" height="${H + 4}" rx="4" fill="#7ef0c4"/></g>`; }
  for (let i = 5; i <= 19; i++) if (z < .5 || i % 3 === 0) s += `<text x="${X(i).toFixed(1)}" y="${Y + H + 20}" text-anchor="middle" font-size="15" fill="#9c7a89" opacity="${z < .5 ? 1 - 2 * z : 2 * z - 1}">${i}:00</text>`;
  const sr = X(6.75); s += `<g opacity="${on(6.75) * (1 - z)}"><path d="M${sr} ${Y} v${H}" stroke="#f4b9a6" stroke-width="3" stroke-dasharray="4 4"/><text x="${sr}" y="${Y + 76}" text-anchor="middle" font-size="19" fill="#f4b9a6">Sunrise</text><text x="${sr}" y="${Y + 98}" text-anchor="middle" font-size="17" fill="#d4b3bf">06:45</text></g>`;
  PRAYERS.forEach(([id, en, ar, v, tm]) => {
    const x = X(v), o = on(v), big = 1 + .16 * Math.max(0, 1 - Math.abs(h - v) / .18) * (1 - z);
    s += `<g opacity="${o}"><path d="M${x.toFixed(1)} ${Y} V${Y + H + 26}" stroke="#c3b8ff" stroke-width="3"/><g transform="translate(${x.toFixed(1)} ${Y + 79}) scale(${(big * lerp(1, .86, z)).toFixed(3)})"><text text-anchor="middle" font-size="23" fill="#c3b8ff" y="0">${en}</text><text text-anchor="middle" y="24" font-size="19" fill="#d4b3bf" style="font-family:'Noto Sans Arabic','Segoe UI',sans-serif">${ar}</text><text text-anchor="middle" font-size="18" y="47" fill="#fff2e0">${tm}</text></g></g>`;
  });
  s += `<path d="M320 ${Y - 6} V${Y + H + 6}" stroke="#fff2e0" stroke-width="3" opacity="${1 - z}"/>`;
  if ($.g._s !== s) { $.g._s = s; $.g.innerHTML = s; }
  // who is at the desk
  const st = h < 9 ? ['', ''] : away.some(w => h >= w[0] && h < w[1]) ? ['prayer', 'Away to pray'] : brk.some(w => h >= w[0] && h < w[1]) ? ['brk', 'Break'] : h < 18 ? ['work', h > 11.66 && h < 11.87 ? 'Break waits' : 'Work'] : ['', 'Laptop closed'];
  const tag = h < 8.9 ? 'Laptop closed' : st[1];
  text($.tag, tag); set($.tag, {o: (1 - z) * (h < 8.9 ? c.on('day-3', .4) : 1)});
  $.tag.style.color = {prayer: '#c3b8ff', brk: '#7ef0c4', work: '#ffc95c'}[st[0]] || '#d4b3bf';
  set($.count, {o: z, y: -10 * (1 - z)});
});

// ================================================================ one prayer
scene('soon', `<div data-k="cam" class="a" style="inset:0;transform-origin:100% 0">
  ${desk([['b0', 'data-st="none" data-brk="16m"'], ['b1', 'data-st="soon" data-mins="10" data-tray="soon" data-brk="16m"']], '14:28')}
  <div class="a" data-k="toast" style="right:14px;top:52px;transform-origin:100% 0"><div style="zoom:1.32">${mock('soon', 'data-mins="10"')}</div></div></div>
  <div class="f-chip a" data-k="sec" style="left:18px;bottom:18px;font-size:22px">8 s, no sound</div>`,
(c, $) => {
  const a = c.at('soon-1:ten') - .1, b = c.at('soon-2'), in1 = c.on('soon-1:ten', .6, -.1), out = c.on('soon-2', .5, -.35);
  const z = c.on('soon-2', 1.1, 0, 'io'), m = track(c.t, [[b + .5, 10], [c.end, 1.02]], EASE.lin), left = Math.ceil(m - 1e-6);
  set($.b0, {o: 1 - in1}); set($.b1, {o: in1});
  text($.clk, hhmm(c.t < a ? 14 + 28 / 60 : 14 + 29 / 60 + (10 - left) / 60));
  text($.b1.querySelector('.prpart span'), `Asr ${left}m`); const ind = $.b1.querySelector('.ind').lastChild; if (ind.nodeType === 3 && ind.data !== `${left + 6}m`) ind.data = `${left + 6}m`;
  set($.toast, {y: -70 * (1 - in1), o: in1 * (1 - out)});
  set($.cam, {s: 1 + 1.35 * z}); set($.sec, {o: c.in('soon-1:eight', 'soon-2', .3)});
});

scene('card', `<div data-k="cam" class="a" style="inset:0;transform-origin:88% 60%">
  ${desk([['b1', 'data-st="now" data-tray="still" data-brk="6m"']])}
  <div class="f-light" data-k="light" style="right:-30px;top:120px;width:210px;height:210px"></div>
  <div class="a" data-k="card" style="right:12px;top:56px"><div style="zoom:1.24">${mock('card', 'data-fh="196"')}</div></div></div>
  <div class="f-chip line a" data-k="twice" style="left:212px;top:306px;font-size:22px">10 more minutes, twice</div>`,
(c, $) => {
  const k = c.on('card-1:card', .7, -.1), g = c.on('card-2:goes', 1.1, -.2, 'io'), z = c.in('card-2', 'card-3', .8, 0, -.3);
  text($.clk, c.t < c.at('card-1:card') - .1 ? '14:38' : '14:39');
  set($.b1, {o: k}); set($.card, {y: -90 * (1 - k), o: k});
  noodle($.card.querySelector('.fig'), c.t, {from: 'soon', pose: 'still', k: g});
  set($.light, {o: k * (.15 + .85 * c.on('card-2:goes', 2.6)), s: .75 + .25 * c.on('card-2:goes', 2.6)});
  const fg = $.card.querySelector('.fig'), cd = $.card.querySelector('.card'); cd.style.filter = `brightness(${(1 - .5 * z).toFixed(3)})`; fg.style.transformOrigin = '100% 60%'; fg.style.transform = `scale(${(1 + .22 * z).toFixed(3)})`;
  const [go, later] = $.card.querySelectorAll('.btn');
  go.style.transform = `scale(${(1 + .1 * pulse(c.t, c.at('card-3:going'))).toFixed(3)})`; later.style.transform = `scale(${(1 + .1 * Math.max(pulse(c.t, c.at('card-3:minutes')), pulse(c.t, c.at('card-3:twice') - .8))).toFixed(3)})`;
  const w = c.on('card-3:ask', .5); set($.twice, {y: 16 * (1 - w), o: w});
});

scene('go', `${desk([['b1', 'data-st="now" data-tray="still" data-brk="6m"'], ['b2', 'data-st="none" data-tray="wait" data-brk="held" data-cls="held"'], ['b3', 'data-st="none" data-tray="fresh" data-brk="50m"']])}
  <div class="a" data-k="shade" style="left:0;right:0;top:36px;bottom:0;background:rgba(26,13,23,.72)"></div>
  <div class="a" data-k="card" style="right:12px;top:56px;transform-origin:100% 0"><div style="zoom:1.24">${mock('card', 'data-fh="196"')}</div></div>
  <div class="a" data-k="cur" style="left:0;top:0;color:#fff">${icon('cursor', 'pi', 'width:38px;height:38px;fill:#1a0d17')}</div>
  <div class="a" data-k="ring" style="left:50px;top:66px;width:260px;height:260px"><svg viewBox="0 0 260 260" width="260" height="260"><circle cx="130" cy="130" r="108" fill="none" stroke="rgba(255,242,224,.12)" stroke-width="22"/><circle data-k="arc" cx="130" cy="130" r="108" fill="none" stroke="#ffc95c" stroke-width="22" stroke-linecap="round" transform="rotate(-90 130 130)" pathLength="100"/></svg><div class="a f-c" style="inset:88px 0 0"><div class="f-num" data-k="mins">44</div><div class="f-s" style="margin-top:6px">min sitting</div></div></div>
  <div class="a" data-k="side" style="left:350px;top:112px"><div class="f-s" style="font-size:20px">Away</div><div class="f-num f-pr" data-k="away" style="font-size:62px">0:00</div><div class="f-chip" data-k="ok" style="background:var(--mint);color:#08321f;margin-top:12px;font-size:21px">Counts as a break</div></div>
  <div class="f-chip line a" data-k="quiet" style="left:350px;top:272px">Breaks quiet, up to 30 min</div>
  <div class="a" data-k="back" style="right:14px;top:56px"><div style="zoom:1.3">${mock('back')}</div></div>`,
(c, $) => {
  const press = c.at('go-1:now') + .1, cl = c.on('go-1:now', .45, .35), w = c.on('go-1:closes', .5, .1), e = c.on('go-3', .5, -.2);
  const m = track(c.t, [[press, 0], [c.at('go-1:breaks'), 0], [c.at('go-2:minutes') + .3, 3], [c.at('go-3') - .2, 12]], EASE.lin), done = m >= 3;
  text($.clk, hhmm(14.65 + m / 60)); set($.b1, {o: 1 - cl}); set($.b2, {o: cl * (1 - e)}); set($.b3, {o: e});
  set($.card, {s: 1 - .25 * cl, o: 1 - cl}); set($.shade, {o: cl * (1 - e)});
  const m1 = c.on('go-1', .9, .1, 'io'); set($.cur, {x: lerp(520, 128, m1), y: lerp(330, 236, m1), s: 1 - .2 * pulse(c.t, press - .15, 1), o: 1 - cl});
  $.card.querySelector('.prgo').style.transform = `scale(${1 - .08 * pulse(c.t, press - .15, 1)})`;
  const r = c.on('go-2:sitting', 1, -.5, 'io'), sit = 45 * (1 - r);
  set($.ring, {o: w * (1 - e), s: .92 + .08 * w}); text($.mins, String(Math.round(sit)));
  $.arc.setAttribute('stroke-dasharray', `${(sit / 50 * 100).toFixed(2)} 200`); $.arc.setAttribute('stroke-opacity', sit < .4 ? 0 : 1);
  set($.side, {o: w * (1 - e)}); text($.away, `${Math.floor(m)}:${String(Math.floor(m % 1 * 60)).padStart(2, '0')}`);
  const o = done ? c.on('go-2:counts', .4, -.1, 'back') : 0; set($.ok, {s: .8 + .2 * o, o: clamp(o * 2)});
  const qk = c.on('go-1:quiet', .5, -.2); set($.quiet, {o: qk * (1 - e), y: 10 * (1 - qk)}); set($.back, {o: e, y: -80 * (1 - e)});
});

// simple silhouettes only: the clothes are not drawn in the rig yet
const sil = girl => `<svg viewBox="0 0 170 250" width="184" height="270" fill="#3b2c5e" stroke="#c3b8ff" stroke-width="3" stroke-dasharray="7 6" stroke-linejoin="round" stroke-linecap="round">${girl
  ? '<path d="M85 14 C52 14 44 44 46 70 C30 104 22 168 18 232 L152 232 C148 168 140 104 124 70 C126 44 118 14 85 14Z"/><circle cx="85" cy="56" r="25" fill="#ffd98a"/><path d="M46 92 C60 128 110 128 124 92" fill="none"/>'
  : '<path d="M60 84 L36 104 L22 162 L42 168 L50 140 L40 232 L130 232 L120 140 L128 168 L148 162 L134 104 L110 84Z"/><path d="M85 88 V126" fill="none"/><circle cx="85" cy="54" r="29" fill="#ffd98a"/><path d="M57 46 C58 16 112 16 113 46 C96 38 74 38 57 46Z"/>'}<g fill="#40150f" stroke="none"><circle cx="76" cy="58" r="3"/><circle cx="94" cy="58" r="3"/></g></svg>`;
scene('dress', `
  ${[['b', 'Galabeya and cap', 80], ['g', 'Isdal with a hood', 350]].map(([k, l, x]) => `<div class="a f-c" data-k="${k}" style="left:${x}px;top:12px;width:240px"><div class="a" data-k="${k}r" style="inset:0 8px -8px;border-radius:24px;background:var(--pr-soft)"></div><div style="position:relative">${sil(k === 'g')}<div class="f-l" style="font-size:22px;margin-top:2px">${l}</div></div></div>`).join('')}
  <div class="f-chip ask a" data-k="sk" style="left:0;right:0;margin:auto;width:max-content;top:322px;font-size:18px">Sketch, not final</div>`,
(c, $) => {
  const a = c.on('dress-1', .6), b = c.on('dress-2', .6);
  set($.b, {x: 120 * (1 - b), o: a, y: 20 * (1 - a)}); set($.g, {x: 60 * (1 - b), o: b});
  $.br.style.opacity = (1 - c.on('dress-2', .4) + c.on('dress-2:choose', .4) - c.on('dress-2:choose', .4, .7)).toFixed(3);
  $.gr.style.opacity = (c.on('dress-2', .4) - c.on('dress-2:choose', .4) + c.on('dress-2:choose', .4, .7)).toFixed(3);
  set($.sk, {o: a});
});

// ================================================================ the ladder
const ST = [[70, 326, '14:39'], [210, 312, '14:49'], [350, 298, '14:59'], [490, 284, '16:38'], [596, 284, '16:58']];
const mon = (k, x) => `<div class="f-mon" data-k="${k}" style="left:${x}px;top:50px;width:270px;height:180px"><div class="a" data-k="${k}c" style="right:6px;top:20px;transform-origin:100% 0"><div style="zoom:.53">${mock('card', 'data-fh="190"')}</div></div></div>`;
scene('ladder', `
  <div data-k="mons" class="a" style="inset:0">${mon('m1', 185)}${mon('m2', 345)}</div>
  <svg class="a" data-k="snd" style="left:290px;top:96px" width="60" height="60" viewBox="0 0 24 24" fill="none" stroke="#c3b8ff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><use href="#i-sound"/></svg>
  <div class="a f-h" data-k="q" style="left:40px;top:112px;font-size:42px">No<br>answer?</div>
  <div class="a" data-k="f1" style="left:0;top:0;width:640px;height:360px;overflow:hidden;transform-origin:50% 38%"><div class="f-full">${full("It's time for Asr.", 'n1')}</div></div>
  <div class="a" data-k="f2" style="left:0;top:0;width:640px;height:360px;overflow:hidden;transform-origin:50% 38%"><div class="f-full">${full('Asr ends in 20 minutes.', 'n2')}</div></div>
  <div class="a" data-k="ax" style="inset:0"><div class="a" style="left:0;right:0;bottom:0;height:98px;background:linear-gradient(180deg,rgba(26,13,23,0),#1a0d17 22%)"></div><svg class="a" style="left:0;top:0" width="640" height="360"><path d="M70 326 H210 V312 H350 V298 H490 V284 H596" fill="none" stroke="rgba(195,184,255,.3)" stroke-width="5" stroke-linejoin="round"/><path data-k="climb" d="M70 326 H210 V312 H350 V298 H490 V284 H596" fill="none" stroke="#c3b8ff" stroke-width="5" stroke-linejoin="round" pathLength="100" stroke-dasharray="0 200"/>
    ${ST.map(([x, y, l], i) => `<circle data-k="d${i}" cx="${x}" cy="${y}" r="9" fill="#1a0d17" stroke="#c3b8ff" stroke-width="4"/><text x="${x}" y="353" text-anchor="middle" font-size="17" fill="${i === 4 ? '#f29aa8' : '#fff2e0'}">${l}</text>`).join('')}<text x="596" y="272" text-anchor="middle" font-size="16" fill="#f29aa8">Maghrib</text></svg></div>`,
(c, $) => {
  const s = [c.on('lad-1', .6), c.on('lad-2:every', .7, -.4), c.on('lad-3:calm', .9, -.2, 'io'), c.on('lad-4:opens', .7, -.3, 'io')];
  const out4 = c.in('lad-4', 'lad-4:opens', .5, -.1, -.35);
  const q0 = c.on('lad-0', .5); set($.q, {o: q0 * (1 - s[0]), x: -30 * s[0]}); const m2 = s[1];
  set($.mons, {o: 1}); set($.m1, {x: 120 * (1 - s[0]) - 157 * m2, y: 10 * (1 - m2), o: 1, s: 1.12 - .12 * m2}); set($.m2, {x: 160 * (1 - m2), o: m2});
  set($.m1c, {o: 1}); set($.m2c, {y: -30 * (1 - c.on('lad-2:every', .6, .1)), o: c.on('lad-2:every', .6, .1)});
  const so = c.in('lad-2:soft', 'lad-3', .35); set($.snd, {o: so, s: 1 + .12 * Math.sin(c.t * 5) * so});
  const f1 = s[2] * (1 - out4 - 0) * (c.t < c.at('lad-4:opens') - .3 ? 1 : 0); set($.f1, {s: .3 + .7 * s[2], o: f1}); set($.f2, {s: .9 + .1 * s[3], o: s[3]});
  noodle($.n1, c.t, {pose: 'still'}); noodle($.n2, c.t, {pose: 'still'});
  const L = 526 + 42, pos = track(c.t, [[c.at('lad-1'), 0], [c.at('lad-1:end'), 100 / L * 100], [c.at('lad-2:ten') + .4, 140 / L * 100], [c.at('lad-2:end'), 230 / L * 100], [c.at('lad-3:twenty') + .4, 294 / L * 100], [c.at('lad-4'), 330 / L * 100], [c.at('lad-4:opens'), 448 / L * 100], [c.end, 500 / L * 100]], EASE.io);
  $.climb.setAttribute('stroke-dasharray', `${pos.toFixed(2)} 200`);
  [0, 140, 294, 448, 568].forEach((v, i) => $['d' + i].setAttribute('fill', pos >= v / L * 100 - .3 && c.t >= c.at('lad-1') ? '#c3b8ff' : '#1a0d17'));
  set($.ax, {o: c.on('lad-0:climbs', .6, -.2)});
});

scene('ladderend', `
  <div class="a" data-k="A" style="inset:0">${[['fajr', 'Fajr', 'ends at sunrise', '06:45', 40], ['isha', 'Isha', 'no last call', '', 330]].map(([i, n, l, v, x]) => `<div class="a f-panel f-c" data-k="${i}" style="left:${x}px;top:76px;width:270px;height:210px;padding-top:24px">${icon(i, 'pi f-pr', 'width:58px;height:58px')}<div class="f-h f-pr" style="margin-top:4px">${n}</div><div class="f-l" style="margin-top:8px;font-size:22px">${l}</div><div class="f-num" style="font-size:30px;margin-top:8px;color:#f4b9a6">${v}</div></div>`).join('')}</div>
  <div class="a" data-k="B" style="inset:0">${['Red glow', 'Jokes', 'Guilt'].map((l, i) => `<div class="a f-panel" data-k="x${i}" style="left:40px;top:${44 + i * 92}px;width:350px;height:78px;display:flex;align-items:center;padding-left:28px;${i ? '' : 'box-shadow:0 0 26px rgba(255,111,97,.6), inset 0 0 0 2px var(--tomato)'}"><span class="f-l" style="font-size:27px;position:relative">${l}${strike('z' + i)}</span></div>`).join('')}<div class="a" style="right:60px;bottom:14px">${fig('still', 290, 'n')}</div></div>`,
(c, $) => {
  const b = c.on('lad-6', .5, -.2), i = c.on('lad-5:isha', .5, -.1), f = c.on('lad-5', .5, -.2);
  set($.A, {o: 1 - b}); set($.fajr, {o: f, y: 20 * (1 - f)}); set($.isha, {o: i, y: 20 * (1 - i)}); set($.B, {o: b});
  ['glow', 'jokes', 'guilty'].forEach((w, j) => { const a = c.on('lad-6', .4, j * .12), k = c.on('lad-6:' + w, .45); set($['x' + j], {o: a * (1 - .5 * k), x: -24 * (1 - a)}); line($['z' + j], k); });
  noodle($.n, c.t, {pose: 'still'});
});

const ALT = [['Gentle', 'stays small', 'M0 150 V118 H164 V150Z'], ['Ladder', 'grows slowly', 'M0 150 V118 H34 V84 H68 V20 H88 V118 H140 V20 H164 V150Z'], ['Firm', 'full at once', 'M0 150 V20 H164 V150Z']];
scene('alt', `
  <div class="a f-c f-h" data-k="h" style="left:0;right:0;top:20px">Prayer strictness</div>
  ${ALT.map(([n, l, d], i) => `<div class="a f-panel" data-k="p${i}" style="left:${18 + i * 206}px;top:74px;width:192px;height:268px;padding:16px 14px"><div class="f-l f-c ${i === 1 ? 'f-pr' : ''}" style="font-size:24px">${n}</div><svg width="164" height="160" viewBox="0 0 164 160" style="margin-top:8px;display:block"><clipPath id="alt${i}"><rect data-k="r${i}" x="0" y="0" width="0" height="160"/></clipPath><path d="M0 20 H164" stroke="rgba(255,242,224,.2)" stroke-width="2" stroke-dasharray="3 5"/><path d="${d}" fill="#c3b8ff" clip-path="url(#alt${i})"/><path d="M0 151 H164" stroke="#d4b3bf" stroke-width="3"/></svg><div class="f-s f-c" style="font-size:18px;margin-top:4px">${l}</div></div>`).join('')}
  <div class="f-chip pr a" data-k="def" style="left:270px;top:324px;font-size:17px;padding:6px 14px">Default</div>`,
(c, $) => {
  const T = [c.at('alt-1:gentle'), c.at('alt-1') - .3, c.at('alt-2:firm')], pr = c.on('alt-1:levels', .5, -.2), df = c.on('alt-2:start', .4);
  T.forEach((a, i) => { const k = EASE.out(clamp((c.t - a) / .5)); set($['p' + i], {o: .35 + .65 * k, y: 12 * (1 - k)}); $['r' + i].setAttribute('width', (164 * EASE.io(clamp((c.t - a - .2) / 2))).toFixed(1)); });
  set($.h, {o: pr, y: -8 * (1 - pr)}); set($.def, {o: df, y: 10 * (1 - df)});
});

// ================================================================ collisions
scene('merge', `<div class="a" data-k="top" style="left:0;top:0;width:640px;height:150px">
  <svg class="a" style="left:0;top:0" width="640" height="150"><path d="M30 92 H610" stroke="#9c7a89" stroke-width="3"/><rect data-k="win" x="120" y="42" width="400" height="100" rx="16" fill="rgba(195,184,255,.13)" stroke="#c3b8ff" stroke-width="2.5" stroke-dasharray="7 6"/><text data-k="wt" x="320" y="30" text-anchor="middle" font-size="19" fill="#c3b8ff">15 min either side</text></svg>
  <div class="f-chip pr a" data-k="p" style="left:266px;top:70px;font-size:22px;padding:10px 18px">${icon('asr')}Asr</div>
  <div class="f-chip a" data-k="b" style="left:0;top:70px;font-size:22px;padding:10px 18px;background:var(--mint);color:#08321f">${icon('stand')}Break</div>
  <div class="f-chip a" data-k="one" style="left:388px;top:70px;font-size:22px;padding:10px 18px;color:var(--mint)">= one stop</div></div>
  <div class="a" data-k="card" style="left:76px;top:156px"><div style="zoom:1.02">${mock('merge', 'data-fh="170"')}</div></div>`,
(c, $) => {
  const w = c.on('merge-1:fifteen', .6, -.4), k = c.on('merge-1:other', .9, 0, 'io'), cd = c.on('merge-1:other', .6, .5);
  const x = track(c.t, [[c.start, 510], [c.at('merge-1:prayer') + .5, 372]]);
  set($.b, {x: lerp(x, 276, k), o: 1 - .999 * clamp(k * 1.6 - .6)}); set($.p, {s: 1 + .12 * pulse(c.t, c.at('merge-1:one') + .2, 1)});
  set($.top, {y: 96 * (1 - k)});
  $.win.setAttribute('opacity', w.toFixed(3)); $.wt.setAttribute('opacity', w.toFixed(3));
  set($.one, {o: cd, x: -20 * (1 - cd)}); set($.card, {o: cd, y: 40 * (1 - cd)});
});

const face = (x, y, col, i) => `<div class="a" style="left:${x}px;top:${y}px;width:132px;height:92px;border-radius:12px;background:${col};overflow:hidden"><div class="a" style="left:46px;top:20px;width:40px;height:40px;border-radius:50%;background:rgba(255,242,224,.75)"></div><div class="a" style="left:26px;top:64px;width:80px;height:60px;border-radius:40px;background:rgba(255,242,224,.75)"></div><div class="a" data-k="tk${i}" style="inset:0;border-radius:12px;box-shadow:inset 0 0 0 4px var(--mint)"></div></div>`;
scene('meet', `${desk([['b1', 'data-st="call" data-tray="held" data-brk="held" data-cls="held"']])}
  <div class="a" data-k="call" style="left:20px;top:56px;width:290px;height:240px;border-radius:16px;background:#141a22;box-shadow:0 12px 30px rgba(0,0,0,.5)">${face(9, 9, '#3f5f77', 0)}${face(149, 9, '#5b4a72', 1)}${face(9, 109, '#6a5340', 2)}${face(149, 109, '#3f6a5a', 3)}<div class="f-chip a" style="left:78px;top:204px;background:var(--tomato);color:#2e0703;font-size:16px">On a call</div></div>
  <div class="a" data-k="card" style="right:8px;top:62px"><div style="zoom:.98">${mock('card', 'data-fh="170"')}</div></div>
  ${[['sound', 'Sound', 0], ['screen', 'Full screen', 1]].map(([i, l, n]) => `<div class="f-chip a" data-k="w${n}" style="left:${334 + n * 126}px;top:300px;font-size:18px">${icon(i)}${l}</div>`).join('')}
  <div class="f-l a" data-k="wl" style="left:334px;top:268px;color:var(--mint)">Waiting for the call to end</div>`,
(c, $) => {
  const k = c.on('meet-1:card', .6), w = c.on('meet-1:sound', .5), e = c.on('meet-1:until', .6, .3);
  range(4).forEach(i => { $['tk' + i].style.opacity = Math.floor(c.t / 1.3) % 4 === i ? 1 : 0; });
  set($.call, {o: 1 - e, s: 1 - .1 * e}); set($.card, {o: k, y: -60 * (1 - k)}); set($.b1, {o: 1});
  range(2).forEach(n => { set($['w' + n], {o: w, y: 12 * (1 - w)}); $['w' + n].style.background = e > .5 ? '#c3b8ff' : 'rgba(18,6,14,.8)'; $['w' + n].style.color = e > .5 ? '#1d1440' : '#9c7a89'; });
  text($.wl, e > .5 ? 'Now they can come' : 'Waiting for the call to end'); set($.wl, {o: w});
});

// The wave is gesture.js, the same drawing the mockup page uses. The scene carries its own copy of the item's layout
// rules, so a browser that still holds an older prayer.css cannot break it. The item is pinned by its left edge: Noodle
// stays put while the name comes out. The camera moves in on the item's own centre.
const ITEM = {left: 488, mid: 560, zoom: 3.3};
scene('share', `<style>
    [data-scene="share"] .wv { display:inline-flex; align-items:center; gap:6px; white-space:nowrap; padding:0 9px 0 5px; }
    [data-scene="share"] .wv-n { width:20px; height:20px; flex:none; position:relative; }
    [data-scene="share"] .wv-n svg { position:absolute; top:0; left:0; height:20px; width:35.84px; max-width:none; display:block; overflow:visible; }
    [data-scene="share"] .wv-t { position:relative; display:block; height:1.3em; line-height:1.3; }
    [data-scene="share"] .wv-b, [data-scene="share"] .wv-p { position:absolute; top:0; left:0; display:inline-flex; align-items:center; gap:5px; }
    [data-scene="share"] .wv-p .pi { width:1.1em; height:1.1em; }
  </style>
  <div class="a" data-k="A" style="inset:0;transform-origin:0 0"><div class="f-desk" style="right:-80px"><div class="f-win" style="left:26px;top:70px;width:300px;height:230px">${lines(9)}</div><div class="f-win" style="left:210px;top:140px;width:330px;height:190px">${lines(7, 250)}</div></div>
    <div class="f-bar" style="right:-80px"><span class="clk">14:39</span><span class="it" data-k="w" style="left:${ITEM.left}px;right:auto"><div><span class="fitem app prtok">${waveItem({name: 'Asr', time: '14:39', icon: icon('asr'), brk: '<span style="color:#c9f8e6">held</span>'})}</span></div></span></div>
    <span class="f-bar" style="background:none"><span class="it" data-k="b2">${mock('item', 'data-st="now" data-tray="still" data-brk="held" data-cls="held"')}</span></span></div>
  <div class="a" data-k="fr" style="inset:0;box-shadow:inset 0 0 0 7px var(--mint);border-radius:4px"></div>
  <div class="f-chip a" data-k="lab" style="left:24px;bottom:22px;background:var(--mint);color:#08321f;font-size:21px">${icon('screen')}Sharing your screen</div>
  <div class="a" data-k="card" style="right:12px;top:96px"><div style="zoom:1.08">${mock('late', 'data-fh="180"')}</div></div>`,
(c, $) => {
  const stop = c.on('share-2:stop', .5), k = c.on('share-2:card#2', .6, -.2);
  const f = c.on('share-1:share', .6, -.2, 'io') * (1 - stop), z = c.on('share-1:screen', .9, -.2, 'io') * (1 - c.on('share-2:stop', .9, -.5, 'io'));
  set($.fr, {o: f, s: 1.25 - .25 * (stop ? 1 : f)}); set($.lab, {o: f, x: -20 * (1 - f)});
  set($.A, {s: 1 + (ITEM.zoom - 1) * z, x: z * (320 - ITEM.zoom * ITEM.mid)});
  drawWave($.w, c.t - c.at('share-1:wave') + .5);
  set($.w, {o: 1 - clamp(k * 2)}); set($.b2, {o: clamp(k * 2 - 1)}); set($.card, {o: k, y: -60 * (1 - k)});
});

scene('sleep', `
  <div class="a" style="left:84px;top:304px;width:520px;height:22px;border-radius:4px 4px 16px 16px;background:#5b4a5a"></div>
  <div class="a" style="left:124px;top:24px;width:440px;height:280px"><div data-k="lid" style="position:absolute;inset:0;transform-origin:50% 100%;background:#120810;border-radius:14px;padding:10px"><div style="position:relative;width:420px;height:262px;overflow:hidden;border-radius:7px"><div class="f-desk"></div><div class="a" data-k="dark" style="inset:0;background:#0b060a"></div><div class="a" data-k="card" style="left:12px;top:40px"><div style="zoom:.83">${mock('late', 'data-fh="190"')}</div></div></div></div></div>
  <div class="f-num a f-pr" data-k="z" style="left:318px;top:160px;font-size:56px">z z</div>
  <div class="f-num a f-c" style="left:244px;top:60px;width:200px;font-size:60px" data-k="tm">14:20</div>`,
(c, $) => {
  const o = c.on('sleep-1:wakes', .9, -.4, 'io'), k = c.on('sleep-1:wakes', .6, .5);
  set($.tm, {x: -280 * o, y: -52 * o, s: 1 - .55 * o});
  $.lid.style.transform = `scaleY(${(.05 + .95 * o).toFixed(3)})`; $.dark.style.opacity = 1 - o; set($.card, {o: k, y: -30 * (1 - k)});
  set($.z, {o: 1 - o, y: 70 + 10 * Math.sin(c.t * 1.6)}); text($.tm, hhmm(track(c.t, [[c.start, 14 + 20 / 60], [c.at('sleep-1:wakes'), 15 + 5 / 60]], EASE.lin)));
});

const onoff = (k, on) => `<div class="f-tog" style="zoom:.8;${on ? 'background:#c3b8ff' : ''}" data-k="${k}"><i ${on ? 'style="left:43px;background:#1d1440"' : ''}></i></div>`;
scene('dnd', `<div class="a" style="inset:0">${desk([['b0', 'data-st="none" data-tray="held" data-brk="held" data-cls="held"'], ['b2', 'data-st="none" data-tray="away" data-brk=" "'], ['b1', 'data-st="now" data-tray="still" data-brk="held" data-cls="held"']])}</div>
  <div class="a" data-k="A" style="inset:0"><div class="a f-panel f-row" style="left:24px;top:54px;width:330px;height:70px;font-size:23px">${icon('isha')}<span>Do Not Disturb</span>${onoff('t0', 1)}</div>
    <div class="f-chip a" data-k="bw" style="left:24px;top:140px;font-size:20px;color:var(--mint)">${icon('stand')}Break waits</div>
    <div class="a" data-k="card" style="right:12px;top:150px"><div style="zoom:1.04">${mock('card', 'data-fh="180"')}</div></div></div>
  <div class="a f-panel" data-k="B" style="left:130px;top:84px;width:380px;height:226px"><div class="f-l" style="font-size:25px;padding:20px 24px 12px">Done for today</div>
    <div class="f-row" style="height:70px;font-size:23px;padding:0 24px;border-top:1px solid rgba(255,214,170,.1)">${icon('stand', 'pi f-mint')}<span>Breaks</span><div class="f-tog" style="zoom:.8" data-k="t1"><i data-k="k1"></i></div></div>
    <div class="f-row" data-k="r2" style="height:70px;font-size:23px;padding:0 24px;border-top:1px solid rgba(255,214,170,.1)">${icon('maghrib', 'pi f-pr')}<span>Prayer</span>${onoff('t2', 1)}</div></div>`,
(c, $) => {
  const w = c.on('dnd-1:wait', .5, -.1), k = c.on('dnd-1:prayer', .6, -.2), d = c.on('dnd-1:done', .5, -.2, 'io'), off = c.on('dnd-1:stops', .4, 0, 'io'), p = pulse(c.t, c.at('dnd-1:prayers'), 1);
  set($.b0, {o: 1 - k}); set($.b1, {o: k * (1 - d)}); set($.b2, {o: d}); set($.bw, {o: w, x: -20 * (1 - w)}); set($.card, {o: k, y: -60 * (1 - k)});
  set($.A, {o: 1 - d}); set($.B, {o: d, y: 24 * (1 - d)});
  set($.k1, {x: 38 * (1 - off)}); $.t1.style.background = off < .5 ? '#7ef0c4' : 'rgba(255,242,224,.14)'; $.k1.style.background = off < .5 ? '#08321f' : '#d4b3bf';
  $.r2.style.background = `rgba(195,184,255,${(.22 * p).toFixed(3)})`;
});

// ================================================================ the times
scene('city', `
  <div class="a f-panel" style="left:28px;top:24px;width:330px;height:312px;padding:22px"><div class="f-l" style="font-size:24px">Which city are you in?</div>
    <div style="display:flex;align-items:center;gap:10px;background:var(--sunk);border-radius:14px;padding:12px 14px;margin:16px 0 12px;box-shadow:inset 0 0 0 2px var(--pr-line);font:600 22px var(--text);height:54px">${icon('search')}<span data-k="ty"></span><i data-k="car" style="width:2px;height:24px;background:var(--pr);margin-left:-8px"></i></div>
    ${[['Cairo', 'Egypt'], ['Cairns', 'Australia'], ['Caicó', 'Brazil']].map(([a, b], i) => `<div class="f-row" data-k="r${i}" style="border-radius:14px;font-size:22px;height:50px">${a}<small style="font-size:17px">${b}</small></div>`).join('')}</div>
  <div class="a" data-k="t" style="left:384px;top:24px;width:230px">${PRAYERS.map((p, i) => `<div class="f-row" data-k="t${i}" style="height:44px;font-size:22px;padding:0 6px">${icon(p[0], 'pi f-pr')}${p[1]}<span style="font-variant-numeric:tabular-nums">${p[4]}</span></div>`).join('')}</div>
  <div class="f-chip a" data-k="loc" style="left:384px;top:276px;font-size:20px;color:var(--muted)">${icon('pin')}<span style="position:relative">Location${strike('ls')}</span></div>`,
(c, $) => {
  const a = c.start + 1.1, n = clamp(Math.floor((c.t - a) / .22) + 1, 0, 3), pick = c.on('city-1:city', .3, .5);
  text($.ty, pick > .5 ? 'Cairo' : 'Cai'.slice(0, n)); $.car.style.opacity = Math.floor(c.t * 2) % 2;
  range(3).forEach(i => { const k = clamp((c.t - a - .5 - i * .08) / .3); set($['r' + i], {o: k * (i ? 1 - .5 * pick : 1), y: 8 * (1 - k)}); });
  $.r0.style.background = `rgba(195,184,255,${(.3 * pick).toFixed(3)})`;
  range(5).forEach(i => { const k = c.on('city-1:computer', .4, i * .16); set($['t' + i], {o: k, x: 24 * (1 - k)}); });
  const l = c.on('city-1:never', .4); set($.loc, {o: l}); line($.ls, c.on('city-1:location', .4));
});

const HX = 320, HY = 150, R = 205;
scene('method', `
  <div class="a" data-k="sky" style="left:0;right:0;top:0;height:150px"></div>
  <svg class="a" style="left:0;top:0" width="640" height="360"><rect y="150" width="640" height="210" fill="#1d0f1a"/><path d="M0 150 H640" stroke="#fff2e0" stroke-width="3"/><text x="16" y="140" font-size="18" fill="#fff2e0">Horizon</text>
    <path data-k="ray" stroke="#c3b8ff" stroke-width="3" stroke-dasharray="6 6" fill="none"/><path data-k="ang" stroke="#c3b8ff" stroke-width="5" fill="none"/><circle data-k="sun" r="22" fill="#ffc95c"/><text data-k="deg" font-size="40" fill="#c3b8ff" text-anchor="start"></text><text data-k="nm" font-size="24" fill="#fff2e0" text-anchor="start"></text></svg>
  <div class="a f-panel" data-k="p" style="left:24px;bottom:20px;height:62px;display:flex;align-items:center;gap:14px;padding:0 20px;font:600 19px var(--display)">${icon('pin', 'pi f-pr')}Cairo<span class="f-pr">Egyptian General Authority of Survey</span></div>`,
(c, $) => {
  // Fajr: 19.5 degrees below the horizon; Isha: 17.5 (the Egyptian preset). The angle is drawn twice as steep so it reads.
  const isha = c.on('method-1:isha', .9, -.3, 'io'), d = lerp(track(c.t, [[c.start, 2], [c.at('method-1:fajr'), 19.5]]), 17.5, isha), a = d * 2 * Math.PI / 180, dir = isha > .5 ? -1 : 1, sq = Math.abs(1 - 2 * isha);
  const sx = HX + dir * R * Math.cos(a) * sq, sy = HY + R * Math.sin(a) * .8;
  $.sun.setAttribute('cx', sx.toFixed(1)); $.sun.setAttribute('cy', sy.toFixed(1)); $.ray.setAttribute('d', `M${HX} ${HY} L${sx.toFixed(1)} ${sy.toFixed(1)}`);
  const ax = HX + (sx - HX) * .4, ay = HY + (sy - HY) * .4; $.ang.setAttribute('d', `M${(HX + dir * 104 * sq).toFixed(1)} ${HY} Q${(HX + dir * 108 * sq).toFixed(1)} ${(HY + (ay - HY) * .6).toFixed(1)} ${ax.toFixed(1)} ${ay.toFixed(1)}`);
  text($.deg, `${d.toFixed(1)}°`); text($.nm, isha > .5 ? 'Isha' : 'Fajr'); for (const [el, y] of [[$.nm, 196], [$.deg, 236]]) { el.setAttribute('x', isha > .5 ? 380 : 180); el.setAttribute('y', y); }
  $.sky.style.background = `linear-gradient(180deg,#14122e,${mix('#c98a7a', '#3a3468', clamp(d / 19))})`;
  const p = c.on('method-1:pick', .5); set($.p, {o: p, y: 20 * (1 - p)});
});

scene('adjust', `
  <div class="a f-c" style="left:0;right:0;top:30px"><span class="f-h f-pr" style="font-size:34px">Maghrib <span class="ar">المغرب</span></span></div>
  <div class="a f-num f-c" data-k="tm" style="left:0;right:0;top:100px;font-size:92px">16:58</div>
  <div class="a f-panel" style="left:180px;top:216px;width:280px;height:72px;display:flex;align-items:center;justify-content:space-between;padding:0 28px;font:600 32px var(--display)"><span class="f-pr">−</span><span data-k="v">0 min</span><span class="f-pr" data-k="pl">+</span></div>
  <svg class="a" style="left:0;top:296px" width="640" height="60"><path d="M80 16 H560" stroke="rgba(195,184,255,.35)" stroke-width="6" stroke-linecap="round"/><text x="80" y="46" text-anchor="middle" font-size="18" fill="#d4b3bf">−30</text><text x="560" y="46" text-anchor="middle" font-size="18" fill="#d4b3bf">+30</text><circle data-k="dot" cy="16" r="11" fill="#c3b8ff"/></svg>`,
(c, $) => {
  const a = c.at('adjust-1:move'), v = Math.round(track(c.t, [[a, 0], [a + .7, 2], [c.at('adjust-1:thirty') - .3, 2], [c.at('adjust-1:thirty') + .5, 30], [c.at('adjust-1:thirty') + 1.5, -30], [c.end - .1, 2]]));
  text($.tm, hhmm(16 + (58 + v + .01) / 60)); text($.v, `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v)} min`); $.dot.setAttribute('cx', 320 + v * 8);
});

// adhan-js minus the published table, per prayer, as on how-it-works.html
const CHECK = [['Istanbul', '17 Dec', [0, 0, 0, 0, 0, 0], 'check-1:istanbul'], ['Jakarta', '17 Dec, +2 rule', [0, 0, 0, 0, 0], 'check-1:jakarta'], ['Cairo', '18 Nov', [0, 0, 1, 0, 1, 0], 'check-2:cairo'], ['Cairo', '17 Jun', [0, 1, 2, 1, 1, 1], 'check-2:cairo'], ['London', '17 Dec, one mosque', [3, 3, 0, -1, 0, -2], 'check-2:london']];
const cxOf = v => 386 + v * 66;
scene('check', `<svg class="a" style="left:0;top:0" width="640" height="360"><text x="386" y="28" text-anchor="middle" font-size="19" fill="#d4b3bf">Minutes off the published table</text>
  <rect x="${cxOf(0) - 30}" y="42" width="60" height="276" rx="14" fill="rgba(126,240,196,.1)"/>
  ${range(7).map(i => i - 3).map(v => `<path d="M${cxOf(v)} 44 V316" stroke="rgba(255,214,170,.16)" stroke-width="1.5"/><text x="${cxOf(v)}" y="342" text-anchor="middle" font-size="19" fill="${v ? '#d4b3bf' : '#7ef0c4'}">${v > 0 ? '+' + v : v < 0 ? '−' + -v : 'exact'}</text>`).join('')}
  ${CHECK.map(([n, d, vals], r) => { const seen = {}, tot = vals.reduce((m, v) => ({...m, [v]: (m[v] || 0) + 1}), {}); return `<g data-k="g${r}"><text x="16" y="${70 + r * 54}" font-size="22" fill="#fff2e0">${n}</text><text x="16" y="${89 + r * 54}" font-size="15" fill="#d4b3bf">${d}</text></g>` + vals.map((v, i) => { const j = seen[v] = (seen[v] ?? -1) + 1, m = tot[v], cols = Math.min(3, m), row = Math.floor(j / 3), inRow = Math.min(3, m - row * 3); return `<circle data-k="d${r}_${i}" cx="${cxOf(v) + ((j % 3) - (inRow - 1) / 2) * 17}" cy="${73 + r * 54 + (m > 3 ? (row - .5) * 17 : 0)}" r="7.5" fill="${v ? '#c3b8ff' : '#7ef0c4'}"/>`; }).join(''); }).join('')}</svg>`,
(c, $) => CHECK.forEach(([, , vals, cue], r) => {
  const late = r === 3 ? .5 : 0; $['g' + r].setAttribute('opacity', (.25 + .75 * c.on(cue, .3, late)).toFixed(3));
  vals.forEach((v, i) => { const k = c.on(cue, .55, late + .15 + i * .1), el = $[`d${r}_${i}`]; el.setAttribute('opacity', clamp(k * 3).toFixed(3)); el.setAttribute('transform', `translate(${((1 - k) * (620 - cxOf(v))).toFixed(1)} 0)`); });
}));

const latY = l => 330 - l * 3.55;
scene('north', `<svg class="a" style="left:0;top:0" width="640" height="360"><defs><clipPath id="gl"><circle cx="230" cy="330" r="312"/></clipPath></defs>
  <circle cx="230" cy="330" r="312" fill="#26405a"/><g clip-path="url(#gl)">${[0, 15, 30, 45, 60, 75].map(l => `<path d="M-100 ${latY(l)} H560" stroke="rgba(255,255,255,.12)" stroke-width="2"/>`).join('')}<rect data-k="cap" x="-100" y="0" width="700" height="${latY(65)}" fill="#1a0d17" opacity=".7"/></g>
  <path data-k="ln" d="M20 ${latY(65)} H440" stroke="#ffc95c" stroke-width="4" stroke-dasharray="9 7"/><text data-k="lt" x="452" y="${latY(65) + 8}" font-size="28" fill="#ffc95c">65°</text>
  ${[['Tromsø', 69.6, 250], ['Oslo', 59.9, 190], ['London', 51.5, 120], ['Cairo', 30, 260]].map(([n, l, x], i) => `<g data-k="p${i}"><circle cx="${x}" cy="${latY(l)}" r="8" fill="${i ? '#7ef0c4' : '#9c7a89'}"/><text x="${x + 16}" y="${latY(l) + 7}" font-size="21" fill="${i ? '#fff2e0' : '#d4b3bf'}">${n}</text></g>`).join('')}</svg>
  <div class="a" data-k="msg" style="left:452px;top:20px;width:176px"><div class="f-l" style="font-size:22px">No cities here in version 1</div></div>`,
(c, $) => {
  range(4).forEach(i => $['p' + i].setAttribute('opacity', c.on('north-1', .4, (3 - i) * .25).toFixed(3)));
  const b = c.on('north-1:breaks', .7), l = c.on('north-1:above', .6, -.2); $.cap.setAttribute('opacity', (.7 * b).toFixed(3)); $.ln.setAttribute('opacity', l.toFixed(3)); $.lt.setAttribute('opacity', l.toFixed(3)); set($.msg, {o: l});
});

// ================================================================ settings
const row = (l, r, i = '', k = '') => `<div class="f-row" ${k ? `data-k="${k}"` : ''} style="border-top:1px solid rgba(255,214,170,.1)">${i ? icon(i) : ''}<span>${l}</span>${r}</div>`;
const seg = (o, on = 0) => `<span class="segb">${o.map((x, i) => `<span class="${i === on ? 'on' : ''}">${x}</span>`).join('')}</span>`;
const step = v => `<span style="display:flex;gap:14px;align-items:center"><span class="stepr"><b>−</b><span style="min-width:64px">${v}</span><b>+</b></span><i class="tog on"></i></span>`;
scene('settings', `
  <div class="a f-panel" style="left:36px;top:18px;width:568px;height:324px;overflow:hidden"><div class="f-row" style="height:62px;font-size:22px;background:#47263f;position:relative;z-index:2">${icon('maghrib', 'pi f-pr')}<span>Prayer reminders</span><div class="f-tog" data-k="tg" style="zoom:.8"><i data-k="kn"></i></div></div>
    <div class="a" data-k="off" style="left:0;right:0;top:170px"><div class="f-l f-c" style="color:var(--dim);font-size:22px">Everything else hidden</div></div>
    <div data-k="list" class="a" style="left:0;right:0;top:62px">
      ${row('City', '<span class="selb" style="font-size:17px">Cairo, Egypt</span>', 'pin', 'r0')}${row('Method', '<span class="selb" style="font-size:17px">Egyptian Survey</span>', '', 'r1')}${row('Asr', seg(['Standard', 'Hanafi']), 'asr', 'r2')}${row('Character', seg(['Boy', 'Girl']), '', 'r3')}<div style="height:52px"></div>
      ${PRAYERS.map((p, i) => row(p[1], step(i === 3 ? '+2 min' : '0 min'), p[0], 'q' + i)).join('')}
      ${row('Prayer strictness', seg(['Gentle', 'Ladder', 'Firm'], 1), '', 'st')}${row('Sound', seg(['None', 'Soft chime']), 'sound', 's0')}${row('My own sound file', '<span class="later" style="font-size:15px">Later</span>', '', 's1')}${row('Adhan', '<span class="later" style="font-size:15px">Parked</span>', '', 's2')}
      <div style="height:104px"></div>${row("Friday's Dhuhr", '<span class="f-pr" style="font-size:22px">Jumu\'ah <span class="ar">الجمعة</span></span>', 'dhuhr', 'f0')}${row("Heads-up before Jumu'ah", '<span class="stepr"><b>−</b><span style="min-width:64px">30 min</span><b>+</b></span>', '', 'f1')}
    </div></div>`,
(c, $) => {
  const on = c.on('set-1:turns', .4, 0, 'io'), show = c.on('set-2', .5, -.2);
  set($.kn, {x: 38 * on}); $.tg.style.background = on > .5 ? '#c3b8ff' : 'rgba(255,242,224,.14)'; $.kn.style.background = on > .5 ? '#1d1440' : '#d4b3bf';
  set($.off, {o: c.on('set-1:until', .4) * (1 - show)});
  const y = track(c.t, [[c.at('set-3') - .3, 0], [c.at('set-3') + .5, -260], [c.at('set-3:strictness') - .5, -260], [c.at('set-3:strictness') + .2, -322], [c.at('set-4') - .3, -322], [c.at('set-4') + .5, -572], [c.at('set-5') - .3, -572], [c.at('set-5') + .5, -832]]);
  set($.list, {o: show, y: y + 24 * (1 - show)});
  const hot = {r0: 'set-2:city', r1: 'set-2:method', r2: 'set-2:asr', st: 'set-3:strictness', s0: 'set-4:none', s2: 'set-4:adhan', s1: 'set-4:own', f0: 'set-5:called', f1: 'set-5:thirty'};
  for (const [k, cue] of Object.entries(hot)) $[k].style.background = `rgba(195,184,255,${(.2 * c.in(cue, cue, .3, 0, 1.6)).toFixed(3)})`;
  range(5).forEach(i => { $['q' + i].style.background = `rgba(195,184,255,${(.2 * c.in('set-3', 'set-3', .25, .5 + i * .28, .9 + i * .28)).toFixed(3)})`; });
});

// ================================================================ privacy
scene('privacy', `
  <div class="a" style="left:36px;top:52px;width:340px;height:220px;border-radius:16px;background:#120810;padding:10px"><div style="width:320px;height:200px;border-radius:8px;background:linear-gradient(160deg,#35506a,#1b2c3d)"></div></div><div class="a" style="left:12px;top:272px;width:388px;height:18px;border-radius:3px 3px 14px 14px;background:#5b4a5a"></div>
  <div class="f-chip pr a" data-k="city" style="left:70px;top:84px;font-size:22px">${icon('pin')}Cairo</div>
  <div class="a" style="left:66px;top:150px;display:flex;gap:16px">${PRAYERS.map((p, i) => `<span data-k="i${i}" style="display:block">${icon(p[0], 'pi f-pr', 'width:40px;height:40px')}</span>`).join('')}</div>
  <div class="a" data-k="wall" style="left:420px;top:40px;width:6px;height:262px;border-radius:6px;background:var(--pr)"></div>
  <div class="a" data-k="cloud" style="left:466px;top:92px;color:var(--dim)">${icon('cloud', 'pi', 'width:130px;height:130px;stroke-width:1.2')}</div>
  <div class="f-l a f-c" data-k="lab" style="left:436px;top:226px;width:190px;font-size:23px">No network needed</div>
  <div class="f-chip a" data-k="pk" style="left:220px;top:210px;font-size:19px;background:#1d1440;color:var(--pr)">05:12 … 18:21</div>`,
(c, $) => {
  const w = c.on('priv-1:never', .5), hit = c.at('priv-1:never') + .2, n = c.on('priv-1:need', .5, -.2);
  const u = c.t - c.start; range(5).forEach(i => { $['i' + i].style.transform = `translateY(${(4 * Math.sin(u * 2 + i)).toFixed(2)}px)`; });
  set($.wall, {o: w, s: .3 + .7 * w}); set($.pk, {x: track(c.t, [[hit - 1, 0], [hit + .3, 44], [hit + .9, 6]]), o: 1}); set($.cloud, {o: 1 - .6 * n}); set($.lab, {o: n, y: 10 * (1 - n)});
});
scene('log', `<div class="f-l a" style="left:60px;top:26px;font-size:26px">History</div>
  ${[['10:45', '5 min'], ['11:52', '12 min'], ['13:49', '5 min'], ['14:39', '12 min']].map(([t, m], i) => `<div class="a f-panel f-row" data-k="r${i}" style="left:60px;top:${72 + i * 66}px;width:520px;height:58px;font-size:24px"><span style="width:86px;color:var(--muted)">${t}</span>${icon('stand', 'pi f-mint')}<span>Break</span><span class="f-mint">${m}</span></div>`).join('')}`,
(c, $) => range(4).forEach(i => { const k = c.on('priv-2', .45, .2 + i * .3), g = pulse(c.t, c.at('priv-2:ordinary') + (i === 3 ? .2 : 0), 1) * (i % 2); set($['r' + i], {o: k, x: 40 * (1 - k), s: 1 + .03 * g}); }));

// ================================================================ the plan
const PLAN = [['Times you can check', '1 to 2 days', 1.5], ['Cities', '1 day', 1], ['Settings', '2 to 3 days', 2.5], ['Behaviour', '3 to 4 days', 3.5], ['Drawing, both apps', '3 days', 3], ['Edge cases', '2 days', 2], ['Sound, then a trial', '2 days + a week', 2]];
const cum = PLAN.map((p, i) => PLAN.slice(0, i).reduce((a, x) => a + x[2], 0));
scene('build', `${PLAN.map(([n, d], i) => `<div class="a" data-k="r${i}" style="left:20px;top:${14 + i * 41}px;width:600px;height:38px"><span class="a f-l" style="left:0;top:7px;color:var(--dim)">${i + 1}</span><span class="a f-l" style="left:26px;top:7px">${n}</span><span class="a" data-k="b${i}" style="left:${226 + cum[i] * 14}px;top:4px;width:${PLAN[i][2] * 14}px;height:30px;border-radius:9px;background:${i ? 'var(--pasta)' : 'var(--pr)'};transform-origin:0 50%"></span><span class="a f-s" style="${i > 3 ? `right:0` : `left:${226 + (cum[i] + PLAN[i][2]) * 14 + 10}px`};top:9px;font-size:17px;white-space:nowrap;${i > 3 ? 'display:none' : ''}">${d}</span>${i > 3 ? `<span class="a f-s" style="right:0;top:9px;font-size:17px">${d}</span>` : ''}</div>`).join('')}
  <div class="f-chip line a" data-k="sum" style="left:226px;top:308px;font-size:21px">14 to 17 days</div><div class="f-chip ask a" data-k="plus" style="left:396px;top:308px;font-size:18px">+ ladder, clothes</div>`,
(c, $) => {
  const q = ['build-1:times', 'build-2:cities', 'build-2:settings', 'build-2:behaviour', 'build-2:drawing', 'build-3:edge', 'build-3:sound'];
  q.forEach((cue, i) => { const k = c.on(cue, .6, -.1); set($['r' + i], {o: .3 + .7 * k}); $['b' + i].style.transform = `scaleX(${Math.max(.001, k).toFixed(3)})`; });
  const s = c.on('build-4', .5), p = c.on('build-4:ladder', .5, -.2); set($.sum, {o: s, y: 10 * (1 - s)}); set($.plus, {o: p, x: -14 * (1 - p)});
});

// ================================================================ decisions
// only what is still open; the last value is which answer is suggested
const DEC = [['Sound is None', 'the ladder’s soft sound', ['Stay silent', 'Play it'], 0], ['Waited twice', 'then the last call', ['Going now only', 'Ten more'], 0], ['Laptop slept', 'the late card', ['Climbs too', 'Stays put'], 0]];
scene('decide', `${DEC.map(([q, sub, o, p], i) => `<div class="a f-panel" data-k="r${i}" style="left:24px;top:${20 + i * 110}px;width:592px;height:98px;display:flex;align-items:center;gap:12px;padding:0 18px"><span class="f-num f-pr" style="font-size:36px;width:30px">${i + 1}</span><span class="f-l" style="font-size:23px;width:226px">${q}<small class="f-s" style="display:block;font-size:16px;margin-top:3px">${sub}</small></span>${o.map((x, j) => `<span class="f-chip ${j === p ? 'line' : ''}" style="font-size:19px;padding:10px 15px;position:relative;top:-8px">${x}${j === p ? '<small class="f-s" style="position:absolute;left:0;right:0;top:42px;text-align:center;font-size:15px">suggested</small>' : ''}</span>`).join('')}</div>`).join('')}`,
(c, $) => DEC.forEach((_, i) => {
  const a = c.on('dec-1:three', .5, i * .15 - .2), k = c.on(`dec-${i + 2}`, .5, -.2), past = i < 2 ? c.on(`dec-${i + 3}`, .4) : 0;
  set($['r' + i], {o: a * (.35 + .65 * k) * (1 - .4 * past), y: 14 * (1 - a)});
}));
scene('rest', `
  <div class="a" style="left:28px;top:28px;width:400px"><div class="f-l" style="font-size:24px;margin-bottom:14px">Each has a suggestion</div><div style="display:flex;flex-wrap:wrap;gap:10px">${['Heads-up', 'The bar', 'Names', "Jumu'ah", 'Sound', 'Break merging', 'City list', 'After sleep', 'Far north', 'Pausing', 'Hijri date'].map((x, i) => `<span class="f-chip" data-k="c${i}" style="font-size:19px;padding:10px 16px">${x}</span>`).join('')}</div></div>
  <div class="f-light" style="left:420px;top:210px;width:230px;height:160px"></div><div class="a" style="right:20px;bottom:12px">${fig('back', 300, 'n')}</div>`,
(c, $) => {
  range(11).forEach(i => { const k = c.on('dec-5', .4, i * .16); set($['c' + i], {o: k, s: .85 + .15 * k}); });
  noodle($.n, c.t, {from: 'still', pose: 'back', k: c.on('dec-6', .8, 0, 'io')});
});
