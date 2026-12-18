// Is there a newer version, and may he say so now? The decisions only: nothing here reads a clock, a
// file or the network. A platform fetches the manifest (or lets its own updater do it), hands the
// answer to an Updates, and keeps what doc() returns as the `updates` document next to `log` and
// `state`. core/surfaces.js draws the card, the popover row and the dot from it.
import {Level} from './engine.js';

// The one file both apps read, and the only place a release link may point to.
export const MANIFEST_URL = 'https://github.com/ahmedsabryfr/noodle/releases/latest/download/latest.json';
export const RELEASES_URL = 'https://github.com/ahmedsabryfr/noodle/releases/';
export const MANIFEST_MAX_BYTES = 64 * 1024;

export const UPDATES = {
    firstCheckMs: 60 * 1000,          // after start, not at the instant of start
    everyMs: 24 * 60 * 60 * 1000,     // one check a day, and one card a day
    afterBreakMs: 30 * 1000,          // let "Break done" have its moment first
    beforeDueMs: 10 * 60 * 1000,      // only while the next break is further off than this
    noteLines: 3,
    noteChars: 90,
};

// ---- versions: X.Y.Z with an optional leading v, nothing else

const VERSION = /^v?(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})$/;

// [major, minor, patch], or null for anything that is not exactly X.Y.Z.
export function parseVersion(text) {
    const m = typeof text === 'string' ? VERSION.exec(text) : null;
    return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
}

// 'v0.2.0' -> '0.2.0'; null if it is not a version.
export function cleanVersion(text) {
    const v = parseVersion(text);
    return v ? v.join('.') : null;
}

// Is `candidate` a later version than `running`? False when either is not a version.
export function isNewer(candidate, running) {
    const a = parseVersion(candidate), b = parseVersion(running);
    if (!a || !b)
        return false;
    for (let i = 0; i < 3; i++) {
        if (a[i] !== b[i])
            return a[i] > b[i];
    }
    return false;
}

export function isSkipped(version, skipped) {
    const v = cleanVersion(version);
    return v !== null && v === cleanVersion(skipped);
}

// The release page of a version. Built from the parsed numbers, so it can only point at our releases.
export function releaseUrl(version) {
    const v = cleanVersion(version);
    return v ? `${RELEASES_URL}tag/v${v}` : null;
}

// ---- the manifest: someone else's text until proven otherwise

// Release notes as a few short plain lines. List marks, headings and control characters go; nothing is
// ever treated as markup.
export function noteLines(notes) {
    if (typeof notes !== 'string')
        return [];
    return notes.split(/\r?\n/)
        // eslint-disable-next-line no-control-regex
        .map(l => l.replace(/[\u0000-\u001f\u007f-\u009f​-‏‪-‮⁦-⁩]/g, ' ').replace(/^\s*(?:[-*+•]|#+|\d+[.)])\s+/, '').replace(/\s+/g, ' ').trim())
        .filter(l => l.length > 0)
        .slice(0, UPDATES.noteLines)
        .map(l => l.length > UPDATES.noteChars ? `${l.slice(0, UPDATES.noteChars - 1).trimEnd()}…` : l);
}

// What to offer, from a parsed latest.json and the version that is running: {version, notes} or null.
// Anything odd about the manifest means there is nothing to offer.
export function offerFrom(manifest, running) {
    if (manifest === null || typeof manifest !== 'object' || Array.isArray(manifest))
        return null;
    const version = cleanVersion(manifest.version);
    if (!version || !isNewer(version, running))
        return null;
    return {version, notes: noteLines(manifest.notes)};
}

// The same from the file's text. Too long, not JSON or not a manifest: null.
export function offerFromText(text, running) {
    if (typeof text !== 'string' || text.length > MANIFEST_MAX_BYTES)
        return null;
    try {
        return offerFrom(JSON.parse(text), running);
    } catch {
        return null;
    }
}

// ---- when

// Nothing going on: working, no break due or owed, nothing held, not away, not paused.
export function quiet(v) {
    if (v.mode !== 'work' || v.paused || v.away || v.held || v.heldDue || v.debt)
        return false;
    return v.level === Level.CALM && v.quietReasons.length === 0 && !(v.holdLeftMs > 0) && !v.snoozedUntil;
}

// Is it a calm moment for a card nobody asked for? v is app.view(). Never during a break, a heads-up
// or anything above it, a hold of any kind (a call, a shared screen, a video, Do Not Disturb, a manual
// hold), a snooze, "done for today", or while the user is away; not right after a break, and not when
// the next one is close.
export function calm(v, lastBreakEnd = 0) {
    if (!quiet(v))
        return false;
    if (lastBreakEnd && v.now - lastBreakEnd < UPDATES.afterBreakMs)
        return false;
    // a short rhythm (work under 20 minutes) would never be "10 minutes away": half of it then
    const far = Math.min(UPDATES.beforeDueMs, v.cfg.moveEveryMin * 60000 / 2);
    return v.leftMs > far;
}

// What one install knows about updates. `running` is the version of this app, from the platform.
export class Updates {
    constructor(running) {
        this.running = cleanVersion(running); // null: the platform could not say, so nothing is ever checked
        this.startedAt = 0;
        this.lastCheck = 0;   // when the last check was tried, whatever came of it
        this.askedAt = 0;     // when the card was last shown
        this.skipped = '';    // "Skip this version"
        this.offer = null;    // {version, notes}: the newer version the last good check found
        this.updated = null;  // {from, to, notes}: this is the first run after an update. Read once.
        this._seen = '';      // the version that ran last time
    }

    // Take up the saved document (anything in, only what is valid kept) and note the start.
    load(doc, now) {
        const time = t => Number.isFinite(t) && t > 0 && t <= now ? t : 0; // a clock that went back: as if never
        this.startedAt = now;
        this.lastCheck = time(doc?.lastCheck);
        this.askedAt = time(doc?.askedAt);
        this.skipped = cleanVersion(doc?.skipped) ?? '';
        const o = doc?.offer;
        const kept = o && typeof o === 'object' && cleanVersion(o.version)
            ? {version: cleanVersion(o.version), notes: noteLines(Array.isArray(o.notes) ? o.notes.join('\n') : '')} : null;
        this._seen = cleanVersion(doc?.seen) ?? '';
        if (this.running && this._seen && isNewer(this.running, this._seen))
            this.updated = {from: this._seen, to: this.running, notes: kept?.version === this.running ? kept.notes : []};
        this._seen = this.running ?? this._seen;
        this.offer = kept && isNewer(kept.version, this.running) ? kept : null;
    }

    // What to save, a plain object.
    doc() {
        return {lastCheck: this.lastCheck, askedAt: this.askedAt, skipped: this.skipped, offer: this.offer, seen: this._seen};
    }

    // Time to look? Once a day at most, however often he is restarted, and not in his first minute.
    checkDue(now, enabled = true) {
        if (!enabled || !this.running || now - this.startedAt < UPDATES.firstCheckMs)
            return false;
        return this.lastCheck === 0 || this.lastCheck > now || now - this.lastCheck >= UPDATES.everyMs;
    }

    // A check came back. found: a parsed manifest, or {version, notes} from the platform's own updater,
    // or null for "nothing newer".
    checked(now, found) {
        this.lastCheck = now;
        this.offer = offerFrom(found, this.running);
    }

    // No answer (offline, GitHub down, a broken file). Silent: what was known stays, and tomorrow is another day.
    checkFailed(now) {
        this.lastCheck = now;
    }

    // The newer version the user has not skipped, or null.
    waiting() {
        return this.offer && !isSkipped(this.offer.version, this.skipped) ? this.offer : null;
    }

    // May the card come up by itself now? Once a day, at a calm moment.
    mayAsk(v, lastBreakEnd = 0) {
        if (!this.waiting() || !calm(v, lastBreakEnd))
            return false;
        return this.askedAt === 0 || this.askedAt > v.now || v.now - this.askedAt >= UPDATES.everyMs;
    }

    asked(now) {
        this.askedAt = now;
    }

    skip() {
        if (this.offer)
            this.skipped = this.offer.version;
    }

    // The "what's new" of the first run after an update, once.
    takeUpdated() {
        const u = this.updated;
        this.updated = null;
        return u;
    }
}
