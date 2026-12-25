// The prayer reminders: when to say something, how far to go, and when to stop. core/app.js moves it on once a second,
// before the breaks, and core/surfaces.js draws what view() says. Times come from core/prayer.js.
//
// The card of a prayer stays until it is answered. Left alone it climbs: every screen after 10 minutes, full screen
// after 20. In a call it stays small; while the screen is shared it waits, and only the chip and a wave say the name.
// Nothing here is a record: an answer is kept for two days so a restart does not ask twice, and then it is gone.
import {clockIn, dayIn, offsetIn, schedule, shiftDay, timesFor} from './prayer.js';
import {placeOf, validZone} from './places.js';

const MIN = 60000;
export const PRAYER_TIMES = {
    noteSec: 8,         // the heads-up
    backSec: 4,         // "Welcome back."
    everyMin: 10,       // on every screen
    fullMin: 20,        // full screen
    lastMin: 20,        // the last call comes this long before the time ends
    lastWindowMin: 60,  // a time shorter than this has no last call
    laterMin: 10,       // "In 10 minutes"
    laterMax: 2,
    idleMin: 5,         // nobody there: the climb waits
    goneMin: 30,        // "Going now" holds the breaks this long at most
    backMin: 3,         // away at least this long: that was the prayer
    callClearSec: 60,   // after a call it may grow again
    clearMin: 15,       // no new break card this long before and after
    dismissMin: 2,
    lateMin: 2,         // from here on the card says when it began
    startMin: 10,       // a fresh start this far into a time says nothing about it
    sameRunMin: 12 * 60,
    keepMs: 48 * 60 * MIN,
};
const T = PRAYER_TIMES;
const CALL = ['mic', 'camera', 'manual'];
export const STRICT = {gentle: 1, ladder: 3, firm: 3};

// The settings as this file uses them. s: the settings object with the `prayer-*` keys.
export function prayerConfig(s) {
    const num = (k, d) => Number.isFinite(s[k]) ? s[k] : d;
    return {
        enabled: s['prayer-enabled'] !== false,
        place: placeOf(s['prayer-place']),
        opts: {
            method: s['prayer-method'] ?? 'auto', hanafi: s['prayer-asr'] === 'hanafi', highLat: s['prayer-high-lat'] ?? 'auto',
            adjust: Object.fromEntries(['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'].map(k => [k, num(`prayer-adjust-${k}`, 0)])),
        },
        on: Object.fromEntries(['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'].map(k => [k, s[`prayer-on-${k}`] !== false])),
        headsUpMin: num('prayer-heads-up-min', 10),
        jumuah: s['prayer-jumuah'] !== false,
        jumuahHeadsUpMin: num('prayer-jumuah-heads-up-min', 30),
        strictness: Object.hasOwn(STRICT, s['prayer-strictness']) ? s['prayer-strictness'] : 'ladder',
    };
}

export class Prayers {
    constructor({storage, clock}) {
        this._storage = storage;
        this._clock = clock;
        this._listeners = [];
        this.cfg = prayerConfig({'prayer-enabled': false});
        this.doc = {seen: {}, ...storage.read('prayer')};
        if (!this.doc.seen || typeof this.doc.seen !== 'object')
            this.doc.seen = {};
        this._last = null;      // the last tick
        this._callAt = -Infinity;
        this._idle = false;
        this._sharing = false;
        this._list = null;
        this._card = null;
    }

    connect(fn) {
        this._listeners.push(fn);
    }

    _emit(name, data = {}) {
        for (const fn of this._listeners)
            fn(name, data);
    }

    // The settings, or any part of them that changed.
    set(settings) {
        const was = JSON.stringify(this.cfg);
        this.cfg = prayerConfig(settings);
        if (was === JSON.stringify(this.cfg))
            return;
        const had = JSON.parse(was);
        this._list = null;
        // A city was just chosen, or the reminders were just switched on: they start with the next prayer.
        if (this.ready && this._last !== null && !(had.enabled && had.place?.tz === this.cfg.place.tz && had.place.name === this.cfg.place.name)) {
            const cur = this._current(this._last);
            if (cur && this._last - cur.at > T.startMin * MIN)
                this._seen(cur).answer ??= 'none';
        }
    }

    save() {
        const now = this._clock();
        this.doc.ranAt = now;
        for (const [id, s] of Object.entries(this.doc.seen)) {
            if (!(now - s.at < T.keepMs))
                delete this.doc.seen[id];
        }
        this._storage.write('prayer', this.doc);
    }

    get ready() {
        return this.cfg.enabled && !!this.cfg.place;
    }

    // Every prayer around now. Worked out again when the city's day turns or a setting changes.
    list(now) {
        const day = dayIn(this.cfg.place.tz, now);
        if (this._list?.day !== day)
            this._list = {day, at: timesFor(this.cfg.place, day, this.cfg.opts), all: schedule(this.cfg.place, now, this.cfg.opts).map(w => ({...w, name: w.key === 'dhuhr' && w.friday && this.cfg.jumuah ? 'jumuah' : w.key, on: this.cfg.on[w.key]}))};
        return this._list.all;
    }

    _current(now) {
        return this.list(now).find(w => now >= w.at && now < w.end) ?? null;
    }

    _next(now) {
        return this.list(now).find(w => w.at > now && w.on) ?? null;
    }

    _seen(w) {
        return this.doc.seen[w.id] ??= {at: w.at, up: 0, later: 0};
    }

    _headsUp(w) {
        return w.name === 'jumuah' ? this.cfg.jumuahHeadsUpMin : this.cfg.headsUpMin;
    }

    // ---- the clock. reasons: every reason to be quiet the sensors see, whatever the break settings say. Returns what the
    // breaks must know: {defer, mute, awayMin}, see Engine.tick.

    tick(now, {reasons = [], idleMs = 0, mode = 'work', tz = null} = {}) {
        const from = this._last ?? this.doc.ranAt ?? null, first = this._last === null;
        const gap = from === null ? Infinity : now - from;
        this._last = now;
        this._card = null;
        this._sharing = reasons.includes('share');
        this._break = mode === 'break';
        if (reasons.some(r => CALL.includes(r)))
            this._callAt = now;
        if (this._callAt > now)
            this._callAt = -Infinity; // the clock was put back
        if (!this.ready)
            return {};
        this._zone(tz, now);
        const slept = gap >= T.backMin * MIN;
        this._goneTick(now, idleMs, slept && Number.isFinite(gap));
        if (this.doc.pausedUntil && now >= this.doc.pausedUntil)
            this.doc.pausedUntil = 0;

        const cur = this._current(now), next = this._next(now);
        if (!this.paused) {
            if (cur?.on)
                this._now(cur, now, {gap, first, slept, idleMs});
            if (next)
                this._soon(next, now, reasons, idleMs);
        }
        return this._breaks(cur, next, now);
    }

    _now(w, now, {gap, first, slept, idleMs}) {
        const s = this._seen(w);
        // The app was just started, well into the time: that is not the moment to bring it up. A lock or a night's
        // sleep is not a start.
        if (first && !(gap >= 0 && gap < T.sameRunMin * MIN) && !s.shown && now - w.at > T.startMin * MIN)
            s.answer ??= 'none';
        // Left the desk with the card up: most likely that was the prayer. Only the last call asks again.
        if (slept && s.shown && !s.answer)
            s.quiet = true;
        if (s.answer)
            return;
        if (s.laterUntil > now + T.laterMin * MIN)
            s.laterUntil = 0; // the clock was put back
        const last = this._isLast(w, now);
        if (last && !s.last) {
            s.last = true;
            s.quiet = false;
            s.laterUntil = 0;
            s.up = 0;
        }
        if (this._sharing) {
            s.wave ??= now;
            return;
        }
        if (this._break || s.quiet || now < (s.laterUntil ?? 0))
            return;
        if (!s.shown || s.back) {
            s.late = now - w.at >= T.lateMin * MIN;
            s.back = false;
            s.turn = (s.turn ?? 0) + 1;
        }
        s.shown = true;
        if (Number.isFinite(gap) && gap > 0 && gap < T.backMin * MIN && idleMs < T.idleMin * MIN)
            s.up += gap;
        this._card = {id: w.id, key: w.key, name: w.name, at: w.at, end: w.end, late: s.late, last: !!s.last, turn: s.turn,
            level: this._level(s, now), canLater: !s.last && s.later < T.laterMax && now + T.laterMin * MIN < w.end};
    }

    _isLast(w, now) {
        return w.key !== 'isha' && w.end - w.at >= T.lastWindowMin * MIN && now >= w.end - T.lastMin * MIN;
    }

    // 1: the card. 2: on every screen. 3: the whole screen.
    _level(s, now) {
        if (this.cfg.strictness === 'gentle' || now - this._callAt < T.callClearSec * 1000)
            return 1;
        if (this.cfg.strictness === 'firm' || s.up >= T.fullMin * MIN)
            return 3;
        return s.up >= T.everyMin * MIN ? 2 : 1;
    }

    // The heads-up, once. Not in a call or a film, and not over the card of the prayer before it.
    _soon(w, now, reasons, idleMs) {
        const left = w.at - now, lead = this._headsUp(w) * MIN;
        if (!lead || left > lead)
            return;
        const s = this._seen(w);
        if (s.soon)
            return;
        s.soon = true;
        const talking = [...CALL, 'share', 'video'].some(r => reasons.includes(r));
        if (!talking && !this._break && !this._card && !this.doc.gone && idleMs < T.idleMin * MIN && left >= MIN)
            this._emit('pray-soon', {name: w.name, at: w.at, min: Math.ceil(left / MIN)});
    }

    // ---- gone to pray

    _goneTick(now, idleMs, slept) {
        const g = this.doc.gone;
        if (!g)
            return;
        if (idleMs >= T.backMin * MIN && now - g.since >= T.backMin * MIN)
            g.away = true;
        const back = slept || (g.away && idleMs < T.backMin * MIN);
        if (back || !(now - g.since >= 0 && now - g.since < T.goneMin * MIN) && !g.away) {
            this.doc.gone = null;
            this._goneAt = now;
            if (back)
                this._emit('pray-back', {});
            this.save();
        }
    }

    // Was he away to pray a moment ago? Then the breaks do not greet him as well.
    justBack(now) {
        return this._goneAt !== undefined && now - this._goneAt >= 0 && now - this._goneAt < 5000;
    }

    // ---- what the breaks hear

    _breaks(cur, next, now) {
        if (this.doc.gone)
            return {defer: 'all', mute: true, awayMin: T.backMin};
        const s = cur?.on && !this.paused ? this._seen(cur) : null;
        const open = s && !s.answer && !s.quiet && (this._card || s.wave || now < (s.laterUntil ?? 0) || now - cur.at < T.clearMin * MIN);
        const said = s && (s.answer === 'dismiss' && now - s.answeredAt < T.dismissMin * MIN);
        if (open || said)
            return {defer: 'all', mute: true};
        const soon = next && !this.paused && next.at - now <= T.clearMin * MIN;
        const heads = soon && next.at - now <= this._headsUp(next) * MIN;
        return soon ? {defer: 'new', mute: heads} : {};
    }

    // ---- a trip: the computer's clock moved to another zone, the city did not

    _zone(tz, now) {
        if (!tz || !validZone(tz))
            return;
        const was = this.doc.tz;
        if (was === tz)
            return;
        this.doc.tz = tz;
        if (was && offsetIn(tz, now) !== offsetIn(this.cfg.place.tz, now))
            this._emit('pray-zone', {to: tz, city: this.cfg.place.name});
    }

    // ---- what the user can do

    get paused() {
        return !!this.doc.pausedUntil;
    }

    act(name, arg) {
        const now = this._clock(), c = this._card, s = c && this.doc.seen[c.id];
        switch (name) {
        case 'prayGo':
            if (!s)
                return false;
            Object.assign(s, {answer: 'going', answeredAt: now});
            this.doc.gone = {since: now, id: c.id, away: false};
            break;
        case 'prayLater':
            if (!s || !c.canLater)
                return false;
            Object.assign(s, {later: s.later + 1, laterUntil: now + T.laterMin * MIN, up: 0, back: true});
            break;
        case 'prayDismiss':
            if (!s)
                return false;
            Object.assign(s, {answer: 'dismiss', answeredAt: now});
            break;
        case 'prayPause': { // days: 0 the rest of today, or that many days. They come back with a Fajr.
            if (!this.ready)
                return false;
            const place = this.cfg.place, days = Math.max(1, Number(arg) || 1);
            let day = dayIn(place.tz, now);
            const fajr = d => timesFor(place, d, this.cfg.opts)?.fajr ?? now + 24 * 60 * MIN;
            if (now < fajr(day)) // after midnight it is still last night
                day = shiftDay(day, -1);
            this.doc.pausedUntil = fajr(shiftDay(day, days)) - 60 * MIN;
            break;
        }
        case 'prayResume':
            this.doc.pausedUntil = 0;
            break;
        default:
            return false;
        }
        this._card = null;
        this.save();
        return true;
    }

    // The first run asks for a city once; after that it is a row in the menu.
    get asked() {
        return !!this.doc.asked;
    }

    setAsked() {
        this.doc.asked = true;
        this.save();
    }

    // ---- a read-only picture, for the UI

    view(now = this._clock()) {
        const {enabled, place} = this.cfg;
        const v = {enabled, place, ready: this.ready, card: null, chip: null, wave: 0, gone: false, next: null, today: [], paused: false, pausedUntil: 0};
        if (!this.ready)
            return v;
        const t = ms => clockIn(place.tz, ms);
        const cur = this._current(now), next = this._next(now);
        const s = cur?.on && !this.paused ? this.doc.seen[cur.id] : null;
        const name = w => ({id: w.id, key: w.key, name: w.name, at: w.at, clock: t(w.at)});
        v.gone = !!this.doc.gone;
        v.paused = this.paused;
        v.pausedUntil = this.doc.pausedUntil ?? 0;
        v.next = next && {...name(next), inMs: next.at - now};
        v.soon = !!next && !v.paused && next.at - now <= this._headsUp(next) * MIN;
        // answered or not, it is this prayer's time and he has not said anything
        v.open = s && !s.answer && (s.shown || s.wave) && !s.quiet ? {...name(cur), end: cur.end} : null;
        v.now = cur && cur.on && !v.paused ? {...name(cur), end: cur.end} : null;
        v.wave = this._sharing && s?.wave && !s.answer ? s.wave : 0;
        v.card = this._card && {...this._card, clock: t(this._card.at), endMin: Math.max(1, Math.ceil((this._card.end - now) / MIN))};
        const day = dayIn(place.tz, now), at = this.list(now) && this._list.at;
        v.day = day;
        v.today = at ? Object.entries(at).map(([key, ms]) => ({key, name: this.list(now).find(w => w.id === `${key}@${day}`)?.name ?? key, clock: t(ms), at: ms,
            on: key === 'sunrise' || this.cfg.on[key], next: next?.id === `${key}@${day}`, past: ms <= now})) : [];
        return v;
    }
}
