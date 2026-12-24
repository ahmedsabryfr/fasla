// Numbers for the popover and the stats window. Pure functions over the log, no GNOME imports.

export function dayKey(ts) {
    const d = new Date(ts);
    const p = n => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export function emptyDay() {
    return {events: [], water: 0};
}

// openSit: {start, now} for the stretch still running, so today's number includes it.
export function summarize(day, openSit = null) {
    const s = {taken: 0, skipped: 0, snoozed: 0, forced: 0, away: 0, eye: 0, longestSitMs: 0, water: day?.water ?? 0};
    for (const e of day?.events ?? []) {
        if (e.type === 'eye') {
            s.eye++;
        } else if (e.type === 'sit') {
            s.longestSitMs = Math.max(s.longestSitMs, e.end - e.start);
        } else if (e.type === 'move') {
            if (e.result === 'skipped') {
                s.skipped++;
            } else if (e.result === 'taken' || (e.result === 'away' && e.counted)) {
                s.taken++;
                if (e.snoozes > 0)
                    s.snoozed++;
                if (e.forced)
                    s.forced++;
                if (e.result === 'away')
                    s.away++;
            }
        }
    }
    if (openSit)
        s.longestSitMs = Math.max(s.longestSitMs, openSit.now - openSit.start);
    s.total = s.taken + s.skipped;
    s.pct = s.total > 0 ? s.taken / s.total : null;
    return s;
}

// Days in a row with at least `threshold` of move breaks taken. Days with no breaks at all
// (weekends, holidays) neither count nor break the run. Today counts once it qualifies.
export function streak(days, todayKey, threshold = 0.8) {
    const keys = Object.keys(days).filter(k => k <= todayKey).sort().reverse();
    let n = 0;
    for (const k of keys) {
        const s = summarize(days[k]);
        if (s.pct === null)
            continue;
        if (s.pct >= threshold)
            n++;
        else if (k === todayKey)
            continue; // today can still be saved
        else
            break;
    }
    return n;
}

// The last `count` days ending today, oldest first, with gaps filled in.
export function lastDays(days, now, count = 7) {
    const out = [];
    for (let i = count - 1; i >= 0; i--) {
        const d = new Date(now);
        d.setDate(d.getDate() - i);
        const key = dayKey(d.getTime());
        out.push({key, date: d, ...summarize(days[key])});
    }
    return out;
}

// The day as hills: each sitting stretch from its start to its end, along one line from the first of them to now.
// {start, hills: [{x0, x1 (0..1 along the line), ms, h (0..1, two hours is the top), open, longest, taken: you stood
// up after it}]}. Stretches under a minute are left out.
export function hills(day, openSit, now) {
    const sits = (day?.events ?? []).filter(e => e.type === 'sit').map(e => ({start: e.start, end: e.end}));
    if (openSit)
        sits.push(openSit);
    const shown = sits.filter(s => s.end - s.start >= 60000).sort((a, b) => a.start - b.start);
    if (!shown.length)
        return {start: null, hills: []};
    const start = shown[0].start, span = Math.max(now - start, 60000);
    const top = shown.reduce((a, s) => s.end - s.start > a.end - a.start ? s : a);
    const ups = (day?.events ?? []).filter(e => e.type === 'move' && (e.result === 'taken' || (e.result === 'away' && e.counted)));
    return {start, hills: shown.map(s => {
        const ms = s.end - s.start;
        return {x0: (s.start - start) / span, x1: Math.min(1, (s.end - start) / span), ms, h: Math.min(1, ms / (120 * 60000)),
            open: !!s.open, longest: s === top, taken: !s.open && ups.some(e => Math.abs(e.t - s.end) < 60000 || (e.result === 'away' && e.t >= s.end && e.t - s.end < 4 * 3600000))};
    })};
}

// short: "1 h 52", as there is little room.
export function fmtDuration(ms, short = false) {
    const m = Math.round(ms / 60000);
    if (m < 60)
        return `${m} min`;
    return `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}${short ? '' : ' min'}`;
}
