// What every surface shows, decided once for every platform: Noodle's home (top bar, pill or menu bar item), the
// menu, the one panel (a break is due, you ignored it, the last call, eyes, a new version, hello), the break screen,
// the sounds, and when each one comes and goes.
//
// A platform makes one Surfaces, feeds it the App's events and the user's actions, and on every update draws what
// picture() returns. Nothing here touches a screen or reads a clock: time is the App's clock, so a test can move it.
// The contract is in core/README.md; the panel's sizes are in core/panels.js, its moves in core/moves.js.
import {choose} from './cast.js';
import {Level} from './engine.js';
import * as Copy from './copy.js';
import {barState, ceilMin, headline, mmss} from './look.js';
import {sizeOf} from './panels.js';
import {placeOf} from './places.js';
import {METHODS, clockIn, dayIn, isHigh, methodFor, offsetIn, timesFor, weekday} from './prayer.js';
import {PRAYER_TIMES, prayerConfig} from './prayers.js';
import {dayKey, fmtDuration, hills, lastDays} from './stats.js';
import {quiet} from './updates.js';
import {whoOf, words} from './who.js';

// When things come and go, in seconds.
export const TIMES = {
    dueSec: 20,       // a card left alone this long folds, and he stays hanging from the bar
    peekSec: 2,       // the heads-up: a look out of the bar
    warnSec: 10,      // before the break screen opens by itself
    noteSec: 3,       // "You look taller." and home again
    endSec: 2,        // the same on the break screen, its last seconds
    drankSec: 3,      // the chip says "4 of 8" this long
    introDelaySec: 3, // let the bar settle before he says hello
    introSec: 180,    // hello waits this long for an answer
    wiggleHoldMs: 1400, // he stands up straight for the posture wiggle this long
    escHoldMs: 3000,  // hold Esc or the button this long to leave a break
    callMin: 30,      // "In a call": quiet for this long
    updateSec: 40,    // the update panel left alone this long goes away, and comes back tomorrow
    updateFailedSec: 20,
    askSec: 60,       // someone who had Fasla before prayer times: asked for a city this long after a start, or later
    zoneSec: 180,     // "Your clock has moved" waits this long
};
const WARNING = Level.PRESSURE + .5; // between the last call and the break screen
const OUCH_MIN = 90;                 // a sit this long gets a word on the Today page

// caps: what this platform can do and what it calls things.
//   home   'bar' (GNOME top bar), 'pill' (Windows), 'menubar' (macOS)
//   grey   the 'grayscale' setting works here: 'setting' or 'never'
//   update 'install' (the app can update itself: the desktop app) or 'notice' (he only says where to
//          get it: GNOME). Only matters once the platform sets `updates`.
export class Surfaces {
    constructor(caps = {}) {
        this.caps = {home: 'bar', grey: 'setting', update: 'notice', ...caps};
        this.settings = {sounds: true, 'sound-grow': false, 'bar-number': false, grayscale: false};
        this._seq = 0;
        this._round = 0;       // which line of copy, moves on with every break
        this._shown = 0;       // ladder level on screen
        this._dismissed = 0;   // ladder level that folded unanswered
        this._ladderCard = null;
        this._ladderStage = null; // the panel the whole ladder shares, so it grows instead of being replaced
        this._hang = null;
        this._note = null;     // done, away, eye
        this._first = null;    // hello: {stage, step: 'hello' | 'watch' | 'city' | 'times', on: {key: bool}, until}
        this._pray = null;     // the prayer card up: {id, stage, ...}
        // The biggest cities on this computer's clock, for the first run. loadCities() is called the first time they
        // are needed; the platform reads core/data/cities.json and sets `cities` (core/places.js Places.suggest).
        this.cities = null;
        this.loadCities = null;
        this._startedAt = null;
        this._take = null;
        this._eyeUntil = 0;
        this._drankUntil = 0;
        this._wiggleAt = 0;
        this._level = 0;
        this._sounds = [];
        this._page = 'main';
        // A platform that can store settings sets this: save({key: value}). The first run's switches and the
        // look screen go through it.
        this.save = null;
        // A platform that looks for new versions sets this to a core/updates.js Updates. Without one,
        // nothing about updates is ever shown.
        this.updates = null;
        this._upd = null;      // {id, stage, phase: 'ask' | 'notes' | 'working' | 'failed' | 'updated', version, ...}
        this._breakEndAt = 0;
    }

    _id(kind) {
        return `${kind}-${++this._seq}`;
    }

    // ---- what the App says. Call from app.connect((name, data) => ...), before drawing.

    event(name, data, app) {
        const v = app.view();
        switch (name) {
        case 'eye':
            this._eyeUntil = v.now + data.seconds * 1000;
            if (this._shown < Level.NAG && !this._first) {
                const c = Copy.pick(Copy.eye, Math.floor(v.now / 60000));
                this._setNote(v.now, 'eye', c.title, c.sub, data.seconds, {fuse: 'sky'});
            }
            break;
        case 'posture':
            this._wigglePending = true; // starts with the next picture, which may come after a jump in time
            break;
        case 'break-start':
            this._fold();
            this._note = null; // an eye break has no business on top of the break
            this._first = null;
            this._take = {...data, id: this._id('take'), skipped: 0, keys: 0, teaseIdx: 0, tease: null};
            break;
        case 'fold':
            this._take = null;
            break;
        case 'break-end':
            this._take = null;
            this._fold();
            this._round++;
            this._breakEndAt = v.now;
            if (data.result === 'taken') {
                // Finished on the break screen, its last two seconds said it. Left after the halfway mark: a note.
                if (this._leaving)
                    this._setNote(v.now, 'done', Copy.taken.title, this._grew, TIMES.noteSec);
                if (this.settings.sounds)
                    this._sounds.push('complete'); // you are standing somewhere else: tell your ears it is over
            }
            break;
        case 'pray-soon': {
            if (this._ladderCard || this._first)
                break; // the chip says it
            const P = Copy.prayer, p = this._name(data.name);
            this._setNote(v.now, 'praysoon', P.soon.replace('{p}', p).replace('{n}', Copy.mins(data.min)), null, PRAYER_TIMES.noteSec, {cast: 'pray-soon'});
            break;
        }
        case 'pray-back':
            this._setNote(v.now, 'prayback', Copy.prayer.back, null, PRAYER_TIMES.backSec, {cast: 'pray-back'});
            break;
        case 'pray-zone': {
            const P = Copy.prayer;
            this._setNote(v.now, 'prayzone', P.zone[0], P.zone[1].replace('{c}', data.city), TIMES.zoneSec, {cast: 'pray-still'});
            this._note.buttons = [{label: P.zoneChange, action: 'openPrayer', style: 'lilac'}, {label: P.zoneKeep(data.city), action: 'prayKeep', style: 'soft'}];
            break;
        }
        case 'welcome-back':
            this._setNote(v.now, 'away', Copy.away.title, null, TIMES.noteSec);
            break;
        }
    }

    // ---- what the user did. Runs the action on the App. The answer is what the panel and the chip do next.

    act(app, name, arg) {
        if (name.startsWith('update'))
            return this._actUpdate(app.view(), name);
        if (name.startsWith('first'))
            return this._actFirst(app, name, arg);
        switch (name) {
        case 'hold':
            app.hold(Number(arg) || TIMES.callMin);
            return true;
        case 'meeting':
            app.fold(TIMES.callMin);
            return true;
        case 'water': {
            app.water();
            this._drankUntil = app.view().now + TIMES.drankSec * 1000;
            return true;
        }
        case 'leaveBreak':
            this._leaving = true;
            this._grew = this._streakLine(app.day());
            app.leaveBreak();
            this._leaving = false;
            return true;
        case 'nextStretch':
            this._next(app.view());
            return true;
        case 'page': // the menu's own pages: 'main', 'today', 'prayer'
            this._page = ['today', 'prayer'].includes(arg) ? arg : 'main';
            return true;
        case 'prayGo': case 'prayLater': case 'prayDismiss': case 'prayPause': case 'prayResume':
            return app.pray(name, arg);
        case 'prayKeep':
            this._note = null;
            return true;
        case 'openPrayer': // the platform opens its settings on the prayer page after this
            this._note = this._note?.kind === 'prayzone' ? null : this._note;
            if (this._first) {
                this._first = null;
                app.prayers.setAsked();
            }
            return true;
        case 'startBreak': case 'snooze': case 'skip': case 'releaseHold': case 'pause': case 'resume':
            app[name]();
            return true;
        }
        return false;
    }

    // A key pressed during the break. Typing gets a comment now and then, never blocked.
    key(app) {
        const t = this._take;
        if (!t)
            return;
        t.keys++;
        if (t.keys === 3 || (t.keys > 3 && t.keys % 12 === 0))
            t.tease = Copy.fill(Copy.tease[t.teaseIdx++ % Copy.tease.length](t.keys), app.engine.cfg);
    }

    // ---- the first run: hello, then what to watch. True if he said it (the platform then remembers that).

    intro(app) {
        const v = app.view();
        if (v.mode !== 'work')
            return false;
        this._first = {stage: this._id('hello'), step: 'hello', on: {}, until: v.now + TIMES.introSec * 1000};
        this._loadCities();
        return true;
    }

    _loadCities() {
        if (!this.cities)
            this.loadCities?.();
    }

    // Stores settings and uses them at once.
    _put(app, values) {
        this.settings = {...this.settings, ...values};
        this.save?.(values);
        app.setPrayers(this.settings);
    }

    _actFirst(app, name, arg) {
        const f = this._first;
        if (!f)
            return false;
        f.until = app.view().now + TIMES.introSec * 1000;
        if (name === 'firstNext') {
            f.step = 'watch';
        } else if (name === 'firstWho') {
            // the other one says hello instead; both are one click away again in the settings
            const look = JSON.stringify(choose(this.settings.look, 'who', this.who === 'sister' ? 'noodle' : 'sister'));
            this._put(app, {look});
        } else if (name === 'firstToggle') {
            f.on[arg] = !this._watches(arg);
        } else if (name === 'firstDone') {
            if (Object.keys(f.on).length)
                this._put(app, {...f.on});
            // prayer times need a city first, and no time is shown before there is one
            if (this.settings['prayer-enabled'] !== false && !placeOf(this.settings['prayer-place']) && this._cityStep(app))
                return true;
            this._first = null;
        } else if (name === 'firstCity') {
            const place = this.cities?.[Number(arg)];
            if (!place)
                return false;
            this._put(app, {'prayer-place': JSON.stringify(place)});
            f.step = 'times';
        } else if (name === 'firstNoPrayer') {
            this._put(app, {'prayer-enabled': false});
            this._first = null;
        } else { // 'firstEnd'
            this._first = null;
        }
        return true;
    }

    // "Which city are you in?" It is asked once; after that it is a row in the menu.
    _cityStep(app) {
        if (!('prayer-enabled' in this.settings))
            return false; // a platform without prayer times
        this._loadCities();
        const f = this._first ?? {stage: this._id('city'), on: {}};
        this._first = {...f, step: 'city', until: app.view().now + TIMES.introSec * 1000};
        app.prayers.setAsked();
        return true;
    }

    // Someone who had Fasla before there were prayer times: once, at a quiet moment.
    _askCity(app, v) {
        if (this.settings['intro-shown'] !== true || !v.prayer.enabled || v.prayer.place || app.prayers.asked)
            return;
        if (v.now - this._startedAt >= TIMES.askSec * 1000 && v.mode === 'work' && quiet(v) && !this._ladderCard && !this._note && !this._first && !this._upd)
            this._cityStep(app);
    }

    _watches(key) {
        return this._first?.on[key] ?? this.settings[key] ?? key !== 'water-enabled';
    }

    clearNote() {
        this._note = null;
    }

    // Everything off the screen, as after a fresh start.
    reset() {
        this._fold();
        this._note = this._take = this._upd = this._first = this._pray = null;
    }

    // ---- a new version (core/updates.js decides, this shows). The platform does the real work: when
    // act(app, 'updateNow') returns true it installs (caps.update 'install') or opens the release page.

    _actUpdate(v, name) {
        const offer = this.updates?.waiting();
        const u = this._upd;
        if (u?.phase === 'working')
            return name === 'updateLater';
        const put = o => {
            this._upd = {stage: u?.stage ?? this._id('update'), byUser: true, version: offer?.version, until: v.now + TIMES.updateSec * 1000, ...o};
        };
        switch (name) {
        case 'updateShow': // from the menu: now, whatever the moment, short of a break
            if (!offer || this._take)
                return false;
            this._note = null;
            put({phase: 'ask', stage: this._id('update')});
            this.updates.asked(v.now);
            return true;
        case 'updateLater':
            this._upd = null;
            return true;
        case 'updateSkip':
            this.updates?.skip();
            this._upd = null;
            return true;
        case 'updateSee': // "See what's new" where he can install it himself; on GNOME that is updateNow
            if (!offer)
                return false;
            put({phase: 'notes', until: Infinity});
            return true;
        case 'updateNow':
            if (!offer)
                return false;
            if (this.caps.update === 'install')
                put({phase: 'working', progress: null, share: null, until: Infinity});
            else
                this._upd = null;
            return true;
        }
        return false;
    }

    // The download moves on. Bytes so far, and the total if the server said.
    updateProgress(done, total) {
        if (this._upd?.phase === 'working') {
            this._upd.progress = Copy.updates.progress(done, total);
            this._upd.share = total ? Math.min(1, done / total) : null;
        }
    }

    // The install did not happen. One plain panel; he carries on as he was.
    updateFailed(app) {
        const v = app.view();
        this._upd = {stage: this._upd?.stage ?? this._id('update'), phase: 'failed', version: this._upd?.version ?? this.updates?.offer?.version ?? '',
            until: v.now + TIMES.updateFailedSec * 1000};
    }

    // Moved on by every picture, after the ladder: it has the lowest priority of all.
    _update(v) {
        const u = this.updates;
        if (!u)
            return;
        const offer = u.waiting();
        const P = v.prayer, praying = P?.soon || P?.open || P?.gone || (P?.now && v.now - P.now.at < PRAYER_TIMES.clearMin * 60000);
        const ladder = this._ladderCard || this._take || this._first || praying;
        const busy = ladder || this._note;
        const c = this._upd;
        if (c && v.now >= c.until)
            this._upd = null;
        // gone when a break or its card comes, and (unless the user asked for it) the moment anything else wants
        // the spot or it stops being quiet
        else if (c && c.phase !== 'working' && c.phase !== 'failed' && (ladder || v.mode !== 'work' || (!c.byUser && (busy || !quiet(v)))))
            this._upd = null;
        else if ((c?.phase === 'ask' || c?.phase === 'notes') && !offer)
            this._upd = null;
        if (this._upd || busy)
            return;
        // the first run after an update: he says so once, and goes
        if (u.updated && v.mode === 'work' && v.now - u.startedAt >= TIMES.introDelaySec * 1000) {
            const n = u.takeUpdated();
            this._upd = {stage: this._id('update'), phase: 'updated', from: n.from, version: n.to, byUser: true, until: v.now + 2 * TIMES.noteSec * 1000};
        } else if (u.mayAsk(v, this._breakEndAt)) {
            this._upd = {stage: this._id('update'), phase: 'ask', version: offer.version, byUser: false, until: v.now + TIMES.updateSec * 1000};
            u.asked(v.now);
        }
    }

    _updatePanel() {
        const c = this._upd, U = Copy.updates, install = this.caps.update === 'install';
        const later = {label: U.later, action: 'updateLater', style: 'soft'};
        const go = (label, action = 'updateNow') => ({label, action, style: 'mint'});
        const base = {kind: 'update', id: `${c.stage}-${c.phase}`, stage: c.stage, phase: c.phase, kicker: null, sub: null, buttons: [], cast: 'pleased'};
        switch (c.phase) {
        case 'working':
            return {...base, title: U.working, sub: c.progress, cast: 'up-work', fuse: c.share === null ? null : {share: c.share, colour: 'mint'}};
        case 'failed':
            return {...base, title: U.failed, sub: U.failedSub, cast: 'up-fail', buttons: [go(U.retry), later]};
        case 'updated':
            return {...base, title: U.updated, sub: U.updatedSub(c.from, c.version), cast: 'done'};
        case 'notes': {
            const notes = this.updates.offer?.notes ?? [];
            return {...base, kind: 'notes', kicker: U.kicker(c.version), title: U.newTitle, notes: notes.length ? notes.slice(0, 4) : [U.noNotes],
                buttons: [go(U.install), later], link: {label: U.skip, action: 'updateSkip'}};
        }
        }
        return {...base, kicker: U.kicker(c.version), title: U.title, buttons: [go(U.see, install ? 'updateSee' : 'updateNow'), later],
            link: install ? null : {label: U.skip, action: 'updateSkip'}};
    }

    // ---- small notes that leave by themselves

    _setNote(now, kind, title, sub, seconds, {fuse = null, cast = kind} = {}) {
        const id = this._id(kind);
        // a second more: the panel needs that long to open
        const from = now + 1000;
        this._note = {kind, id, stage: id, cast, title, sub, buttons: [], until: from + seconds * 1000,
            fuse: fuse && {from, until: from + seconds * 1000, colour: fuse}};
    }

    // ---- the ladder, moved on by every picture

    _fold() {
        this._shown = 0;
        this._ladderCard = null;
        this._ladderStage = null;
        this._hang = null;
    }

    _ladder(v) {
        let want = 0;
        if (v.mode === 'work' && !v.paused && !v.heldDue && !v.away && v.level >= Level.NUDGE) {
            want = v.level;
            if (v.takeoverInMs <= TIMES.warnSec * 1000)
                want = WARNING;
        }
        if (want === 0) {
            this._dismissed = 0;
            if (this._shown || this._hang?.stay)
                this._fold();
        } else if (want !== this._shown && want !== this._dismissed) {
            const grew = this._shown > 0 || this._dismissed > 0;
            this._note = null;
            this._hang = null;
            this._first = null;
            this._shown = want;
            this._ladderStage ??= this._id('ladder');
            this._ladderCard = want === WARNING ? this._warning(v) : want === Level.PRESSURE ? this._final(v)
                : want === Level.NAG ? this._late(v) : this._due(v);
            if (grew && want !== WARNING && this.settings['sound-grow'])
                this._sounds.push('dialog-warning');
        }
        // Left alone, the card folds, and he stays hanging from the bar until the next step.
        if (this._shown && this._ladderCard?.fuse && this._shown !== WARNING && v.now >= this._ladderCard.fuse.until) {
            this._dismissed = this._shown;
            this._fold();
            this._hang = {id: this._id('hang'), cast: 'wait', stay: true};
        }
        // Two minutes before: a look out of the bar, and back up. Not while it is quiet, nor over something else.
        if (this._level === Level.CALM && v.level === Level.HEADSUP && v.leftMs > 0 && !v.held && !this._note && !this._first && !this._upd)
            this._hang = {id: this._id('peek'), cast: 'hang', stay: false, until: v.now + TIMES.peekSec * 1000};
        else if (this._hang && !this._hang.stay && (v.now >= this._hang.until || v.level !== Level.HEADSUP))
            this._hang = null;
        this._level = v.level;
    }

    _card(kind, id, words, o) {
        return {kind, id: this._id(id), stage: this._ladderStage, cast: kind, title: words.title, sub: words.sub ?? null, buttons: [], ...o};
    }

    _up() {
        return {label: Copy.buttons.up, action: 'startBreak', style: 'go'};
    }

    // The snooze button, with a dot for each one allowed: used ones are hollow.
    _snooze(v, label) {
        return v.canSnooze ? [{label, name: Copy.buttons.snoozeName(v.cfg.snoozeMin, v.snoozesLeft), action: 'snooze', style: 'soft',
            dots: {left: v.snoozesLeft, total: v.snoozesAllowed}}] : [];
    }

    _fuse(v, seconds, colour) {
        return {from: v.now + 1000, until: v.now + (seconds + 1) * 1000, colour};
    }

    _due(v) {
        const c = Copy.pick(v.debt ? Copy.owed : Copy.due, this._round);
        return this._card(v.debt ? 'owed' : 'due', 'due', {title: c.title, sub: Copy.fill(c.sub, v.cfg)},
            {buttons: [this._up(), ...this._snooze(v, Copy.buttons.snooze(v.cfg.snoozeMin))], fuse: this._fuse(v, TIMES.dueSec, 'pasta')});
    }

    _late(v) {
        const c = Copy.pick(Copy.late, this._round), gentle = v.cfg.strictness === 'gentle';
        return this._card('late', 'late', {title: c.title, sub: c.home?.[this.caps.home] ?? c.sub}, {
            tone: 'pasta', buttons: [this._up(), ...this._snooze(v, (v.snoozesLeft === 1 ? Copy.buttons.lastSnooze : Copy.buttons.snooze)(v.cfg.snoozeMin))],
            link: {label: Copy.buttons.skip, action: 'skip'},
            // Gentle: the second card is the last one, and it folds like the first
            fuse: gentle ? this._fuse(v, TIMES.dueSec, 'tomato') : null,
        });
    }

    _final() {
        return this._card('final', 'final', Copy.pick(Copy.final, this._round), {buttons: [this._up()], link: {label: Copy.buttons.skipIt, action: 'skip'}});
    }

    _warning(v) {
        const until = v.now + v.takeoverInMs;
        return this._card('warning', 'warning', Copy.warning, {
            buttons: [{label: Copy.buttons.now, action: 'startBreak', style: 'go'},
                ...v.canHold ? [{label: Copy.buttons.call, action: 'hold', arg: TIMES.callMin, style: 'soft'}] : []],
            fuse: {from: until - TIMES.warnSec * 1000, until, colour: 'tomato'},
        });
    }

    // ---- prayer times. What is up and how far it has gone is core/prayers.js; this is only what it says.

    // 'Asr', or 'العصر' for who prefers that.
    _name(key) {
        const [en, ar] = Copy.prayer.names[key];
        return this.settings['prayer-names'] === 'ar' ? ar : en;
    }

    // For a line with a time in it. The mark after the Arabic keeps what follows on its right.
    _names(key) {
        const [en, ar] = Copy.prayer.names[key];
        return this.settings['prayer-names'] === 'both' || !this.settings['prayer-names'] ? [en, `${ar}\u200e`] : [this._name(key)];
    }

    _prayCard(v) {
        const c = v.prayer?.card;
        if (!c || v.mode !== 'work')
            return this._pray = null;
        const P = Copy.prayer, p = this._name(c.name), put = (t, at) => t.map(x => x.replace('{p}', p).replace('{t}', at));
        const words = c.last ? put(P.ends, clockIn(v.prayer.place.tz, c.end)) : c.late ? put(P.began, c.clock) : put(P.time, c.clock);
        const stage = `pray-${c.id}-${c.turn}`, big = c.level >= 2;
        this._pray = {
            kind: big ? 'praybig' : 'pray', id: `${stage}-${c.level}${c.last ? '-last' : ''}`, stage, level: c.level, cast: 'pray-still', tone: 'lilac',
            kicker: [...this._names(c.name), c.clock].join(' · '), title: words, sub: null, every: big,
            buttons: [{label: P.going, action: 'prayGo', style: 'lilac'}, ...c.canLater ? [{label: P.later, action: 'prayLater', style: 'soft'}] : []],
            link: {label: P.dismiss, name: P.dismissName, action: 'prayDismiss'},
        };
        return this._pray;
    }

    // The last step: the whole screen, calm, until it is answered. The break screen's window, without a break in it.
    _prayStage(c) {
        return {
            id: c.stage, forced: true, prayer: true, light: 'lilac', clock: '', tease: null, companion: Copy.stage.companion,
            step: {id: c.id, title: c.title, sub: c.kicker, cast: 'pray-still', ring: null, seconds: 0, colour: 'lilac', clock: null},
            dock: [...c.buttons.map(b => ({id: b.action, label: b.label, action: b.action, style: b.style})),
                {id: 'prayDismiss', label: c.link.label, name: c.link.name, action: 'prayDismiss', style: 'soft'}],
            esc: {text: '', holdMs: 0},
        };
    }

    // One quiet line on the break screen when a prayer is near or has begun.
    _prayLine(v) {
        const P = v.prayer, B = Copy.prayer.onBreak;
        if (P?.now && v.now - P.now.at < PRAYER_TIMES.clearMin * 60000)
            return B.began.replace('{p}', this._name(P.now.name)).replace('{t}', P.now.clock);
        return P?.soon ? B.soon.replace('{p}', this._name(P.next.name)).replace('{n}', Copy.mins(ceilMin(P.next.inMs))) : null;
    }

    // The chip while a prayer is near or waits. null: nothing to say.
    _prayChip(v) {
        const P = v.prayer, C = Copy.prayer.chip;
        if (!P?.ready || v.mode !== 'work')
            return null;
        const say = (tone, cast, text, about, o) => ({tone, cast, text, line: null, tally: false, about: `${this._name(about.name)}, ${about.clock}`, ...o});
        if (P.wave)
            return say('pray', 'pray-wait', C.at(this._name(P.open.name), P.open.clock), P.open, {wave: P.wave});
        if (P.open)
            return say(P.card ? 'pray' : 'prayNear', 'pray-wait', P.card ? this._name(P.open.name) : C.at(this._name(P.open.name), P.open.clock), P.open);
        if (this.settings['prayer-bar'] === 'never' || v.level >= Level.NUDGE)
            return null;
        if (P.soon)
            return say('prayNear', 'pray-soon', C.left(this._name(P.next.name), ceilMin(P.next.inMs)), P.next);
        return null;
    }

    _firstPanel() {
        const f = this._first, base = {id: `${f.stage}-${f.step}${f.step === 'hello' && this.who === 'sister' ? '-her' : ''}`, stage: f.stage, sub: null};
        if (f.step === 'hello') {
            return {...base, kind: 'hello', cast: 'intro', title: Copy.hello.title, sub: Copy.hello.sub.replace('{here}', Copy.home[this.caps.home]),
                buttons: [{label: Copy.hello.go, action: 'firstNext', style: 'go'}], link: {label: Copy.hello.other, action: 'firstWho'}};
        }
        const P = Copy.prayer;
        if (f.step === 'city') {
            return {...base, kind: 'city', cast: 'watch', title: P.cityTitle, sub: P.citySub,
                choices: // the ones whose name fits its button; the others are one search away
                    (this.cities ?? []).map((c, i) => ({key: c.name, label: c.name, action: 'firstCity', arg: i})).filter(c => c.label.length <= 12).slice(0, 4),
                buttons: [{label: P.other, action: 'openPrayer', style: 'soft'}], link: {label: P.notForMe, action: 'firstNoPrayer'}};
        }
        if (f.step === 'times') {
            const c = prayerConfig(this.settings), day = dayIn(c.place.tz, this._now);
            const at = c.place && timesFor(c.place, day, c.opts);
            return {...base, kind: 'times', cast: 'pray-soon', tone: 'lilac', title: P.today(c.place.name), sub: this._method(c),
                times: at && Object.entries(at).map(([k, ms]) => ({key: k, label: this._name(k), value: clockIn(c.place.tz, ms)})),
                buttons: [{label: P.right, action: 'firstEnd', style: 'lilac'}], link: {label: P.adjust, action: 'openPrayer'}};
        }
        return {...base, kind: 'watch', cast: 'watch', title: Copy.watch.title,
            tiles: WATCH.map(t => ({...t, on: this._watches(t.key), action: 'firstToggle', arg: t.key})),
            buttons: [{label: Copy.watch.go, action: 'firstDone', style: 'go'}]};
    }

    // Whose tables the times follow.
    _method(c) {
        return METHODS[c.opts.method === 'auto' ? methodFor(c.place.country) : c.opts.method].name;
    }

    // ---- the picture

    // Returns everything to draw now. Sounds asked for since the last picture come once, in `sounds`.
    picture(app) {
        const v = app.view();
        const day = app.day();
        if (this._wigglePending) {
            this._wigglePending = false;
            this._wiggleAt = v.now;
        }
        this._startedAt ??= v.now;
        this._now = v.now;
        this._ladder(v);
        const pray = this._prayCard(v), screen = pray?.level === 3 ? pray : null;
        if (pray)
            this._note = null;
        if (this._note && v.now >= this._note.until)
            this._note = null;
        if (this._first && (v.now >= this._first.until || v.mode !== 'work'))
            this._first = null;
        this._update(v);
        this._askCity(app, v);

        const sounds = this._sounds;
        this._sounds = [];
        const last = this._shown >= Level.PRESSURE;
        return words({
            now: v.now,
            bar: this._bar(v, day),
            menu: this._menu(app, v, day),
            panel: screen ? null : this._panel(v),
            hang: this._hang && {...this._hang},
            dim: last,
            grey: last && this.caps.grey === 'setting' && !!this.settings.grayscale,
            take: this._take && v.mode === 'break' ? this._stage(v, day) : screen && this._prayStage(screen),
            sounds,
        }, this.who);
    }

    // Who is here: 'noodle' or 'sister'. Every word of a picture is about them.
    get who() {
        return whoOf(this.settings.look);
    }

    // The panel on screen, or null: {kind, id, stage, cast, title, sub, buttons, ...}. Its shape is panels.js
    // PANELS[kind]. A new id with the same stage is the same panel: it grows, or its words turn. A new stage pours
    // out afresh.
    _panel(v) {
        const p = this._ladderCard ?? this._pray ?? (this._first ? this._firstPanel() : this._note ?? (this._upd ? this._updatePanel() : null));
        if (!p)
            return null;
        const shape = sizeOf(p.kind);
        const out = {tone: null, kicker: null, link: null, tiles: null, choices: null, times: null, notes: null, fuse: null, big: null, ...p,
            calm: !!shape.calm, every: !!shape.every && (p.level > 1 || v.cfg.strictness !== 'gentle'), middle: shape.place === 'middle'};
        if (p.kind === 'warning')
            out.big = `${Math.max(1, Math.ceil((p.fuse.until - v.now) / 1000))}`;
        if (p.fuse?.until) {
            // how much of the line is left now, and the whole seconds, for who wants no moving line
            const f = p.fuse, share = Math.max(0, Math.min(1, (f.until - v.now) / (f.until - f.from)));
            out.fuse = {...f, share, seconds: Math.min(Math.round((f.until - f.from) / 1000), Math.ceil((f.until - v.now) / 1000))};
        }
        return out;
    }

    _bar(v, day) {
        let s = barState(v, {number: !!this.settings['bar-number']});
        const calm = s.tone === 'rest' && !v.held;
        let click = null;
        if (v.mode === 'work' && !v.paused && this._drankUntil > v.now && (calm || s.tone === 'soon'))
            s = {...s, tone: 'eye', cast: 'pleased', text: Copy.bar.glasses(day.water, day.waterGoal), line: null};
        else if (calm && this._eyeUntil > v.now)
            s = {...s, tone: 'eye', cast: 'eye', text: `${Math.ceil((this._eyeUntil - v.now) / 1000)}`, line: null};
        else if (calm && v.waterAsk) {
            s = {...s, tone: 'water', text: Copy.bar.water, line: null};
            click = 'water';
        }
        const pr = v.prayer, next = pr?.next, chip = this._prayChip(v);
        if (chip) {
            s = chip;
            click = null;
        } else if (this.settings['prayer-bar'] === 'always' && next && !pr.paused && s.tone === 'rest' && !s.text) {
            s = {...s, text: Copy.prayer.chip.at(this._name(next.name), next.clock), line: null};
        }
        const wiggling = this._wiggleAt > 0 && v.now - this._wiggleAt < TIMES.wiggleHoldMs;
        const h = headline(v);
        const newer = !!this.updates?.waiting();
        return {
            ...s,
            cast: wiggling ? 'straighten' : s.cast,
            // one dot: a break that waits, else a newer version (not on a prayer's chip)
            dot: s.tally ? 'pasta' : newer && !chip ? 'mint' : null,
            click, // what a click does instead of opening the menu: 'water' counts the glass he asked for
            wiggle: this._wiggleAt, // a new number starts the posture wiggle
            wiggling,
            wave: s.wave ?? 0, // a new number: a small wave, and the name of the prayer (core/wave.js)
            spoken: click ? `Fasla. ${Copy.menu.plusOneName}` : s.about ? `Fasla. ${s.about}` : Copy.bar.spoken(h.big, h.line),
            tooltip: s.about ? `Fasla · ${s.about}` : Copy.bar.tooltip(h.big, h.line),
        };
    }

    // ---- the menu: what is next, one button, and a second page

    _menu(app, v, day) {
        const M = Copy.menu, h = headline(v), s = barState(v);
        if (this._page === 'prayer' && !v.prayer?.ready)
            this._page = 'main';
        const working = v.mode === 'work' && !v.paused;
        const due = working && v.moveEnabled && v.leftMs <= 0 && !v.heldDue;
        const offer = this.updates?.waiting();

        // the road ahead, nearest first
        const road = [];
        if (working && v.moveEnabled && !due)
            road.push({id: 'up', icon: 'stand', colour: 'pasta', title: M.up, value: v.heldDue ? M.now : M.min(ceilMin(v.leftMs)), at: v.heldDue ? 0 : v.leftMs});
        if (working && v.cfg.eyeEnabled) {
            const e = v.eyeInMs;
            road.push({id: 'eyes', icon: 'eye', colour: 'sky', title: M.eyes, value: e === null ? M.after : M.min(ceilMin(e)), at: e ?? Math.max(0, v.leftMs) + 1});
        }
        const P = v.prayer, W = Copy.prayer;
        const pray = P?.enabled && {id: 'pray', icon: 'pray', colour: 'lilac', action: 'page', arg: 'prayer'};
        if (P?.ready && !P.paused && (P.open ?? P.next))
            road.push({...pray, title: this._name((P.open ?? P.next).name), value: P.open ? W.now : P.next.clock, at: P.open ? 0 : P.next.inMs});
        road.sort((a, b) => a.at - b.at);
        if (P?.ready && P.paused)
            road.push({...pray, title: W.row, value: W.pausedRow});
        else if (P?.enabled && !P.ready)
            road.push({...pray, title: W.row, value: W.choose, action: 'openPrayer', arg: null});
        if (v.cfg.waterEnabled && !v.paused)
            road.push({id: 'water', icon: 'water', colour: 'sky', title: M.water, value: M.of(day.water, day.waterGoal), button: {label: M.plusOne, name: M.plusOneName, action: 'water'}});
        if (offer)
            road.push({id: 'update', icon: 'up', colour: 'mint', title: Copy.updates.row, value: offer.version, action: 'updateShow'});

        const quick = [];
        if (due) {
            quick.push(...this._snooze(v, M.snooze(v.cfg.snoozeMin)).map(b => ({...b, id: 'snooze', icon: null})));
            quick.push({id: 'skip', label: M.skip, action: 'skip'});
        } else if (working) {
            if (v.holdLeftMs > 0)
                quick.push({id: 'release', icon: 'call', label: M.callOver, action: 'releaseHold'});
            else if (v.moveEnabled || v.cfg.eyeEnabled)
                quick.push({id: 'call', icon: 'call', label: M.call, action: 'hold', arg: TIMES.callMin, enabled: v.canHold});
            quick.push({id: 'done', icon: 'moon', label: M.done, action: 'pause'});
        }
        return {
            page: this._page,
            cast: v.paused ? 'paused' : s.cast,
            big: h.big, line: h.line,
            rows: road.map(({at: _at, ...r}, i) => ({button: null, action: null, ...r, first: i === 0})),
            go: v.paused ? {label: M.back, action: 'resume'} : working && v.moveEnabled ? {label: due ? M.goDue : M.go, action: 'startBreak'} : null,
            quick: quick.map(b => ({icon: null, dots: null, enabled: true, name: b.label, ...b})),
            foot: [
                {id: 'today', icon: 'stats', label: M.today, name: M.today, action: 'page', arg: 'today'},
                {id: 'look', icon: 'look', label: M.look, name: M.lookName, action: 'openLook'},
                {id: 'settings', icon: 'gear', label: M.settings, name: M.settings, action: 'openSettings'},
            ],
            today: this._page === 'today' ? todayPage(app, v, day) : null,
            prayer: this._page === 'prayer' ? this._prayerPage(v) : null,
        };
    }

    // The prayer page of the menu: today in the city it is for, and the pause.
    _prayerPage(v) {
        const P = v.prayer, W = Copy.prayer, cfg = prayerConfig(this.settings);
        const head = P.paused ? [W.pausedBig, W.pausedLine.replace('{d}', W.days[weekday(dayIn(P.place.tz, P.pausedUntil + 60 * 60000))])]
            : P.open ? [this._name(P.open.name), W.nowLine.replace('{t}', P.open.clock)]
                : P.next ? [this._name(P.next.name), W.next.replace('{n}', fmtDuration(Math.max(60000, P.next.inMs)))] : [W.row, ''];
        // the city's clock is not the computer's: say whose time this is
        const away = offsetIn(P.place.tz, v.now) !== -new Date(v.now).getTimezoneOffset();
        return {
            big: head[0], line: head[1], cast: P.paused ? 'pray-wait' : 'pray-soon',
            rows: P.today.map(t => ({key: t.key, names: this._names(t.name), clock: t.clock, now: P.now?.id === `${t.key}@${P.day}`, next: t.next && !P.open, dim: t.past && P.now?.id !== `${t.key}@${P.day}` || !t.on, small: t.key === 'sunrise'})),
            place: {id: 'place', icon: 'pin', label: away ? W.cityTime(P.place.name) : P.place.name, sub: away ? '' : this._method(cfg), action: 'openPrayer'},
            pauseTitle: P.paused ? null : W.pauseTitle,
            pause: P.paused ? [{id: 'resume', label: W.resume, action: 'prayResume', style: 'lilac'}]
                : W.pauses.map(([label, days]) => ({id: `pause${days}`, label, name: `${W.pauseTitle}: ${label}`, action: 'prayPause', arg: days, style: 'soft'})),
            back: {label: Copy.menu.backTo, action: 'page', arg: 'main'},
            settings: {label: Copy.menu.settings, action: 'openPrayer'},
        };
    }

    // The menu opens on its first page every time.
    menuOpened() {
        this._page = 'main';
    }

    // ---- the break screen

    // "3 days in a row", when this break is the one that makes today count. day: before it is logged.
    _streakLine(day) {
        const kept = n => n >= .8;
        return !(day.pct !== null && kept(day.pct)) && kept((day.taken + 1) / (day.total + 1)) ? Copy.streakGrew(day.streak + 1) : null;
    }

    // On to the next stretch: the time that was left of this one is skipped.
    _next(v) {
        const t = this._take;
        if (!t || v.mode !== 'break')
            return;
        const plan = stretchPlan(v.breakTotalMs / 1000), c = stepAt(plan, this._elapsed(v));
        if (c.i < plan.length - 1)
            t.skipped += c.end - this._elapsed(v);
    }

    // Seconds into the stretches: the break's own time, plus what was skipped of them.
    _elapsed(v) {
        return (v.breakTotalMs - v.breakLeftMs) / 1000 + this._take.skipped;
    }

    _stage(v, day) {
        const t = this._take, S = Copy.stage;
        const total = v.breakTotalMs / 1000;
        const plan = stretchPlan(total);
        const c = stepAt(plan, this._elapsed(v));
        const half = v.breakLeftMs <= v.breakTotalMs / 2;
        const ending = v.breakLeftMs <= TIMES.endSec * 1000;
        const s = plan[c.i], walking = !!s.walk;
        const step = ending
            ? {id: 'end', title: S.end.title, sub: this._streakLine(day) ?? S.end.sub, cast: 'done', ring: 1, colour: 'mint', clock: null}
            : {id: `step-${c.i}`, title: s.title, sub: walking && total >= 360 && half ? Copy.walk.water : s.sub, cast: s.cast,
                ring: Math.min(1, c.into / (c.end - c.start)), seconds: c.end - c.start, colour: walking ? 'sky' : 'mint',
                // on the walk nobody is near the screen: the time left is the big thing then
                clock: walking ? mmss(v.breakLeftMs) : null};
        const dock = ending ? [] : [
            ...c.i < plan.length - 1 ? [{id: 'next', label: S.next, action: 'nextStretch'}] : [],
            {id: 'water', label: S.water, action: 'water', value: Copy.menu.of(day.water, day.waterGoal)},
            ...v.canFold ? [{id: 'meeting', label: S.meeting, action: 'meeting'}] : [],
            ...v.canLeave ? [{id: 'leave', label: half ? S.finish : S.leave, action: 'leaveBreak', holdMs: TIMES.escHoldMs, name: S.escName}] : [],
        ];
        return {
            id: t.id, forced: t.forced, step, dock,
            light: 'pasta', prayer: false,
            // small, at the top
            clock: [ending || walking ? null : mmss(v.breakLeftMs), ending ? null : this._prayLine(v)].filter(Boolean).join('  ·  '),
            esc: v.canLeave && !ending ? {text: S.esc, holdMs: TIMES.escHoldMs} : {text: ending ? '' : S.locked, holdMs: 0},
            tease: ending ? null : t.tease,
            companion: S.companion,
        };
    }
}

// The first run's switches.
const WATCH = [
    {key: 'move-enabled', icon: 'stand', label: 'Breaks', colour: 'pasta'},
    {key: 'eye-enabled', icon: 'eye', label: 'Eyes', colour: 'sky'},
    {key: 'water-enabled', icon: 'water', label: 'Water', colour: 'sky'},
    {key: 'prayer-enabled', icon: 'pray', label: 'Prayer', colour: 'lilac'},
];

// ---- the stretches of a break this many seconds long
//
// One or two minutes: three stretches that fill it. Longer: all five, then a walk for the rest.
export function stretchPlan(total) {
    if (total < 170) {
        const three = Copy.stretches.slice(0, 3), sum = three.reduce((a, s) => a + s.sec, 0);
        return three.map(s => ({...s, sec: s.sec / sum * total}));
    }
    const used = Copy.stretches.reduce((a, s) => a + s.sec, 0);
    return [...Copy.stretches, {...Copy.walk, walk: true, sec: Math.max(0, total - used)}];
}

function stepAt(plan, elapsed) {
    let start = 0;
    for (let i = 0; i < plan.length; i++) {
        const end = start + plan[i].sec;
        if (elapsed < end || i === plan.length - 1)
            return {i, start, end: Math.max(end, start + 1), into: Math.max(0, elapsed - start)};
        start = end;
    }
    return null;
}

// ---- the Today page: the day as sitting hills, and the week as seven circles

function todayPage(app, v, day) {
    const T = Copy.today, M = Copy.menu;
    const open = v.mode === 'work' && !v.paused ? {start: app.engine.sitStart, end: v.now, open: true} : null;
    const h = hills(app.store.day(v.now), open, v.now);
    return {
        big: T.big(day.taken), line: T.line, cast: 'pleased',
        from: h.start === null ? null : h.start, now: T.now,
        hills: h.hills.map(x => ({...x, label: x.longest && x.ms >= OUCH_MIN * 60000 ? T.ouch(fmtDuration(x.ms, true)) : x.longest && x.ms >= 60000 ? fmtDuration(x.ms, true) : null,
            hot: x.longest && x.ms >= OUCH_MIN * 60000})),
        week: lastDays(app.store.days, v.now).map(d => ({
            day: d.key === dayKey(v.now) ? 'Now' : T.names[d.date.getDay()], n: d.taken, met: d.pct !== null && d.pct >= .8, empty: d.total === 0})),
        back: {label: M.backTo, action: 'page', arg: 'main'},
        history: {label: M.history, action: 'openStats'},
    };
}

// ---- the prayer page of a settings window: what today looks like with the settings as they are. null without a city.

export function prayerToday(settings, now) {
    const c = prayerConfig(settings);
    if (!c.place)
        return null;
    const at = timesFor(c.place, dayIn(c.place.tz, now), c.opts), names = Copy.prayer.names, ar = settings['prayer-names'] === 'ar' ? 1 : 0;
    return {
        title: Copy.prayer.today(c.place.name), method: METHODS[c.opts.method === 'auto' ? methodFor(c.place.country) : c.opts.method].name, high: isHigh(c.place),
        times: at ? Object.entries(at).map(([k, ms]) => ({key: k, name: names[k][ar], clock: clockIn(c.place.tz, ms)})) : [],
    };
}

// ---- the history window

// Its headline and tiles. sum is summarize() of today, open the running stretch, who is here (core/who.js).
export function statsHead({sum, sits, firstDay, streak: run, waterGoal, clock, who = 'noodle'}) {
    const S = Copy.stats;
    const ms = sum.longestSitMs;
    const cast = ms > 120 * 60000 ? 'sit-melt' : ms > 90 * 60000 ? 'sit-late' : ms > 55 * 60000 ? 'sit-slump' : 'sit-fresh';
    let when = null, quip;
    if (ms >= 60000) {
        const long = sits.reduce((a, s) => s.end - s.start > a.end - a.start ? s : a);
        when = long.open ? S.stillGoing(clock(long.start)) : S.fromTo(clock(long.start), clock(long.end));
        quip = Copy.verdict(ms);
    } else {
        quip = firstDay ? S.firstDay : S.quietToday;
    }
    return {
        cast, kicker: S.kicker, big: fmtDuration(ms), when, quip: words(quip, who),
        tiles: [
            {big: sum.total ? S.of(sum.taken, sum.total) : S.noneYet, cap: S.moves},
            {big: S.days(run), cap: S.streak},
            {big: `${sum.skipped}`, cap: S.skipped},
            {big: S.of(sum.water, waterGoal), cap: S.water},
        ],
    };
}
