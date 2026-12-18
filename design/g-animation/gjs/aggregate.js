// Folds the repeated headless-shell runs (../results/shell-headless-run*.json) into one summary with the median of
// each number: ../results/shell-summary.json.   gjs -m aggregate.js
import GLib from 'gi://GLib';
import Gio from 'gi://Gio';
import {RESULTS, writeJSON} from './common.js';

const runs = [];
const en = Gio.File.new_for_path(RESULTS).enumerate_children('standard::name', 0, null);
for (let i; (i = en.next_file(null));) {
    if (/^shell-headless-run\d+\.json$/.test(i.get_name()))
        runs.push(JSON.parse(new TextDecoder().decode(GLib.file_get_contents(`${RESULTS}/${i.get_name()}`)[1])));
}
if (!runs.length) throw new Error('no runs');
const med = xs => { const s = xs.filter(x => typeof x === 'number').sort((a, b) => a - b); return s.length ? s[Math.floor((s.length - 1) / 2)] : null; };
const pick = (r, path) => path.reduce((o, k) => (o == null ? o : o[k]), r);
const out = {runs: runs.length, shell: runs[0].shell, available: runs[0].available, tests: {}};
const tests = runs[0].tests;
for (const [k, v] of Object.entries(tests)) {
    if ('fps' in v) {
        out.tests[k] = {fps: med(runs.map(r => pick(r, ['tests', k, 'fps']))),
            cpu_pct_one_core: med(runs.map(r => pick(r, ['tests', k, 'cpu_pct_one_core']))),
            slow_frames: med(runs.map(r => pick(r, ['tests', k, 'slow_frames']))),
            draw_ms_avg: med(runs.map(r => pick(r, ['tests', k, 'draw_ms', 'avg'])))};
        continue;
    }
    const T = {w: v.w, h: v.h, frames: v.frames};
    for (const [x, y] of Object.entries(v)) {
        if (typeof y === 'number' && !['w', 'h', 'frames'].includes(x)) T[x] = med(runs.map(r => pick(r, ['tests', k, x])));
        else if (y && typeof y === 'object' && 'avg' in y && !('fps' in y)) T[`${x}_avg`] = med(runs.map(r => pick(r, ['tests', k, x, 'avg'])));
        else if (y && typeof y === 'object' && 'fps' in y) {
            T[x] = {fps: med(runs.map(r => pick(r, ['tests', k, x, 'fps']))),
                cpu_pct_one_core: med(runs.map(r => pick(r, ['tests', k, x, 'cpu_pct_one_core']))),
                slow_frames: med(runs.map(r => pick(r, ['tests', k, x, 'slow_frames']))),
                interval_p95_ms: med(runs.map(r => pick(r, ['tests', k, x, 'interval_ms', 'p95'])))};
            for (const extra of ['work_ms', 'main_thread_ms'])
                if (y[extra]) T[x][`${extra}_avg`] = med(runs.map(r => pick(r, ['tests', k, x, extra, 'avg'])));
            if ('frames_not_ready' in y) T[x].frames_not_ready = med(runs.map(r => pick(r, ['tests', k, x, 'frames_not_ready'])));
        }
    }
    out.tests[k] = T;
}
writeJSON(`${RESULTS}/shell-summary.json`, out);
print(JSON.stringify(out, null, 1));
