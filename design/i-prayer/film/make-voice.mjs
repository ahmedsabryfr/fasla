#!/usr/bin/env node
/* Makes the film's narration with ElevenLabs. Node 24, no dependencies; ffmpeg must be installed.
     ELEVENLABS_API_KEY=... node design/i-prayer/film/make-voice.mjs
   Reads script.json. Writes audio/<id>.mp3 and audio/index.json (what was made, so a second run costs nothing),
   then voice.mp3 (all segments joined) and voice.json (what the player reads). The key is only ever sent to
   api.elevenlabs.io in a header; it is never printed or written.

   Docs read on 23 December 2026:
     https://elevenlabs.io/docs/api-reference/text-to-speech/convert-with-timestamps   endpoint, body, alignment
     https://elevenlabs.io/docs/api-reference/voices/search                            GET /v2/voices, paging
     https://elevenlabs.io/docs/overview/models                                        models and limits
     https://elevenlabs.io/docs/overview/capabilities/text-to-speech/eleven-v4         v4 has no style or speed
     https://elevenlabs.io/docs/eleven-api/guides/how-to/text-to-speech/request-stitching   not for eleven_v3
     https://elevenlabs.io/docs/help-center/product/voices/my-voices/what-are-default-voices   voices that stay
     https://elevenlabs.io/docs/eleven-api/resources/errors                            error shape and codes */
import {readFile, writeFile, mkdir, rename} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {spawn} from 'node:child_process';
import {parseArgs} from 'node:util';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {place, guessWords, wordsFromAlignment} from './layout.mjs';

// Talia, "Warm Soft Guide": the named replacement for Sarah. The old default voices stop on 31 December 2026; this one
// is an "Infinity" voice, which ElevenLabs says stays. A calm guide is what this film needs.
const DEFAULT_VOICE = {id: 'OZ0L6eISlOejga3XjDFt', name: 'Talia - Warm Soft Guide'};
// The with-timestamps endpoint's own default, and "the most stable model on long-form generations" in the model list.
const DEFAULT_MODEL = 'eleven_multilingual_v2';
const API = 'https://api.elevenlabs.io', FORMAT = 'mp3_44100_128', RATE = 44100;

const HERE = path.dirname(fileURLToPath(import.meta.url));
const at = (...p) => path.join(HERE, ...p);
const HELP = `Make the film's narration with ElevenLabs.

  ELEVENLABS_API_KEY=... node film/make-voice.mjs [options]

  --voice <id>       voice id (default: the voice of the last run, else ${DEFAULT_VOICE.name})
  --model <id>       model id (default: the model of the last run, else ${DEFAULT_MODEL}); eleven_v4 is the other one to try
  --only <segment>   make only this segment again if it changed, then join (repeat the option for more)
  --force            make segments even if nothing changed
  --list-voices      print the voices your account can use: name, id, labels
  --dry-run          show what would be made and how many characters, without a key
  --help             this text

Segments whose text, voice and model are unchanged are skipped, so running it again is free.`;

class Stop extends Error {}
const die = m => { throw new Stop(m); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const readJson = async (f, d) => existsSync(f) ? JSON.parse(await readFile(f, 'utf8')) : d;
async function writeJson(f, v) { await writeFile(f + '.tmp', JSON.stringify(v, null, 1) + '\n'); await rename(f + '.tmp', f); }

async function call(url, init = {}) {
  const key = (process.env.ELEVENLABS_API_KEY || '').trim();
  if (!key) die('No key. Set ELEVENLABS_API_KEY in the environment, for example:\n  read -rs ELEVENLABS_API_KEY && export ELEVENLABS_API_KEY\nthen run this again. Nothing was sent.');
  if (!/^[\x21-\x7e]+$/.test(key)) die('ELEVENLABS_API_KEY has characters a key cannot have. Copy it again.');
  for (let n = 1; ; n++) {
    let res, why;
    try { res = await fetch(url, {...init, headers: {'xi-api-key': key, 'content-type': 'application/json'}, signal: AbortSignal.timeout(120000)}); }
    catch (e) { why = `no answer from ElevenLabs (${e.cause?.code || e.name})`; }
    if (res?.ok) return res.json();
    let retry = true;
    if (res) {
      let d = {};
      try { d = (await res.json()).detail || {}; } catch {}
      const code = d.code || d.status || '', msg = typeof d === 'string' ? d : Array.isArray(d) ? d.map(x => `${(x.loc || []).join('.')}: ${x.msg}`).join('; ') : d.message || res.statusText;
      why = `HTTP ${res.status}${code ? ` ${code}` : ''}: ${String(msg).replaceAll(key, '[key]')}`;
      if (res.status === 401) die(`ElevenLabs refused the request. ${why}\nCheck the key is right, that it may use Text to Speech (and read Voices for --list-voices), and that credits are left.`);
      retry = (res.status === 429 && !/quota|daily/.test(code)) || res.status >= 500;
      if (!retry) die(`ElevenLabs refused the request. ${why}${res.status === 404 ? '\nThis voice may not be on your account: try --list-voices, or add it from the Voice Library.' : ''}`);
    }
    if (n >= 6) die(`Gave up after ${n} tries. ${why}\nFinished segments are kept; run it again to continue.`);
    const wait = Math.max(+(res?.headers.get('retry-after')) || 0, 2 ** n);
    console.log(`  ${why}. Trying again in ${wait} s`);
    await sleep(wait * 1000);
  }
}

async function listVoices() {
  let token = '', n = 0;
  do {
    const r = await call(`${API}/v2/voices?page_size=100${token ? `&next_page_token=${encodeURIComponent(token)}` : ''}`);
    for (const v of r.voices) { n++; console.log(`${v.name}\n  ${v.voice_id}\n  ${Object.entries(v.labels || {}).map(([k, x]) => `${k}: ${x}`).join(', ') || 'no labels'}`); }
    token = r.has_more ? r.next_page_token : '';
  } while (token);
  console.log(`${n} voices`);
}

function ffmpeg(args, input) {
  return new Promise((ok, no) => {
    const p = spawn('ffmpeg', ['-hide_banner', '-loglevel', 'error', ...args]), out = []; let err = '';
    p.on('error', e => no(new Stop(e.code === 'ENOENT' ? 'ffmpeg is not installed.' : `ffmpeg: ${e.message}`)));
    p.stdout.on('data', d => out.push(d)); p.stderr.on('data', d => { err += d; });
    p.stdin.on('error', () => {});
    p.on('close', c => c ? no(new Stop(`ffmpeg failed: ${err.trim()}`)) : ok(Buffer.concat(out)));
    p.stdin.end(input);
  });
}
const decode = f => ffmpeg(['-i', f, '-f', 's16le', '-ac', '1', '-ar', String(RATE), 'pipe:1']);
const seconds = pcm => pcm.length / 2 / RATE;

// what each model takes (v4 has only stability and similarity; stitching is not available on v3)
const settingsFor = model => /^eleven_v[34]/.test(model) ? {stability: .5, similarity_boost: .75}
  : {stability: .55, similarity_boost: .75, style: 0, use_speaker_boost: true, speed: 1};

async function main() {
  let o;
  try {
    o = parseArgs({options: {voice: {type: 'string'}, model: {type: 'string'}, only: {type: 'string', multiple: true}, force: {type: 'boolean'},
      'list-voices': {type: 'boolean'}, 'dry-run': {type: 'boolean'}, help: {type: 'boolean', short: 'h'}}}).values;
  } catch (e) { die(`${e.message}\n\n${HELP}`); }
  if (o.help) return console.log(HELP);
  if (o['list-voices']) return listVoices();

  const {segments} = await readJson(at('script.json'));
  const index = await readJson(at('audio', 'index.json'), {segments: {}});
  const voice = o.voice || index.voice || DEFAULT_VOICE.id, model = o.model || index.model || DEFAULT_MODEL;
  for (const id of o.only || []) if (!segments.some(s => s.id === id)) die(`No segment "${id}". They are: ${segments.map(s => s.id).join(' ')}`);
  const hash = s => createHash('sha256').update(JSON.stringify([s.text, voice, model, settingsFor(model)])).digest('hex').slice(0, 16);
  const file = s => at('audio', `${s.id}.mp3`);
  const todo = segments.filter(s => (!o.only || o.only.includes(s.id)) && (o.force || index.segments[s.id]?.hash !== hash(s) || !existsSync(file(s))));
  console.log(`Voice ${voice === DEFAULT_VOICE.id ? DEFAULT_VOICE.name : voice}, model ${model}. ${todo.length} of ${segments.length} segments to make, ${todo.reduce((n, s) => n + s.text.length, 0)} characters.`);
  if (o['dry-run']) return;

  await mkdir(at('audio'), {recursive: true});
  for (const [n, s] of todo.entries()) {
    const i = segments.indexOf(s), body = {text: s.text, model_id: model, voice_settings: settingsFor(model)};
    if (model !== 'eleven_v3') {
      if (i) body.previous_text = segments[i - 1].text;
      if (segments[i + 1]) body.next_text = segments[i + 1].text;
    }
    const r = await call(`${API}/v1/text-to-speech/${encodeURIComponent(voice)}/with-timestamps?output_format=${FORMAT}`, {method: 'POST', body: JSON.stringify(body)});
    if (!r.audio_base64) die(`No audio came back for ${s.id}.`);
    await writeFile(file(s), Buffer.from(r.audio_base64, 'base64'));
    const duration = seconds(await decode(file(s)));
    const words = wordsFromAlignment(s.text, r.alignment);
    if (!words) console.log(`  ${s.id}: no usable alignment, word times are estimated`);
    index.segments[s.id] = {hash: hash(s), voice, model, duration: +duration.toFixed(3), words: words || guessWords(s.text, duration)};
    index.voice = voice; index.model = model;
    await writeJson(at('audio', 'index.json'), index);          // after each one, so an interrupted run loses nothing
    console.log(`  ${n + 1}/${todo.length} ${s.id} ${duration.toFixed(1)} s`);
  }

  const missing = segments.filter(s => !index.segments[s.id] || !existsSync(file(s)));
  if (missing.length) die(`Not joined yet: no audio for ${missing.map(s => s.id).join(' ')}. Run without --only to make them.`);
  const stale = segments.filter(s => index.segments[s.id].hash !== hash(s));
  if (stale.length) console.log(`Note: ${stale.length} segments are from an older text, voice or model: ${stale.map(s => s.id).join(' ')}`);

  // join: decode every segment, lay them on silence at the places layout.mjs gives, encode once
  const pcm = {}, dur = {};
  for (const s of segments) { pcm[s.id] = await decode(file(s)); dur[s.id] = seconds(pcm[s.id]); }
  const {at: start, total} = place(segments, dur);
  const mix = Buffer.alloc(Math.ceil(total * RATE) * 2);
  for (const s of segments) pcm[s.id].copy(mix, Math.round(start[s.id] * RATE) * 2);
  await ffmpeg(['-y', '-f', 's16le', '-ac', '1', '-ar', String(RATE), '-i', 'pipe:0', '-c:a', 'libmp3lame', '-b:a', '128k', at('voice.mp3')], mix);
  await writeJson(at('voice.json'), {ready: true, made: new Date().toISOString(), voice, model, file: 'voice.mp3', duration: +total.toFixed(3),
    segments: segments.map(s => ({id: s.id, text: s.text, file: `audio/${s.id}.mp3`, offset: +start[s.id].toFixed(3), duration: +dur[s.id].toFixed(3), words: index.segments[s.id].words}))});
  console.log(`Done: voice.mp3, ${Math.floor(total / 60)}:${String(Math.round(total % 60)).padStart(2, '0')}. Reload film.html.`);
}
main().catch(e => { console.error(e instanceof Stop ? e.message : e); process.exitCode = 1; });
