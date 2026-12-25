/* The film's player. The picture is render(t): scenes are built once, then every frame is set from the film time alone,
   so any moment can be shown at once, in any order. One clock (now()) drives picture, captions and transcript: the
   audio's own time when there is a voice, else a running count.

   Data: film/script.json (narration), film/voice.json (made by film/make-voice.mjs; a placeholder means "no voice yet").
   Address: #t=95 opens at that second. ?fakevoice=1 plays made-up segment lengths over a silent sound file, to test the
   voice path without a voice. */
import {place, estimate, guessWords} from './film/layout.mjs';
import {EASE, clamp, adoptFigures, noodle} from './film/kit.js';
import {SCENES} from './film/scenes.js';

const $ = id => document.getElementById(id);
const mmss = t => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
const script = await (await fetch('film/script.json', {cache: 'no-cache'})).json();
const fake = new URLSearchParams(location.search).get('fakevoice') === '1';

// ---------------------------------------------------------------- the voice, if there is one
async function loadVoice() {
  if (fake) {                       // lengths from 0.75 to 1.35 of the estimate, always the same ones
    const dur = Object.fromEntries(script.segments.map((s, i) => [s.id, estimate(s.text) * (.75 + .6 * ((i * 7919 % 101) / 100))]));
    const p = place(script.segments, dur);
    return {duration: p.total, fake: true, segments: script.segments.map(s => ({id: s.id, text: s.text, offset: p.at[s.id], duration: dur[s.id], words: guessWords(s.text, dur[s.id])}))};
  }
  try {
    const r = await fetch('film/voice.json', {cache: 'no-cache'});
    const v = r.ok ? await r.json() : null;
    if (!v || !v.ready) return null;
    if (script.segments.some(s => !v.segments.some(x => x.id === s.id))) { $('note').textContent = 'The voice is older than the script. Playing without it.'; return null; }
    return v;
  } catch (e) { return null; }
}
const voice = await loadVoice();

// ---------------------------------------------------------------- the timeline
const byId = {};
let total;
{
  const dur = Object.fromEntries(script.segments.map(s => [s.id, estimate(s.text)])), p = place(script.segments, dur);
  total = voice ? voice.duration : p.total;
  for (const s of script.segments) {
    const v = voice && voice.segments.find(x => x.id === s.id);
    // the words as spoken: if the text was edited after the voice was made, the voice's own words are shown
    byId[s.id] = {...s, start: v ? v.offset : p.at[s.id], dur: v ? v.duration : dur[s.id], words: v ? v.words : guessWords(s.text, dur[s.id])};
  }
}
const SEG = script.segments.map(s => byId[s.id]);
const norm = w => w.toLowerCase().replace(/[^a-z0-9-]/g, '');
const cues = new Map();
function at(cue) {
  let v = cues.get(cue);
  if (v !== undefined) return v;
  const [id, word] = cue.split(':'), s = byId[id];
  if (!s) throw new Error('no segment ' + cue);
  if (!word) v = s.start;
  else if (word === 'end') v = s.start + s.dur;
  else {
    const [want, nth = 1] = word.split('#'), w = s.words.filter(x => norm(x.w) === want)[nth - 1];
    if (w) v = s.start + w.s;
    else {                          // the voice is older than this line: the word's place in the new text, over the spoken length
      const g = guessWords(s.text, s.dur).filter(x => norm(x.w) === want)[nth - 1];
      if (!g) console.warn('no word for cue ' + cue);
      v = s.start + (g ? g.s : 0);
    }
  }
  cues.set(cue, v);
  return v;
}
const scenes = SCENES.map((s, i) => {
  const mine = SEG.filter(x => x.scene === s.id);
  if (!mine.length) throw new Error('no narration for scene ' + s.id);
  return {...s, i, start: i ? mine[0].start - .4 : 0};
});
scenes.forEach((s, i) => { s.end = scenes[i + 1] ? scenes[i + 1].start : total; });
const chapters = script.chapters.map(c => ({...c, start: scenes.find(s => s.id === SEG.find(x => x.chapter === c.id).scene).start}));
chapters.forEach((c, i) => { c.end = chapters[i + 1] ? chapters[i + 1].start : total; });
const lastAt = (list, t) => { let i = 0; while (i + 1 < list.length && list[i + 1].start <= t + 1e-6) i++; return i; };

// ---------------------------------------------------------------- the stage: build once
for (const s of scenes) {
  s.el = document.createElement('div');
  s.el.className = 'f-scene'; s.el.dataset.scene = s.id; s.el.innerHTML = s.html;
  $('scenes').append(s.el);
}
await import('./prayer.js');                      // fills every data-mock with the proposal's real mock
for (const s of scenes) {
  s.figs = adoptFigures(s.el);
  s.refs = {};
  for (const e of s.el.querySelectorAll('[data-k]')) s.refs[e.dataset.k] = e;
  s.el.style.display = 'none';
  s.c = {start: s.start, end: s.end, at,
    on(cue, dur = .5, delay = 0, ease = 'out') { return EASE[ease](clamp((this.t - at(cue) - delay) / dur)); },
    in(a, b, dur = .5, da = 0, db = 0) { return this.on(a, dur, da) * (1 - this.on(b, dur, db)); }};
}
const still = new Map(scenes.map(s => [s, s.figs.filter(f => f.dataset.kind !== 'tray')]));
const FADE = .35;
let shown = null;
/* render(t): the whole picture at t. Depends on nothing else. */
export function render(t) {
  const s = scenes[lastAt(scenes, t)];
  if (shown !== s) { if (shown) shown.el.style.display = 'none'; s.el.style.display = ''; shown = s; }
  const a = s.i ? clamp((t - s.start) / FADE) : 1, z = s.i < scenes.length - 1 ? clamp((s.end - t) / .2) : 1;
  s.el.style.opacity = Math.min(a, z).toFixed(3);
  s.c.t = t;
  for (const f of still.get(s)) if (!f.dataset.k) noodle(f, t);
  s.draw(s.c, s.refs);
}
const fit = () => { $('stage').style.transform = `scale(${$('box').clientWidth / 640})`; };
new ResizeObserver(fit).observe($('box')); fit();

// ---------------------------------------------------------------- captions
let capMax = 0, chunks = [], capKey = '', capOn = true;
function buildChunks() {
  const max = $('cap').clientWidth < 560 ? 36 : 74;
  if (max === capMax) return;
  capMax = max; chunks = []; capKey = '';
  for (const s of SEG) {
    // one sentence at a time, cut into lines of about the same length, at a comma where there is one
    let cur = [], n = 0, line = max;
    const flush = () => { if (cur.length) chunks.push({start: s.start + cur[0].s, end: s.start + cur[cur.length - 1].e, words: cur.map(w => ({w: w.w, s: s.start + w.s, e: s.start + w.e}))}); cur = []; n = 0; };
    s.words.forEach((w, i) => {
      if (!i || /[.?]$/.test(s.words[i - 1].w)) {
        flush();
        let len = 0; for (let j = i; j < s.words.length; j++) { len += s.words[j].w.length + 1; if (/[.?]$/.test(s.words[j].w)) break; }
        line = len / Math.ceil(len / max);
      }
      if (n && (n + w.w.length > max || (n + w.w.length / 2 > line))) flush();
      cur.push(w); n += w.w.length + 1;
      if (/,$/.test(w.w) && n > line * .6 && line < max * .98 && n > 12) flush();
    });
    flush();
  }
  chunks.forEach((c, i) => { const nx = chunks[i + 1]; c.until = nx ? Math.min(nx.start, c.end + 1.2) : c.end + 1.6; });
}
new ResizeObserver(() => { buildChunks(); caption(T); }).observe($('cap'));
function caption(t) {
  const c = chunks[lastAt(chunks, t)], live = c && t >= c.start - .05 && t < c.until ? c : null;
  let now = -1; if (live) live.words.forEach((w, i) => { if (t >= w.s) now = i; });
  const over = live && t > live.end + .15, key = live ? `${live.start}|${now}|${over}` : '';
  if (key === capKey) return;
  capKey = key;
  $('cap').replaceChildren(...(live ? [document.createElement('div')] : []));
  if (live) live.words.forEach((w, i) => { const e = document.createElement('span'); e.textContent = w.w; e.className = i === now && !over ? 'now' : i <= now ? 'said' : ''; $('cap').firstChild.append(e, ' '); });
}

// ---------------------------------------------------------------- transcript
const sentences = [];
{
  const tr = $('tr');
  tr.innerHTML = `<h1>Prayer times in Fasla</h1><p>Tap a line to go there. The full detail is in <a href="how-it-works.html">how it works</a>.</p>`;
  for (const c of chapters) {
    const h = document.createElement('h2'), b = document.createElement('button');
    b.type = 'button'; b.innerHTML = `<span>${mmss(c.start)}</span>`; b.append(c.title); b.onclick = () => seek(c.start + .01); h.append(b); tr.append(h);
    for (const s of SEG.filter(x => x.chapter === c.id)) {
      let cur = [];
      s.words.forEach((w, i) => {
        cur.push(w);
        const last = i === s.words.length - 1;
        if (!last && !(/[.?]$/.test(w.w) && cur.length > 2)) return;
        const e = document.createElement('button'), x = {start: s.start + cur[0].s, el: e};
        e.type = 'button'; e.className = 's'; e.innerHTML = `<span>${mmss(x.start)}</span>`; e.append(Object.assign(document.createElement('div'), {textContent: cur.map(y => y.w).join(' ')}));
        e.onclick = () => seek(x.start + .01);
        sentences.push(x); tr.append(e); cur = [];
      });
    }
  }
}
let curS = -1, userScroll = 0;
for (const ev of ['wheel', 'touchmove']) $('tr').addEventListener(ev, () => { userScroll = performance.now(); }, {passive: true});
function transcript(t, force) {
  const i = lastAt(sentences, t);
  if (i === curS) return;
  if (sentences[curS]) { sentences[curS].el.classList.remove('on'); sentences[curS].el.removeAttribute('aria-current'); }
  curS = i;
  const e = sentences[i].el, box = $('tr');
  e.classList.add('on'); e.setAttribute('aria-current', 'true');
  // follow along, unless the reader has just scrolled the panel themselves
  if (box.scrollHeight > box.clientHeight + 4 && (force || performance.now() - userScroll > 4000)) box.scrollTop = e.offsetTop - box.clientHeight * .38;
}

// ---------------------------------------------------------------- clock and sound
let T = 0, playing = false, rate = 1, last = 0, dragging = false, audio = null, aT = -1, aAt = 0;
function silentWav(sec) {
  const n = Math.ceil(sec * 8000), b = new Uint8Array(44 + n).fill(128), d = new DataView(b.buffer), w = (o, s) => [...s].forEach((c, i) => { b[o + i] = c.charCodeAt(0); });
  w(0, 'RIFF'); d.setUint32(4, 36 + n, true); w(8, 'WAVEfmt '); d.setUint32(16, 16, true); d.setUint16(20, 1, true); d.setUint16(22, 1, true);
  d.setUint32(24, 8000, true); d.setUint32(28, 8000, true); d.setUint16(32, 1, true); d.setUint16(34, 8, true); w(36, 'data'); d.setUint32(40, n, true);
  return new Blob([b], {type: 'audio/wav'});
}
let loadingVoice = null;
if (voice) {
  // The whole file is fetched first: a simple file server cannot send parts of a file, and without that phones cannot seek.
  $('note').textContent = 'Loading the voice…';
  loadingVoice = (async () => {
    const blob = voice.fake ? silentWav(total) : await fetch(`film/${voice.file}?v=${encodeURIComponent(voice.made || '')}`).then(r => { if (!r.ok) throw new Error(r.status); return r.blob(); });
    const a = new Audio(); a.preload = 'auto'; a.src = URL.createObjectURL(blob);
    await new Promise((ok, no) => { a.onloadedmetadata = ok; a.onerror = () => no(new Error('cannot play')); a.load(); });
    a.currentTime = T; a.playbackRate = rate; a.onended = () => { T = total; pause(); };
    a.addEventListener('pause', () => { if (playing && audio === a && !a.ended && !dragging) pause(); });   // a phone call, headphones out
    audio = a; aT = -1; $('note').textContent = voice.fake ? 'Test mode: made-up timings, silent sound file' : '';
    if (playing) a.play().catch(pause);
  })().catch(() => { $('note').textContent = 'The voice did not load. Playing with captions.'; }).finally(() => { loadingVoice = null; last = 0; });
} else if (!$('note').textContent) $('note').textContent = 'No voice yet. Playing with captions.';

function now(ts) {
  if (audio) {
    // some phones report the audio time in steps: fill in between them, never by more than a quarter second
    const x = audio.currentTime;
    if (x !== aT) { aT = x; aAt = ts; }
    const y = x + Math.min(.25, (ts - aAt) / 1000 * rate);
    return y < T && T - y < .3 ? T : y;
  }
  if (loadingVoice) return T;
  return T + (last ? Math.min(.25, (ts - last) / 1000) : 0) * rate;
}
function frame(ts) {
  if (!playing) return;
  if (!dragging) { T = Math.min(total, now(ts)); last = ts; show(); if (T >= total) return pause(); }
  requestAnimationFrame(frame);
}
function show(force) {
  render(T); caption(T); transcript(T, force);
  const p = T / total * 100;
  $('knob').style.left = p + '%'; $('now').textContent = mmss(T);
  chapters.forEach(c => { c.fill.style.transform = `scaleX(${clamp((T - c.start) / (c.end - c.start))})`; });
  const L = $('line'), c = chapters[lastAt(chapters, T)];
  L.setAttribute('aria-valuenow', T.toFixed(0)); L.setAttribute('aria-valuetext', `${mmss(T)}, ${c.title}`);
}
const PLAY = '<svg viewBox="0 0 24 24"><path d="M7 4.5v15l12.5-7.5z"/></svg>', PAUSE = '<svg viewBox="0 0 24 24"><path d="M6 4.5h4.300v15H6zM13.700 4.5H18v15h-4.300z"/></svg>';
function button() { $('play').innerHTML = playing ? PAUSE : PLAY; $('play').setAttribute('aria-label', playing ? 'Pause' : 'Play'); }
function play() {
  if (playing) return;
  if (T >= total - .05) seek(0);
  playing = true; last = 0; aT = -1; $('player').classList.add('started'); button();
  if (audio) { audio.currentTime = T; audio.playbackRate = rate; audio.play().catch(() => pause()); }
  requestAnimationFrame(frame);
}
function pause() { if (!playing) return; playing = false; if (audio) audio.pause(); button(); keepHash(); show(); }
const toggle = () => playing ? pause() : play();
function seek(t, quiet) {
  T = clamp(t, 0, total); last = 0; aT = -1;
  if (audio && !quiet) audio.currentTime = T;
  if (T > 0) $('player').classList.add('started');
  if (!quiet) userScroll = 0;
  show(true); if (!playing && !quiet) keepHash();
}
let mine = '';
function keepHash() { mine = `#t=${Math.round(T)}`; if (T > .5 || location.hash) history.replaceState(null, '', mine); }
const fromHash = () => { const m = /[#&]t=(\d+(?:\.\d+)?)/.exec(location.hash); return m ? +m[1] : null; };
addEventListener('hashchange', () => { const t = fromHash(); if (t !== null) seek(t); });
document.addEventListener('visibilitychange', () => { last = 0; });

// ---------------------------------------------------------------- the time line
for (const c of chapters) {
  const e = document.createElement('div'); e.className = 'ch'; e.style.flex = `${c.end - c.start} 1 0`; e.innerHTML = '<i></i>';
  $('trk').append(e); c.bar = e; c.fill = e.firstChild;
}
const L = $('line'); L.setAttribute('aria-valuemax', total.toFixed(0)); $('total').textContent = mmss(total);
const xToT = x => { const r = L.getBoundingClientRect(); return clamp((x - r.left) / r.width) * total; };
function tip(t) {
  const i = lastAt(chapters, t), e = $('tip'), w = L.clientWidth;
  e.innerHTML = `<b>${mmss(t)}</b> ${i + 1}. `; e.append(chapters[i].title); e.classList.add('on');
  const half = e.offsetWidth / 2; e.style.left = clamp(t / total * w, half - 4, w - half + 4) + 'px';
  chapters.forEach((c, j) => c.bar.classList.toggle('hot', i === j));
}
const untip = () => { $('tip').classList.remove('on'); chapters.forEach(c => c.bar.classList.remove('hot')); };
let downX = 0, moved = false, tipTimer = 0;
L.addEventListener('pointerdown', e => {
  if (e.button) return;
  e.preventDefault(); L.focus({preventScroll: true}); L.setPointerCapture(e.pointerId); clearTimeout(tipTimer);
  dragging = true; moved = false; downX = e.clientX; if (audio && playing) audio.pause();
  const t = xToT(e.clientX); seek(t, true); tip(t);
});
L.addEventListener('pointermove', e => {
  const t = xToT(e.clientX);
  if (dragging) { if (Math.abs(e.clientX - downX) > 3) moved = true; if (moved) seek(t, true); tip(t); } else if (e.pointerType === 'mouse') tip(t);
});
function drop(e) {
  if (!dragging) return;
  dragging = false;
  let t = T;
  if (!moved && e.type === 'pointerup') {                    // a tap right on a chapter mark goes to the chapter's start
    const px = total / L.clientWidth, c = chapters.find(x => Math.abs(x.start - t) < 9 * px); if (c) t = c.start + (c.start ? .01 : 0);
  }
  seek(t); if (audio && playing) audio.play().catch(() => pause());
  tipTimer = setTimeout(untip, e.pointerType === 'mouse' ? 0 : 1200);
}
L.addEventListener('pointerup', drop); L.addEventListener('pointercancel', drop);
L.addEventListener('pointerleave', () => { if (!dragging) untip(); });

// ---------------------------------------------------------------- buttons and keys
function chapter(d) {
  let i = lastAt(chapters, T);
  if (d < 0 && T - chapters[i].start > 3) d = 0;             // first back to the start of this chapter
  i = clamp(i + d, 0, chapters.length - 1); seek(chapters[i].start + (i ? .01 : 0));
}
const RATES = [.75, 1, 1.25, 1.5, 2];
function speed() { rate = RATES[(RATES.indexOf(rate) + 1) % RATES.length]; if (audio) audio.playbackRate = rate; aT = -1; $('speed').textContent = rate + 'x'; $('speed').setAttribute('aria-label', `Speed ${rate}`); }
function cc() { capOn = !capOn; $('cap').classList.toggle('off', !capOn); $('cc').setAttribute('aria-pressed', String(capOn)); }
async function fs() {
  const p = $('player');
  if (document.fullscreenElement) return document.exitFullscreen();
  if (p.classList.contains('fake')) return p.classList.remove('fake');
  if (p.requestFullscreen) { try { return await p.requestFullscreen(); } catch (e) { /* fall through */ } }
  p.classList.add('fake');
}
$('big').onclick = e => { e.stopPropagation(); play(); };
$('box').onclick = () => toggle();
$('play').onclick = toggle; $('prev').onclick = () => chapter(-1); $('next').onclick = () => chapter(1);
$('speed').onclick = speed; $('cc').onclick = cc; $('fs').onclick = fs;
// a button that was clicked (not reached by keyboard) gives the focus back, so the space bar means play
document.addEventListener('click', e => { const b = e.target.closest('button'); if (b && e.detail) b.blur(); });
document.addEventListener('keydown', e => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const onButton = e.target.closest?.('button, a');
  const act = {' ': onButton ? null : toggle, ArrowLeft: () => seek(T - 5), ArrowRight: () => seek(T + 5), ArrowUp: () => chapter(1), ArrowDown: () => chapter(-1), c: cc, f: fs,
    Home: e.target === L ? () => seek(0) : null, End: e.target === L ? () => seek(total) : null, Escape: () => $('player').classList.remove('fake')}[e.key.length === 1 ? e.key.toLowerCase() : e.key];
  if (!act) return;
  if (e.key !== 'Escape') e.preventDefault();
  act();
});

button(); buildChunks();
await document.fonts?.ready;
const t0 = fromHash(); if (t0 !== null) seek(t0); else show(true);
window.film = {render, seek, play, pause, chapters, scenes, sentences, get t() { return T; }, get playing() { return playing; }, get total() { return total; }, get audio() { return audio; }, warm: () => scenes.forEach(s => render(s.start))};
document.documentElement.dataset.film = 'ready';
