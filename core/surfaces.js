// What every surface shows, decided once for every platform: Noodle's home (top bar, pill or menu
// bar item), the popover, the small card (nudge or toast), the alert (nag or pressure), the
// takeover, the sounds, and when each one appears and goes away.
//
// A platform makes one Surfaces, feeds it the App's events and the user's actions, and on every
// update draws what picture() returns. Nothing here touches a screen or reads a clock: time is
// the App's clock, so a test can move it. The contract is in core/README.md.
import {Level} from './engine.js';
import * as Copy from './copy.js';
import {barState, ceilMin, headline, mmss} from './look.js';
import {fmtDuration} from './stats.js';
import {quiet} from './updates.js';

// When things appear and go away, in seconds.
export const TIMES = {
    nudgeSec: 20,     // a nudge left alone this long goes away and counts as ignored
    toastSec: 5,      // a toast after a break, or the water goal
    saidSec: 4,       // a one-liner after an action
    introDelaySec: 3, // let the bar settle before he says hello
    introSec: 14,
    wiggleHoldMs: 1400, // he stands up straight for the posture wiggle this long
    escHoldMs: 3000,  // hold Esc this long to leave a break
    updateSec: 40,    // the update card left alone this long goes away, and comes back tomorrow
    updateFailedSec: 20,
    updatedSec: 15,   // "what's new", the first run after an update
};

// caps: what this platform can do and what it calls things.
//   home   'bar' (GNOME top bar), 'pill' (Windows), 'menubar' (macOS)
//   grey   'always' (the screen loses its colour at the pressure level), 'setting' (only with the
//          grayscale setting on), 'never'
//   update 'install' (the app can update itself: the desktop app) or 'notice' (he only says where to
//          get it: GNOME). Only matters once the platform sets `updates`.
export class Surfaces {
    constructor(caps = {}) {
        this.caps = {home: 'bar', grey: 'always', update: 'notice', ...caps};
        this.settings = {'feedback-toasts': true, sounds: true, grayscale: false};
        this._seq = 0;
        this._shown = 0;       // ladder level on screen
        this._dismissed = 0;   // ladder level the user let time out
        this._round = 0;       // which line of copy, moves on with every break
        this._nudge = null;
        this._alert = null;
        this._toast = null;
        this._take = null;
        this._eyeUntil = 0;
        this._wiggleAt = 0;
        this._sounds = [];
        // A platform that looks for new versions sets this to a core/updates.js Updates. Without one,
        // nothing about updates is ever shown.
        this.updates = null;
        this._upd = null;      // the update card: {id, phase: 'ask' | 'working' | 'failed', version, ...}
        this._breakEndAt = 0;
    }

    _id(kind) {
        return `${kind}-${++this._seq}`;
    }

    _sound(name) {
        if (this.settings.sounds)
            this._sounds.push(name);
    }

    // ---- what the App says. Call from app.connect((name, data) => ...), before drawing.

    event(name, data, app) {
        const v = app.view();
        switch (name) {
        case 'eye':
            this._eyeUntil = v.now + data.seconds * 1000;
            if (this._shown < Level.NAG) {
                const c = Copy.pick(Copy.eye, Math.floor(v.now / 60000));
                this._setToast(v.now, ['question', 'eye'], c.title, c.body, data.seconds, {countdown: true, hint: Copy.cards.eyeHint});
            }
            break;
        case 'posture':
            this._wigglePending = true; // starts with the next picture, which may come after a jump in time
            break;
        case 'break-start':
            this.hideLadder();
            this._toast = null; // an eye break toast has no business on top of the break
            this._take = {...data, id: this._id('take'), round: Math.floor(v.now / 60000), keys: 0, teaseIdx: 0, tease: null};
            if (data.forced)
                this._sound('dialog-warning'); // 'complete' is saved for the end of the break
            break;
        case 'fold':
            this._take = null;
            break;
        case 'break-end': {
            const seed = v.now / 1000;
            this._take = null;
            this.hideLadder();
            this._round++;
            this._breakEndAt = v.now;
            if (data.result === 'taken') {
                this._setToast(v.now, ['stretch', 'done'], Copy.pick(Copy.ended.taken, seed), null, TIMES.toastSec);
                this._sound('complete'); // you are standing somewhere else: tell your ears it is over
            } else if (data.result === 'skipped') {
                this._setToast(v.now, ['puddle', 'skipped'], Copy.pick(Copy.ended.skipped, seed), null, TIMES.toastSec);
            } else if (data.result === 'cancelled') {
                this._setToast(v.now, ['upright', 'cancelled'], Copy.pick(Copy.ended.cancelled, seed), null, TIMES.saidSec);
            }
            break;
        }
        case 'welcome-back':
            this._setToast(v.now, ['stretch', 'away'], Copy.ended.away[0], null, TIMES.toastSec);
            break;
        }
    }

    // ---- what the user did. Runs the action on the App and answers it, so a click never goes unanswered.

    act(app, name, arg) {
        if (name.startsWith('update'))
            return this._actUpdate(app.view(), name);
        const before = app.view();
        const water = app.day().water;
        switch (name) {
        case 'hold':
            app.hold(Number(arg) || 30);
            break;
        case 'startBreak': case 'snooze': case 'skip': case 'releaseHold': case 'leaveBreak':
        case 'pause': case 'resume': case 'water':
            app[name]();
            break;
        default:
            return false;
        }
        const v = app.view();
        const cfg = v.cfg;
        if (name === 'snooze' && v.snoozesLeft < before.snoozesLeft)
            this._said(v.now, ['slump', 'snoozed'], Copy.said.snoozed(cfg.snoozeMin));
        else if (name === 'hold' && v.holdLeftMs > 0)
            this._said(v.now, ['held', 'held'], Copy.said.held(Number(arg) || 30));
        else if (name === 'releaseHold')
            this._said(v.now, ['upright', 'released'], Copy.said.released);
        else if (name === 'pause' && v.paused)
            this._said(v.now, ['puddle', 'paused'], Copy.said.paused, Copy.said.pausedBody);
        else if (name === 'resume')
            this._said(v.now, ['upright', 'released'], Copy.said.resumed);
        else if (name === 'water') {
            const day = app.day();
            if (water < day.waterGoal && day.water >= day.waterGoal && v.mode === 'work')
                this._setToast(v.now, ['stretch', 'water'], Copy.said.waterGoal(day.water), null, TIMES.toastSec);
        }
        return true;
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

    // The first hello, once after install. True if he said it (the platform then remembers that).
    intro(app) {
        const v = app.view();
        if (v.mode !== 'work')
            return false;
        const body = Copy.fill(Copy.intro.body, v.cfg).replace('{here}', Copy.home[this.caps.home]);
        this._setToast(v.now, ['upright', 'intro'], Copy.intro.title, body, TIMES.introSec);
        return true;
    }

    clearToast() {
        this._toast = null;
    }

    // ---- a new version (core/updates.js decides, this shows). The platform does the real work: when
    // act(app, 'updateNow') returns true it installs (caps.update 'install') or opens the release page.

    _actUpdate(v, name) {
        const offer = this.updates?.waiting();
        switch (name) {
        case 'updateShow': // from the popover row: now, whatever the moment, short of a break
            if (!offer || this._take || this._upd?.phase === 'working')
                return false;
            this._toast = null;
            this._upd = {id: this._id('update'), phase: 'ask', version: offer.version, byUser: true, until: v.now + TIMES.updateSec * 1000};
            this.updates.asked(v.now);
            return true;
        case 'updateLater':
            if (this._upd?.phase !== 'working')
                this._upd = null;
            return true;
        case 'updateSkip':
            if (this._upd?.phase === 'working')
                return false;
            this.updates?.skip();
            this._upd = null;
            return true;
        case 'updateNow':
            if (!offer || this._upd?.phase === 'working')
                return false;
            this._upd = this.caps.update === 'install'
                ? {id: this._id('update'), phase: 'working', version: offer.version, progress: null} : null;
            return true;
        }
        return false;
    }

    // The download moves on. Bytes so far, and the total if the server said.
    updateProgress(done, total) {
        if (this._upd?.phase === 'working')
            this._upd.progress = Copy.updates.progress(done, total);
    }

    // The install did not happen. One plain card; he carries on as he was.
    updateFailed(app) {
        const v = app.view();
        this._upd = {id: this._id('update'), phase: 'failed', version: this._upd?.version ?? this.updates?.offer?.version ?? '',
            until: v.now + TIMES.updateFailedSec * 1000};
    }

    // Moved on by every picture, after the ladder: the update card has the lowest priority of all.
    _update(v) {
        const u = this.updates;
        if (!u)
            return;
        const offer = u.waiting();
        const busy = this._nudge || this._toast || this._alert || this._take;
        // the first run after an update: he says so once, as a note that leaves by itself
        if (u.updated && !busy && !this._upd && v.mode === 'work' && v.now - u.startedAt >= TIMES.introDelaySec * 1000) {
            const n = u.takeUpdated();
            this._setToast(v.now, ['stretch', 'done'], Copy.updates.updatedTitle, n.notes.join('\n') || null, TIMES.updatedSec,
                {hint: Copy.updates.updatedHint(n.from, n.to)});
            return;
        }
        const c = this._upd;
        if (c?.phase === 'ask') {
            // gone when its time is up, when a break or its nudge comes, and (unless the user asked for it)
            // the moment anything else wants the spot or it stops being quiet
            if (!offer || v.now >= c.until || this._nudge || v.mode !== 'work' || (!c.byUser && (this._toast || this._alert || !quiet(v))))
                this._upd = null;
        } else if (c?.phase === 'failed' && v.now >= c.until) {
            this._upd = null;
        }
        if (!this._upd && !busy && u.mayAsk(v, this._breakEndAt)) {
            this._upd = {id: this._id('update'), phase: 'ask', version: offer.version, byUser: false, until: v.now + TIMES.updateSec * 1000};
            u.asked(v.now);
        }
    }

    _updateCard() {
        const c = this._upd, U = Copy.updates, can = this.caps.update;
        const card = {kind: 'update', id: c.id, phase: c.phase, pose: 'peek', cast: c.phase === 'ask' ? 'due' : 'owed',
            notes: [], buttons: [], foot: null, progress: null};
        if (c.phase === 'working') {
            return {...card, kicker: U.workingKicker(c.version), title: U.workingTitle, body: U.workingBody, progress: c.progress ?? ''};
        }
        if (c.phase === 'failed') {
            return {...card, kicker: U.failedKicker, title: U.failedTitle, body: U.failedBody, buttons: [
                {label: U.retry, action: 'updateNow', style: 'go'}, {label: U.later, action: 'updateLater', style: 'ghost'}]};
        }
        return {...card, kicker: U.kicker(c.version), title: U.title[can], body: U.body[can], notes: this.updates.offer?.notes ?? [],
            buttons: [{label: U.go[can], action: 'updateNow', style: 'go'}, {label: U.later, action: 'updateLater', style: 'ghost'}],
            foot: {label: U.skip, action: 'updateSkip'}};
    }

    // Everything off the screen, as after a fresh start.
    reset() {
        this.hideLadder();
        this._toast = null;
        this._take = null;
        this._upd = null;
    }

    hideLadder() {
        this._shown = 0;
        this._nudge = null;
        this._alert = null;
    }

    _said(now, who, title, body = null) {
        if (this.settings['feedback-toasts'])
            this._setToast(now, who, title, body, TIMES.saidSec);
    }

    // who: [the old pose, the cast key] (core/cast.js)
    _setToast(now, [pose, cast], title, body, seconds, {countdown = false, hint = null} = {}) {
        this._toast = {kind: 'toast', id: this._id('toast'), pose, cast, title, body, hint, countdown, seconds,
            until: now + (seconds + 1) * 1000};
    }

    // ---- the ladder, moved on by every picture

    _ladder(v, day, screens) {
        let want = 0;
        if (v.mode === 'work' && !v.paused && !v.heldDue && !v.away && v.level >= Level.NUDGE)
            want = v.level;
        if (want === 0)
            this._dismissed = 0;
        if (want === this._dismissed)
            want = 0;

        if (want !== this._shown) {
            this.hideLadder();
            if (want)
                this._toast = null;
            this._shown = want;
            if (want === Level.NUDGE) {
                this._nudge = this._nudgeCard(v);
            } else if (want === Level.NAG) {
                this._alert = this._nagCard(v, screens);
                this._sound('dialog-warning');
            } else if (want === Level.PRESSURE) {
                this._alert = this._pressureCard(v, day);
                this._sound('dialog-warning');
            }
        }
        // Left alone for 20 seconds, the nudge goes away and counts as ignored.
        if (this._shown === Level.NUDGE && v.now >= this._nudge.until) {
            this._dismissed = Level.NUDGE;
            this.hideLadder();
        }
    }

    _go(v) {
        return {label: Copy.cards.start(v.cfg.moveMin), action: 'startBreak', style: 'go'};
    }

    _nudgeCard(v) {
        const c = Copy.pick(v.debt ? Copy.owe : Copy.nudge, this._round);
        const buttons = [this._go(v)];
        if (v.canSnooze)
            buttons.push({label: Copy.cards.snoozeBtn(v.cfg.snoozeMin), action: 'snooze', style: 'ghost'});
        return {
            kind: 'nudge', id: this._id('nudge'), pose: 'peek', cast: v.debt ? 'owed' : 'due',
            kicker: v.debt ? Copy.cards.oweKicker : Copy.cards.nudgeKicker(v.cfg.moveEveryMin),
            title: c.title, body: Copy.fill(c.body, v.cfg), buttons,
            snoozesLeft: v.cfg.maxSnoozes > 0 ? Copy.cards.snoozesLeft(v.snoozesLeft) : null,
            seconds: TIMES.nudgeSec, until: v.now + TIMES.nudgeSec * 1000,
        };
    }

    _nagCard(v, screens) {
        const c = Copy.pick(Copy.nag, this._round);
        const buttons = [this._go(v)];
        if (v.canSnooze)
            buttons.push({label: Copy.cards.lastSnooze(v.cfg.snoozeMin), action: 'snooze', style: 'ghost'});
        buttons.push({label: Copy.cards.skip, action: 'skip', style: 'bad'});
        return {
            kind: 'nag', id: this._id('nag'), pose: 'knot', cast: 'late',
            kicker: Copy.cards.nagKicker(Math.max(1, Math.floor(v.overdueMs / 60000))),
            title: c.title, body: c.body, buttons,
            otherScreen: screens > 1 ? Copy.cards.otherScreen : null,
        };
    }

    _greying() {
        return this.caps.grey === 'always' || (this.caps.grey === 'setting' && !!this.settings.grayscale);
    }

    _pressureCard(v, day) {
        const c = Copy.pick(Copy.pressure, this._round);
        return {
            kind: 'pressure', id: this._id('pressure'), pose: 'drape', cast: 'pressure',
            kicker: Copy.cards.pressureKicker(Math.floor(v.overdueMs / 60000)),
            title: c.title, body: typeof c.body === 'string' ? c.body : c.body[this._greying() ? 'grey' : 'glow'],
            buttons: [this._go(v), {label: Copy.cards.skipCost(day.streak), action: 'skip', style: 'bad'}],
        };
    }

    // ---- the picture

    // screens: how many monitors there are (the nag mentions the others).
    // Returns everything to draw now. Sounds asked for since the last picture come once, in `sounds`.
    picture(app, {screens = 1} = {}) {
        const v = app.view();
        const day = app.day();
        if (this._wigglePending) {
            this._wigglePending = false;
            this._wiggleAt = v.now;
        }
        this._ladder(v, day, screens);
        if (this._toast && v.now >= this._toast.until)
            this._toast = null;
        if (!this._shown && this._alert)
            this._alert = null;
        this._update(v);

        const sounds = this._sounds;
        this._sounds = [];
        const alert = this._alert && {...this._alert};
        if (alert?.kind === 'pressure')
            alert.counter = v.takeoverInMs === undefined ? Copy.cards.noTakeover : Copy.cards.takeoverIn(mmss(v.takeoverInMs));
        return {
            now: v.now,
            bar: this._bar(v),
            popover: this._popover(v, day),
            card: this._card(v),
            alert,
            glow: alert?.kind === 'pressure',
            grey: alert?.kind === 'pressure' && this._greying(),
            takeover: this._take && v.mode === 'break' ? this._takeover(v, day) : null,
            sounds,
        };
    }

    _card(v) {
        if (this._nudge) {
            const left = Math.max(0, Math.ceil((this._nudge.until - v.now) / 1000));
            return {...this._nudge, letGo: Copy.cards.letGo(left)};
        }
        if (this._upd)
            return this._updateCard();
        if (!this._toast)
            return null;
        const t = this._toast;
        const left = Math.ceil((t.until - v.now) / 1000) - 1;
        return {...t, count: t.countdown ? left > 0 ? Copy.cards.count(left) : Copy.cards.countDone : null};
    }

    _bar(v) {
        const s = barState(v);
        const h = headline(v);
        const eyeLeft = v.mode === 'work' && !v.paused && s.cls === 'fresh' && this._eyeUntil > v.now
            ? Math.ceil((this._eyeUntil - v.now) / 1000) : 0;
        const wiggling = this._wiggleAt > 0 && v.now - this._wiggleAt < TIMES.wiggleHoldMs;
        const title = h.title.replace('\n', ' ');
        return {
            pose: wiggling ? 'upright' : s.pose,
            cast: wiggling ? 'straighten' : s.cast,
            text: eyeLeft ? Copy.bar.eyes(eyeLeft) : s.text,
            cls: eyeLeft ? 'eye' : v.ceiling ? 'warn' : s.cls,
            // a new id starts the posture wiggle
            wiggle: this._wiggleAt,
            wiggling,
            kicker: h.kicker,
            title: h.title,
            spoken: Copy.bar.spoken(title, h.kicker),
            tooltip: Copy.bar.tooltip(title),
            // a small dot on Noodle's home while a newer version waits
            dot: !!this.updates?.waiting(),
        };
    }

    _popover(v, day) {
        const P = Copy.pop;
        const s = barState(v);
        const h = headline(v);
        const c = v.cfg;
        const total = c.moveEveryMin + c.moveMin;
        const eyes = [];
        if (c.eyeEnabled) {
            for (let m = c.eyeEveryMin; m <= c.moveEveryMin - 1; m += c.eyeEveryMin)
                eyes.push(m / total);
        }
        const working = v.mode === 'work' && !v.paused;
        const due = working && v.leftMs <= 0 && !v.heldDue;
        const holding = v.holdLeftMs > 0;
        const canHold = !holding && v.canHold;
        return {
            pose: s.pose,
            cast: s.cast,
            kicker: h.kicker,
            title: h.title,
            quip: Copy.quipFor(s.quip, Math.floor(v.now / 600000)),
            // When a break is due, the hour bar and the three numbers step aside for Snooze and Skip,
            // so the menu does not grow.
            cycle: {
                visible: !v.paused && !due, progress: v.progress ?? 0, move: c.moveEveryMin / total, eyes,
                left: c.eyeEnabled ? P.eyesEvery(c.eyeEveryMin) : P.eyesOff, right: P.move(c.moveMin),
            },
            tilesVisible: !due,
            tiles: [
                {id: 'moves', big: day.total > 0 ? P.of(day.taken, day.total) : P.noneYet, cap: P.moves},
                {id: 'water', big: P.of(day.water, day.waterGoal), cap: P.glasses, button: {label: P.plusOne, name: P.plusOneName, action: 'water'}},
                {id: 'streak', big: P.days(day.streak), cap: P.streak},
            ],
            go: {visible: working, label: due ? P.goDue : P.go, action: 'startBreak'},
            rows: [
                {id: 'snooze', icon: 'snooze', visible: v.canSnooze, title: P.snooze(c.snoozeMin), hint: P.snoozesLeft(v.snoozesLeft), action: 'snooze'},
                {id: 'skip', icon: 'skip', visible: due && !v.snoozedUntil, title: P.skip, hint: P.skipHint, action: 'skip'},
                // The hold is once per cycle. Say so instead of making the row vanish.
                {id: 'hold', icon: 'hold', visible: working, dim: !holding && !v.canHold,
                    title: holding ? P.holding(ceilMin(v.holdLeftMs)) : v.canHold ? P.hold : P.holdUsed,
                    hint: !holding && !v.canHold ? P.holdUsedHint : '',
                    chips: [
                        {label: P.holdFor(30), name: P.holdForName(30), action: 'hold', arg: 30, visible: canHold},
                        {label: P.holdFor(60), name: P.holdForName(60), action: 'hold', arg: 60, visible: canHold},
                        {label: P.release, name: P.releaseName, action: 'releaseHold', visible: holding},
                    ]},
                {id: 'pause', icon: 'pause', visible: v.paused || v.canPause, title: v.paused ? P.resume : P.pause,
                    hint: v.paused ? P.resumeHint : P.pauseHint, action: v.paused ? 'resume' : 'pause'},
                // quiet, and only while a newer version waits: it brings the update card up
                {id: 'update', icon: 'update', visible: !!this.updates?.waiting(), title: Copy.updates.row(this.updates?.offer?.version ?? ''),
                    hint: Copy.updates.rowHint[this.caps.update], action: 'updateShow'},
            ],
            // Three buttons at the bottom. "Make him yours" opens the look screen once there is one; until then it
            // is shown, greyed (enabled: false), so the place is known.
            foot: [
                {id: 'stats', icon: 'stats', title: P.stats, name: P.statsName, enabled: true, action: 'openStats'},
                {id: 'look', icon: 'look', title: P.look, name: P.lookSoon, enabled: false, action: 'openLook'},
                {id: 'settings', icon: 'settings', title: P.settings, name: P.settings, enabled: true, action: 'openSettings'},
            ],
        };
    }

    _takeover(v, day) {
        const t = this._take;
        const T = Copy.takeover;
        const cfg = v.cfg;
        const done = 1 - v.breakLeftMs / v.breakTotalMs;

        // walk down the stretch list as the break goes on
        const elapsed = (v.breakTotalMs - v.breakLeftMs) / 1000;
        let acc = 0, current = Copy.stretches.length - 1;
        for (let i = 0; i < Copy.stretches.length; i++) {
            acc += Copy.stretches[i].sec;
            if (Copy.stretches[i].sec && elapsed < acc) {
                current = i;
                break;
            }
        }
        const lines = Copy.pick(Copy.stretchHeadline, t.round);
        return {
            id: t.id,
            forced: t.forced,
            kicker: t.forced ? T.forcedKicker(t.lateMin) : T.chosenKicker,
            hot: t.forced,
            title: t.forced ? T.forcedTitle : T.chosenTitle,
            shout: t.forced,
            sub: t.owed ? T.owedSub : t.forced ? T.forcedSub : T.chosenSub,
            clock: mmss(v.breakLeftMs),
            clockCap: T.clockCap(cfg.moveMin),
            left: v.breakTotalMs ? v.breakLeftMs / v.breakTotalMs : 1,
            water: {
                button: {label: Copy.water[0], action: 'water'}, line: Copy.water[1],
                glasses: Array.from({length: day.waterGoal}, (_, i) => i < day.water), text: Copy.pop.of(day.water, day.waterGoal),
            },
            esc: {key: T.escKey, name: T.escName, mouse: T.escMouse, holdMs: TIMES.escHoldMs,
                text: done >= 0.5 ? T.escHalf : t.early ? T.escChosen : T.escForced(day.streak)},
            tease: t.tease,
            // who Noodle plays: the stretch column follows the step, the tease is a bust (core/cast.js)
            cast: {figure: Copy.stretches[current].cast ?? 'takeover', tease: 'tease'},
            stretch: {
                lines,
                steps: Copy.stretches.map((s, i) => ({n: String(i + 1), text: s.text, time: T.stepTime(s.sec),
                    state: i < current ? 'done' : i === current ? 'on' : ''})),
                tiles: [
                    {big: fmtDuration(day.longestSitMs), cap: T.longest},
                    {big: Copy.pop.days(day.streak), cap: T.streak(day.streak)},
                ],
            },
        };
    }
}

// ---- the stats page

// The headline and tiles of the stats page. sum is summarize() of today, open the running stretch.
export function statsHead({sum, sits, firstDay, streak: run, waterGoal, clock}) {
    const S = Copy.stats;
    const ms = sum.longestSitMs;
    const pose = ms > 120 * 60000 ? 'puddle' : ms > 90 * 60000 ? 'knot' : ms > 55 * 60000 ? 'slump' : 'upright';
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
        pose, cast, kicker: S.kicker, big: fmtDuration(ms), when, quip,
        tiles: [
            {big: sum.total ? Copy.pop.of(sum.taken, sum.total) : Copy.pop.noneYet, cap: sum.pct === null ? S.moves : S.movesPct(Math.round(sum.pct * 100))},
            {big: Copy.pop.days(run), cap: S.streak},
            {big: `${sum.skipped}`, cap: S.skipped},
            {big: Copy.pop.of(sum.water, waterGoal), cap: S.water},
        ],
    };
}
