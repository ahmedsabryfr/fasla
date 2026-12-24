/* Today's surfaces, rebuilt from extension/stylesheet.css, extension/lib/ and core/ (read only): the words come from
   core/copy.js, the figures from core/cast.js, the motion from core/motion.js. For the "Today" side of the page. */
import {drawFigure, drawTray, STAGES} from './today-core/cast.js';
import * as Copy from './today-core/copy.js';
import {MOTION} from './today-core/motion.js';
import {h, at, show, BAR, clamp, I} from './kit.js';

let n = 0;
export const fig = (key, H, opts = {}) => {
  const f = drawFigure(key, null, H, {idp: `o${n++}_`, ...opts});
  return `<span class="ofig" style="height:${H}px;width:${Math.round(H * f.ratio)}px;flex:none;display:block">${f.svg.replace('<svg', '<svg style="width:100%;height:100%;display:block"')}</span>`;
};
export const tray = key => drawTray(key, null, {idp: `o${n++}_`}).replace('<svg', '<svg style="width:20px;height:20px;display:block"');
const btn = (l, c) => `<span class="btn ${c}">${l}</span>`;
export const old = {
  nudge: (cast = 'due') => `<div class="app nudge-a"><div class="card" style="width:372px"><div class="kicker">Minute 50 · break is due</div><div class="card-title">${Copy.nudge[0].title}</div><div class="card-body">That's 50 minutes. Stand up with me for 5?</div><div class="btns">${btn('Start break, 5 min', 'go')}${btn('5 more minutes', 'ghost')}</div><div class="card-foot"><span class="dim lg">I'll let go in 20 s</span><span class="dim">2 snoozes left</span></div></div>${fig(cast, STAGES.nudge.height)}</div>`,
  nag: () => `<div class="app card nag-card">${fig('late', STAGES.nag.height)}<div class="nag-col" style="width:400px"><div class="kicker hot">Ignored for 3 minutes</div><div class="card-title big">${Copy.nag[0].title}</div><div class="card-body">${Copy.nag[0].body}</div><div class="btns">${btn('Start break, 5 min', 'go')}${btn('Last 5 min', 'ghost')}${btn('Skip', 'bad')}</div><div class="card-foot line"><span class="dim">I'm on your other screen too. Looking away won't help.</span></div></div></div>`,
  press: () => `<div class="app press" style="width:600px"><div class="card"><div class="kicker hot">Level 4 of 5 · 8 min overdue</div><div class="loud">FINAL NOTICE.</div><div class="card-body">${Copy.pressure[0].body.grey}</div><div class="counter">Takeover in 6:24</div><div class="btns">${btn('Start break, 5 min', 'go')}${btn('Skip, costs your 2 day streak', 'bad')}</div></div><div class="onTop">${fig('pressure', STAGES.pressure.height)}</div></div>`,
  toast: (cast, title, body = '', foot = '', whole = false) => `<div class="app card toast ${whole ? 'full' : ''}">${whole ? fig(cast, 140) : `<div class="bust-sq">${fig(cast, 72)}</div>`}<div class="toast-col"><div class="card-title">${title}</div>${body ? `<div class="card-body">${body}</div>` : ''}${foot}</div></div>`,
  // 1440 x 810, one screen: the message left, Noodle and the list right (extension/lib/takeover.js)
  take: (one = true) => `<div class="app take"><div style="position:absolute;left:${one ? 90 : 60}px;top:${one ? 110 : 60}px;width:640px"><div class="kicker hot">Takeover · ignored for 15 minutes</div><div style="font:700 150px/1.1 var(--display);letter-spacing:-4px;color:var(--pasta)">GET UP.</div><div style="font:600 20px/1.4 var(--text);color:var(--muted)">${Copy.takeover.forcedSub}</div><div style="display:flex;gap:44px;margin-top:40px;align-items:center"><div class="ring"><svg width="250" height="250" viewBox="0 0 250 250"><circle cx="125" cy="125" r="112" fill="none" stroke="rgba(18,6,14,.6)" stroke-width="16"/><circle class="tkr" cx="125" cy="125" r="112" fill="none" stroke="#7ef0c4" stroke-width="16" stroke-linecap="round" pathLength="100" stroke-dasharray="90 100" transform="rotate(-90 125 125)"/></svg><div class="ring-in"><b class="tkc" style="font:600 64px var(--display)">4:30</b><span class="dim" style="font-size:14px;color:var(--muted)">of your 5 minutes</span></div></div><div style="display:flex;flex-direction:column;gap:14px;align-items:flex-start"><div style="display:flex;gap:14px;align-items:center">${btn('I drank a glass', 'go')}<span class="glasses">${'<i class="full"></i>'.repeat(3)}${'<i></i>'.repeat(5)}</span></div><span class="dim">${Copy.water[1]}</span><div class="escbox"><span class="keycap">Esc<i></i></span><span class="esc-text">${Copy.takeover.escForced(2)}</span></div></div></div></div>${one ? `<div style="position:absolute;right:70px;top:50px;width:500px"><div style="display:flex;justify-content:space-between;align-items:flex-end"><div style="font:600 58px/1.1 var(--display)">Reach up.<br>Like me.<br><span style="color:var(--mint)">Higher.</span></div>${fig('step-reach', 300)}</div><div class="steplist" style="margin-top:20px">${Copy.stretches.map((s, i) => `<div class="step ${i === 1 ? 'on' : i ? '' : 'done'}" style="padding:12px 18px"><b>${i + 1}</b><span class="t">${s.text}</span><span class="dim">${s.sec ? '0:' + s.sec : 'rest'}</span></div>`).join('')}</div></div>` : ''}</div>`,
  menu: () => { const row = (i, t, r = '') => `<div class="row">${i}<span>${t}</span><span class="sp"></span>${r}</div>`; return `<div class="app pop gn" style="width:414px"><div class="pop-head"><div class="stage" style="width:116px">${fig('slump', 164)}</div><div class="pop-headcol"><div class="kicker">Minute 31 of 55</div><div class="pop-title">19 min till<br>you stand up</div><div class="pop-quip">I am becoming a croissant.</div></div></div><div><div class="cycle"><div class="cycle-track"><div class="cycle-move"></div><div class="cycle-fill" style="width:56%"></div></div><i class="cycle-eye past" style="left:36%"></i><i class="cycle-eye" style="left:72%"></i></div><div class="cycle-labels"><span class="dim">eyes every 20 min</span><span class="dim">move, 5 min</span></div></div><div class="tiles"><div class="tile"><span class="tile-big">3 of 4</span><span class="tile-cap">move breaks</span></div><div class="tile"><span class="tile-big" style="display:flex;justify-content:space-between">3 of 8<span class="chip">+1</span></span><span class="tile-cap">glasses</span></div><div class="tile"><span class="tile-big">2 days</span><span class="tile-cap">streak</span></div></div><span class="btn go">Break now, I'm standing</span><div class="rows">${row(I.call, "Hold, I'm in a meeting", '<span class="chip">30 min</span><span class="chip">60 min</span>')}${row(I.moon, 'Done for today', '<span class="dim">pause till tomorrow</span>')}</div><div class="foot-btns"><span class="fb">Stats</span><span class="fb" style="opacity:.45">Make him yours</span><span class="fb">Settings</span></div></div>`; },
};

// today's bar item: always his head and a number (extension/lib/indicator.js)
export class OldChip {
  constructor(sc) { this.el = h('<div class="ind" style="position:absolute;right:88px;top:3px;z-index:31;font-family:Fredoka"><span></span><b style="font-weight:600"></b></div>'); sc.el.append(this.el); }
  keys(list, t) {
    let i = 0; while (i + 1 < list.length && list[i + 1][0] <= t) i++;
    const [, cast, text, cls] = list[i];
    if (this.k !== cast) { this.k = cast; this.el.firstChild.innerHTML = tray(cast); }
    this.el.lastChild.textContent = text; this.el.className = 'ind ' + (cls || '');
    // the pulse of core/motion.js
    const p = MOTION.pulse[cls === 'late' ? 'late' : cls === 'warn' ? 'warn' : ''];
    this.el.style.opacity = p ? 1 - (1 - MOTION.pulse.opacity) * (1 - Math.cos(t / p * Math.PI)) / 2 : 1;
  }
}
// a card that arrives and leaves as today's do: 260 ms and 16 px in, 180 ms out
export class OldCard {
  constructor(sc, html, place) {
    this.el = h(`<div style="position:absolute;z-index:12;opacity:0">${html}</div>`); sc.el.append(this.el);
    const W = this.el.offsetWidth, H = this.el.offsetHeight, k = Math.min(1, (sc.W - 16) / W);
    this.k = k; this.rise = place === 'center';
    const x = place === 'center' ? (sc.W - W * k) / 2 : Math.max(8, sc.W - W * k - 14), y = place === 'center' ? (sc.H - H * k) / 2 : BAR + 8;
    Object.assign(this.el.style, {left: x + 'px', top: y + 'px', transformOrigin: '0 0', width: W + 1 + 'px'});
  }
  draw(t, a, b = 1e9) {
    const m = this.rise ? MOTION.pressureIn : MOTION.cardIn, i = at(t, a, a + m.ms), o = at(t, b, b + MOTION.cardOut.ms, 'inq');
    show(this.el, t < a ? 0 : i * (1 - o), `translateY(${m.fromY * (1 - i) + MOTION.cardOut.toY * o}px) scale(${this.k})`);
  }
}
// a fixed-size picture that fills the scene
export function fill(sc, html, w, hh, z = 45) {
  const k = Math.max(sc.W / w, sc.H / hh), e = h(`<div style="position:absolute;left:0;top:0;z-index:${z};width:${w}px;height:${hh}px;transform-origin:0 0;opacity:0"><div style="position:absolute;inset:0;transform:scale(1)">${html}</div></div>`);
  sc.el.append(e); return {el: e, draw: o => { show(e, clamp(o), `scale(${k})`); }};
}
