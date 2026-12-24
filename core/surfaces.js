// What every surface shows, decided once for every platform: Noodle's home (top bar, pill or menu bar item), the
// menu, the one panel (a break is due, you ignored it, the last call, eyes, a new version, hello), the break screen,
// the sounds, and when each one comes and goes.
//
// A platform makes one Surfaces, feeds it the App's events and the user's actions, and on every update draws what
// picture() returns. Nothing here touches a screen or reads a clock: time is the App's clock, so a test can move it.
// The contract is in core/README.md; the panel's sizes are in core/panels.js, its moves in core/moves.js.
import {Level} from './engine.js';
import * as Copy from './copy.js';
import {barState, ceilMin, headline, mmss} from './look.js';
import {sizeOf} from './panels.js';
import {dayKey, fmtDuration, hills, lastDays} from './stats.js';
import {quiet} from './updates.js';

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
        this._first = null;    // hello: {id, step: 'hello' | 'watch', on: {key: bool}, until}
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
            return this._actFirst(name, arg);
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
        case 'page': // the menu's own pages: 'main', 'today'
            this._page = arg === 'today' ? 'today' : 'main';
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
        return true;
    }

    _actFirst(name, arg) {
        const f = this._first;
        if (!f)
            return false;
        if (name === 'firstNext') {
            f.step = 'watch';
        } else if (name === 'firstToggle') {
            f.on[arg] = !this._watches(arg);
        } else {
            if (Object.keys(f.on).length)
                this.save?.({...f.on});
            this._first = null;
        }
        return true;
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
        this._note = this._take = this._upd = this._first = null;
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
        const ladder = this._ladderCard || this._take || this._first;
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

    _setNote(now, kind, title, sub, seconds, {fuse = null} = {}) {
        const id = this._id(kind);
        // a second more: the panel needs that long to open
        const from = now + 1000;
        this._note = {kind, id, stage: id, cast: kind, title, sub, buttons: [], until: from + seconds * 1000,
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

    _firstPanel() {
        const f = this._first, base = {id: `${f.stage}-${f.step}`, stage: f.stage, sub: null};
        if (f.step === 'hello') {
            return {...base, kind: 'hello', cast: 'intro', title: Copy.hello.title, sub: Copy.hello.sub.replace('{here}', Copy.home[this.caps.home]),
                buttons: [{label: Copy.hello.go, action: 'firstNext', style: 'go'}]};
        }
        return {...base, kind: 'watch', cast: 'watch', title: Copy.watch.title,
            tiles: WATCH.map(t => ({...t, on: this._watches(t.key), action: 'firstToggle', arg: t.key})),
            buttons: [{label: Copy.watch.go, action: 'firstDone', style: 'go'}]};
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
        this._ladder(v);
        if (this._note && v.now >= this._note.until)
            this._note = null;
        if (this._first && (v.now >= this._first.until || v.mode !== 'work'))
            this._first = null;
        this._update(v);

        const sounds = this._sounds;
        this._sounds = [];
        const last = this._shown >= Level.PRESSURE;
        return {
            now: v.now,
            bar: this._bar(v, day),
            menu: this._menu(app, v, day),
            panel: this._panel(v),
            hang: this._hang && {...this._hang},
            dim: last,
            grey: last && this.caps.grey === 'setting' && !!this.settings.grayscale,
            take: this._take && v.mode === 'break' ? this._stage(v, day) : null,
            sounds,
        };
    }

    // The panel on screen, or null: {kind, id, stage, cast, title, sub, buttons, ...}. Its shape is panels.js
    // PANELS[kind]. A new id with the same stage is the same panel: it grows, or its words turn. A new stage pours
    // out afresh.
    _panel(v) {
        const p = this._ladderCard ?? (this._first ? this._firstPanel() : this._note ?? (this._upd ? this._updatePanel() : null));
        if (!p)
            return null;
        const shape = sizeOf(p.kind);
        const out = {tone: null, kicker: null, link: null, tiles: null, notes: null, fuse: null, big: null, ...p,
            calm: !!shape.calm, every: !!shape.every && v.cfg.strictness !== 'gentle', middle: shape.place === 'middle'};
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
        const wiggling = this._wiggleAt > 0 && v.now - this._wiggleAt < TIMES.wiggleHoldMs;
        const h = headline(v);
        const newer = !!this.updates?.waiting();
        return {
            ...s,
            cast: wiggling ? 'straighten' : s.cast,
            // one dot: a break that waits, else a newer version
            dot: s.tally ? 'pasta' : newer ? 'mint' : null,
            click, // what a click does instead of opening the menu: 'water' counts the glass he asked for
            wiggle: this._wiggleAt, // a new number starts the posture wiggle
            wiggling,
            spoken: click ? `Fasla. ${Copy.menu.plusOneName}` : Copy.bar.spoken(h.big, h.line),
            tooltip: Copy.bar.tooltip(h.big, h.line),
        };
    }

    // ---- the menu: what is next, one button, and a second page

    _menu(app, v, day) {
        const M = Copy.menu, h = headline(v), s = barState(v);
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
        // prayer times slot in here: {id: 'pray', icon: 'pray', colour: 'lilac', title: the prayer, value: its time, at}
        road.sort((a, b) => a.at - b.at);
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
            clock: ending || walking ? '' : mmss(v.breakLeftMs), // small, at the top
            esc: v.canLeave && !ending ? {text: S.esc, holdMs: TIMES.escHoldMs} : {text: ending ? '' : S.locked, holdMs: 0},
            tease: ending ? null : t.tease,
            companion: S.companion,
        };
    }
}

// The first run's switches. (Prayer times will be a fourth.)
const WATCH = [
    {key: 'move-enabled', icon: 'stand', label: 'Breaks', colour: 'pasta'},
    {key: 'eye-enabled', icon: 'eye', label: 'Eyes', colour: 'sky'},
    {key: 'water-enabled', icon: 'water', label: 'Water', colour: 'sky'},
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

// ---- the history window

// Its headline and tiles. sum is summarize() of today, open the running stretch.
export function statsHead({sum, sits, firstDay, streak: run, waterGoal, clock}) {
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
        cast, kicker: S.kicker, big: fmtDuration(ms), when, quip,
        tiles: [
            {big: sum.total ? S.of(sum.taken, sum.total) : S.noneYet, cap: S.moves},
            {big: S.days(run), cap: S.streak},
            {big: `${sum.skipped}`, cap: S.skipped},
            {big: S.of(sum.water, waterGoal), cap: S.water},
        ],
    };
}
