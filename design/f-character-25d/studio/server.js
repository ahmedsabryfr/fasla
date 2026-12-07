#!/usr/bin/env node
/* Noodle Studio's tiny server. No dependencies.

     node studio/server.js [host] [port]          (or --host 0.0.0.0 --port 38600)

   Serves the f-character-25d/ folder read-only (GET / HEAD) and offers save / load endpoints that write ONLY inside
   noodle/user/:
     GET  studio/api/ping                          -> {ok, folder}
     GET  studio/api/load?file=poses.json          -> the file's JSON ({} when it does not exist yet)
     PUT  studio/api/save?file=poses.json          body: a JSON object -> written (poses.json | animations.json only)
     PUT  studio/api/export                        body: {dir, files: {name: text}, replace} -> noodle/user/exports/<dir>/,
                                                   replacing the .svg / .json files already in that folder (unless
                                                   replace is false: then files are only added / overwritten)
   Every write path is checked twice: the names must match a strict pattern, and the resolved real path must sit inside
   noodle/user/. SVGs are refused unless they are static (no script, style, filters, animation, external references). */
import http from 'http';
import fs from 'fs';
import path from 'path';
import {fileURLToPath} from 'url';

const here = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(here, '..');                         // f-character-25d/
const USER = path.join(ROOT, 'noodle', 'user');                // the only place anything is written

// ---------------------------------------------------------------- arguments
const args = process.argv.slice(2), pos = [];
let host = '127.0.0.1', port = 38600;
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--host') host = args[++i];
  else if (args[i] === '--port') port = +args[++i];
  else if (args[i] === '-h' || args[i] === '--help') { console.log('usage: node studio/server.js [host] [port]'); process.exit(0); }
  else pos.push(args[i]);
}
if (pos[0]) host = pos[0];
if (pos[1]) port = +pos[1];
if (!Number.isInteger(port) || port < 1 || port > 65535) { console.error('bad port'); process.exit(2); }

// ---------------------------------------------------------------- write safety
const DATA_FILES = new Set(['poses.json', 'animations.json']);
const DIR_RE = /^[A-Za-z0-9][A-Za-z0-9 _-]{0,63}$/;
const FILE_RE = /^[A-Za-z0-9][A-Za-z0-9_.-]{0,79}\.(svg|json)$/;
const MAX_BODY = 48 * 1024 * 1024;
const BAD_SVG = [/<script/i, /filter/i, /style=/i, /<style/i, /@keyframes/i, /<animate/i, /<set\b/i, /mix-blend/i, /<image/i, /href="(?!#)/i, /url\((?!#)/i, /<foreignObject/i, /\bon[a-z]+\s*=/i];

class Refused extends Error { constructor(msg, code = 403) { super(msg); this.code = code; } }
// the real path of a target inside noodle/user/, or a refusal. Creates the parent folders (inside USER only).
function inUser(...parts) {
  for (const p of parts) if (typeof p !== 'string' || !p || p.includes('\0') || p.includes('/') || p.includes('\\') || p === '.' || p === '..') throw new Refused('bad name');
  const target = path.resolve(USER, ...parts);
  if (!target.startsWith(USER + path.sep)) throw new Refused('outside noodle/user');
  fs.mkdirSync(path.dirname(target), {recursive: true});
  const realUser = fs.realpathSync(USER), realParent = fs.realpathSync(path.dirname(target));
  if (realParent !== realUser && !realParent.startsWith(realUser + path.sep)) throw new Refused('outside noodle/user');
  if (fs.existsSync(target) && fs.lstatSync(target).isSymbolicLink()) throw new Refused('will not write through a link');
  return target;
}
function writeAtomic(file, text) {
  const tmp = file + '.tmp-' + process.pid;
  fs.writeFileSync(tmp, text);
  fs.renameSync(tmp, file);
}

// ---------------------------------------------------------------- helpers
const TYPES = {'.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.json': 'application/json; charset=utf-8', '.png': 'image/png',
  '.md': 'text/plain; charset=utf-8', '.txt': 'text/plain; charset=utf-8', '.ico': 'image/x-icon', '.woff2': 'font/woff2'};
const send = (res, code, body, type = 'application/json; charset=utf-8') => {
  res.writeHead(code, {'Content-Type': type, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff'});
  res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body));
};
function readBody(req) {
  return new Promise((ok, no) => {
    let n = 0; const chunks = [];
    req.on('data', c => { n += c.length; if (n > MAX_BODY) { no(new Refused('too large', 413)); req.destroy(); } else chunks.push(c); });
    req.on('end', () => ok(Buffer.concat(chunks).toString('utf8')));
    req.on('error', no);
  });
}
const parseJson = s => { try { return JSON.parse(s); } catch { throw new Refused('not JSON', 400); } };

// ---------------------------------------------------------------- the API
async function api(req, res, url) {
  const route = url.pathname.replace(/^\/studio\/api\//, '');
  if (route === 'ping' && req.method === 'GET') return send(res, 200, {ok: true, folder: 'noodle/user'});
  if (route === 'load' && req.method === 'GET') {
    const f = url.searchParams.get('file');
    if (!DATA_FILES.has(f)) throw new Refused('unknown file', 404);
    const p = path.join(USER, f);
    return send(res, 200, fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : '{}');
  }
  if (route === 'save' && (req.method === 'PUT' || req.method === 'POST')) {
    const f = url.searchParams.get('file');
    if (!DATA_FILES.has(f)) throw new Refused('can only save poses.json or animations.json');
    const data = parseJson(await readBody(req));
    if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Refused('expected an object', 400);
    writeAtomic(inUser(f), JSON.stringify(data, null, 1) + '\n');
    return send(res, 200, {ok: true, file: 'noodle/user/' + f});
  }
  if (route === 'export' && (req.method === 'PUT' || req.method === 'POST')) {
    const body = parseJson(await readBody(req));
    const dir = body && body.dir, files = body && body.files;
    if (typeof dir !== 'string' || !DIR_RE.test(dir)) throw new Refused('bad folder name');
    if (!files || typeof files !== 'object' || Array.isArray(files) || !Object.keys(files).length) throw new Refused('no files', 400);
    for (const [name, text] of Object.entries(files)) {
      if (!FILE_RE.test(name)) throw new Refused('bad file name: ' + name);
      if (typeof text !== 'string') throw new Refused('bad file: ' + name, 400);
      if (name.endsWith('.svg')) {
        if (!/^<svg[\s>]/.test(text)) throw new Refused('not an SVG: ' + name, 400);
        const hit = BAD_SVG.find(re => re.test(text));
        if (hit) throw new Refused(`${name} is not a static SVG (${hit})`, 400);
      } else parseJson(text);
    }
    const folder = path.dirname(inUser('exports', dir, 'x.svg'));
    if (body.replace !== false) for (const n of fs.readdirSync(folder)) if (/\.(svg|json)$/.test(n)) fs.unlinkSync(inUser('exports', dir, n));
    for (const [name, text] of Object.entries(files)) writeAtomic(inUser('exports', dir, name), text);
    return send(res, 200, {ok: true, folder: `noodle/user/exports/${dir}/`, count: Object.keys(files).length});
  }
  throw new Refused('not allowed', req.method === 'GET' ? 404 : 403);
}

// ---------------------------------------------------------------- static files (read only)
function serveStatic(req, res, url) {
  if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, {error: 'read only'});
  let rel;
  try { rel = decodeURIComponent(url.pathname); } catch { return send(res, 400, {error: 'bad path'}); }
  if (rel.includes('\0')) return send(res, 400, {error: 'bad path'});
  if (rel === '/') { res.writeHead(302, {Location: '/studio.html'}); return res.end(); }
  const file = path.resolve(ROOT, '.' + rel);
  if (file !== ROOT && !file.startsWith(ROOT + path.sep)) return send(res, 403, {error: 'outside'});
  let real;
  try { real = fs.realpathSync(file); } catch { return send(res, 404, {error: 'not found'}); }
  if (!real.startsWith(fs.realpathSync(ROOT) + path.sep)) return send(res, 403, {error: 'outside'});
  const st = fs.statSync(real);
  if (!st.isFile()) return send(res, 404, {error: 'not found'});
  res.writeHead(200, {'Content-Type': TYPES[path.extname(real).toLowerCase()] || 'application/octet-stream', 'Content-Length': st.size, 'Cache-Control': 'no-store'});
  if (req.method === 'HEAD') return res.end();
  fs.createReadStream(real).pipe(res);
}

const server = http.createServer(async (req, res) => {
  let url;
  try { url = new URL(req.url, 'http://x'); } catch { return send(res, 400, {error: 'bad url'}); }
  try {
    if (url.pathname.startsWith('/studio/api/')) await api(req, res, url);
    else serveStatic(req, res, url);
  } catch (e) {
    const code = e instanceof Refused ? e.code : 500;
    if (code === 500) console.error(e);
    if (!res.headersSent) send(res, code, {error: e.message});
    else res.end();
  }
});
server.listen(port, host, () => {
  fs.mkdirSync(USER, {recursive: true});
  console.log(`Noodle Studio: http://${host.includes(':') ? `[${host}]` : host}:${port}/studio.html`);
  console.log(`saving into ${USER}`);
});
