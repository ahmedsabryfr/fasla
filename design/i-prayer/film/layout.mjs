/* The timing rules shared by the player (film.js) and the voice maker (make-voice.mjs). Seconds everywhere.
   place() decides where each narration segment starts. With a real voice the same places are baked into voice.mp3
   (as silence between segments) and written to voice.json, so the audio's own time is the film's time. */
export const WPM = 155;
export const LEAD = 0.7, TAIL = 3, GAP = 0.3, SCENE_GAP = 0.6, CHAPTER_GAP = 1.0;

export const wordsOf = text => text.trim().split(/\s+/);
export const estimate = text => wordsOf(text).length / WPM * 60;

// durations: {segment id: seconds} -> {at: {id: start}, total}. A segment's `min` keeps its picture up long enough.
export function place(segments, durations) {
  const at = {};
  let t = LEAD;
  segments.forEach((s, i) => {
    at[s.id] = t;
    const n = segments[i + 1];
    t += Math.max(durations[s.id], s.min || 0) + (!n ? TAIL : n.chapter !== s.chapter ? CHAPTER_GAP : n.scene !== s.scene ? SCENE_GAP : GAP);
  });
  return {at, total: t};
}

// word timings when there is no alignment: each word gets time by its length, with a breath after punctuation
export function guessWords(text, duration) {
  const W = wordsOf(text), cost = W.map(w => w.length + 2 + (/[.?]$/.test(w) ? 5 : /[,:]$/.test(w) ? 2.5 : 0));
  const sum = cost.reduce((a, b) => a + b, 0);
  let c = 0;
  return W.map((w, i) => { const s = c / sum * duration; c += cost[i]; return {w, s: +s.toFixed(3), e: +(c / sum * duration).toFixed(3)}; });
}

// ElevenLabs gives a start and an end per character; a word runs from its first character to its last
export function wordsFromAlignment(text, al) {
  const ch = al && al.characters;
  if (!ch || !ch.length || ch.join('') !== text) return null;      // characters must be the text itself
  const S = al.character_start_times_seconds, E = al.character_end_times_seconds, out = [];
  let from = -1, w = '', pos = 0;
  const flush = to => { if (w) out.push({w, s: +S[from].toFixed(3), e: +E[to].toFixed(3)}); w = ''; from = -1; };
  for (; pos < ch.length; pos++) {
    if (/^\s+$/.test(ch[pos])) { flush(pos - 1); continue; }
    if (from < 0) from = pos;
    w += ch[pos];
  }
  flush(ch.length - 1);
  return out;
}
