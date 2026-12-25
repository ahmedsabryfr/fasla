// The stats window, as the stats page in extension/prefs.js: today's longest sit, the tiles,
// today's timeline and the week. Reads the saved log; the running stretch comes from the brain.
import {emit, invoke, listen, now as clock} from './bridge.js';
import {fill, h, noodle} from './dom.js';
import {stats as S} from '../core/copy.js';
import {dayKey, lastDays, streak, summarize} from '../core/stats.js';
import {statsHead} from '../core/surfaces.js';
import {whoOf} from '../core/who.js';

document.title = 'Fasla · all history';
const REDRAW_MS = 5000;
const C = {pasta: '#ffc95c', mint: '#7ef0c4', tomato: '#ff6f61', amber: '#f09a3d'};
const page = h('div', {class: 'page'});
document.body.append(page);

const clockOf = ts => {
    const d = new Date(ts);
    return `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`;
};

const sitsOf = (day, open) => {
    const sits = day.events.filter(e => e.type === 'sit');
    if (open)
        sits.push({type: 'sit', start: open.start, end: open.now, open: true});
    return sits;
};

function timeline(day, open, now) {
    const sits = sitsOf(day, open);
    const times = [...sits.map(s => s.start), ...day.events.map(e => e.t).filter(Boolean)];
    const startDay = new Date(now);
    startDay.setHours(0, 0, 0, 0);
    const first = Math.max(startDay.getTime(), Math.min(...times, now - 3600000));
    const t0 = Math.floor(first / 3600000) * 3600000;
    const t1 = Math.max(now, t0 + 4 * 3600000);
    const pct = t => `${100 * (t - t0) / (t1 - t0)}%`;
    const longest = Math.max(0, ...sits.map(s => s.end - s.start));

    const box = h('div', {class: 'timeline'}, h('div', {class: 'tl-track'}));
    for (const s of sits) {
        const a = Math.max(s.start, t0);
        box.append(h('div', {class: `tl-sit ${s.end - s.start === longest ? 'longest' : ''}`, style: `left:${pct(a)};width:calc(${pct(s.end)} - ${pct(a)})`}));
    }
    for (const e of day.events) {
        if (e.type === 'eye')
            box.append(h('i', {class: 'tl-eye', style: `left:${pct(e.t)}`}));
        else if (e.type === 'move') {
            const col = e.result === 'skipped' ? C.tomato : e.snoozes > 0 ? C.amber : C.mint;
            box.append(h('i', {class: 'tl-move', title: e.result, style: `left:${pct(e.t)};background:${col}`}));
        }
    }
    for (let t = t0; t <= t1; t += 3600000)
        box.append(h('span', {class: 'tl-hour', text: `${new Date(t).getHours()}:00`, style: `left:${pct(t)}`}));
    return box;
}

function week(days) {
    const box = h('div', {class: 'week'});
    days.forEach((d, i) => {
        const today = i === days.length - 1;
        const bar = h('div', {class: 'week-bar'});
        if (d.pct !== null)
            bar.append(h('div', {class: 'week-fill', style: `height:max(10px, ${100 * d.pct}%);background:${d.pct >= 0.8 ? C.mint : C.tomato}`}));
        box.append(h('div', {class: 'week-day'}, bar,
            h('span', {class: `week-name ${today ? 'today' : ''}`, text: today ? S.todayName : S.dayNames[d.date.getDay()]}),
            h('span', {class: 'week-sub', text: d.total ? `${d.taken} of ${d.total}` : today ? S.notYet : S.noData})));
    });
    // the 80% line, measured over the bar area (the labels take about 40px)
    box.append(h('div', {class: 'week-line', style: 'top:calc((100% - 40px) * .2)'}));
    return box;
}

function draw(log, live) {
    const now = live?.now ?? clock();
    const days = log?.days ?? {};
    const open = live?.v?.mode === 'work' && !live.v.paused ? {start: now - live.v.sitMs, now} : null;
    const today = days[dayKey(now)] ?? {events: [], water: 0};
    const sum = summarize(today, open);
    if (live?.day)
        sum.water = live.day.water;
    const run = streak(days, dayKey(now));
    const goal = live?.settings?.['water-goal'] ?? 8;
    const top = statsHead({sum, sits: sitsOf(today, open), firstDay: Object.keys(days).length === 0, streak: run, waterGoal: goal, clock: clockOf, who: whoOf(live?.settings?.look)});
    const tile = ({big, cap}) => h('div', {class: 'tile'}, h('div', {class: 'tile-big', text: big}), h('div', {class: 'tile-cap', text: cap}));
    const week7 = lastDays(days, now, 7);

    fill(page, h('div', {class: 'stats'},
        h('div', {class: 'stats-head'},
            noodle(top.cast, 0, {stage: 'stats'}).el,
            h('div', {class: 'stats-headcol'},
                h('div', {class: 'kicker', text: top.kicker}),
                h('div', {class: 'longest-sit', text: top.big}),
                top.when && h('div', {class: 'when', text: top.when}),
                h('div', {class: 'quip', text: top.quip}))),
        h('div', {class: 'tiles'}, top.tiles.map(tile)),
        h('div', {class: 'section', text: S.today}),
        timeline(today, open, now),
        h('div', {class: 'legend'}, S.legend.map(([cls, word]) => h('span', {class: 'legend-item'}, h('i', {class: `dot ${cls}`}), word))),
        h('div', {class: 'section', text: S.week}),
        week7.every(d => d.total === 0) ? h('div', {class: 'quip', text: S.emptyWeek}) : [week(week7),
            h('div', {class: 'legend', text: S.weekNote})]));
}

let live = null;
let drawnAt = 0;

async function redraw() {
    drawnAt = Date.now();
    const docs = await invoke('load');
    draw(docs?.log, live);
}

listen('state', s => {
    const first = !live;
    live = s;
    if (first || Date.now() - drawnAt >= REDRAW_MS)
        redraw();
});
redraw();
emit('hello'); // the running stretch, now and not with the next tick
