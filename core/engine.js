// The break rhythm as a state machine. No GNOME imports, so it runs under plain gjs for tests.
// All times are milliseconds. The caller passes "now" in, the engine never reads a clock.
import {engineDefaults} from './settings.js';

export const Level = {CALM: 0, HEADSUP: 1, NUDGE: 2, NAG: 3, PRESSURE: 4, TAKEOVER: 5};

// The ones a user can change come from core/settings.js; the rest are fixed here.
export const DEFAULTS = {
    ...engineDefaults(),
    takeoverEnabled: true,
    typingGapSec: 3,
    typingWaitSec: 30,
    awayBreakMin: 5,
    graceSec: 60,
    holdCeilingMin: 90,
    waterAskMin: 5,     // the chip asks for water this long, then lets it go till the next round
};

const MIN = 60000;
// A live mic, camera or screen share means the user is at the desk talking to someone.
const TALKING = ['mic', 'camera', 'share'];

export class Engine {
    constructor(config, now) {
        this.cfg = {...DEFAULTS, ...config};
        this._listeners = [];
        this._resetAll(now);
    }

    // ---- wiring

    connect(fn) {
        this._listeners.push(fn);
    }

    _emit(name, data = {}) {
        for (const fn of this._listeners)
            fn(name, data);
    }

    setConfig(config) {
        const was = this.cfg;
        this.cfg = {...DEFAULTS, ...config};
        // Breaks switched back on: the hour starts now, not back when they were switched off.
        if (this.cfg.moveEnabled && !was.moveEnabled && this.mode === 'work')
            this._resetCycle(this.lastTick);
    }

    // ---- state

    _resetAll(now) {
        this.mode = 'work';
        this.level = Level.CALM;
        this.sitStart = now;
        this.brk = null;
        this.manualHoldUntil = 0;
        this.pausedUntil = 0;
        this.waterAt = now;     // the last glass, or the last time he asked for one
        this.waterAskUntil = 0; // he is asking now, until then
        this.quietSince = null;
        this.quietReasons = [];
        this.awaySince = null;
        this.lastTick = now;
        this._resetCycle(now);
    }

    _resetCycle(now) {
        this.workStart = now;
        this.snoozes = 0;
        this.snoozeUntil = 0;
        this.ladderAt = null;
        this.waitStart = null;
        this.held = false;
        this.heldSince = null;
        this.debt = false;
        this.graceUntil = 0;
        this.fired = {};
        this.manualHoldUsed = false;
        this._setLevel(Level.CALM);
    }

    get dueAt() {
        return this.workStart + this.cfg.moveEveryMin * MIN;
    }

    serialize(now) {
        const s = {savedAt: now};
        for (const k of ['mode', 'sitStart', 'workStart', 'snoozes', 'snoozeUntil', 'ladderAt', 'held', 'heldSince',
            'debt', 'graceUntil', 'fired', 'manualHoldUsed', 'manualHoldUntil', 'brk', 'pausedUntil', 'waterAt', 'waterAskUntil'])
            s[k] = this[k];
        return s;
    }

    // Pick up where a saved state left off: after the screen was locked, or the shell restarted.
    // Call it after connect(), it logs what happened while the engine was not running.
    // awayMin: how long counts as a break, when it is not the usual (he had gone to pray).
    restore(s, now, awayMin = this.cfg.awayBreakMin) {
        const gap = now - s?.savedAt;
        if (!(gap >= 0) || gap >= 12 * 60 * MIN)
            return; // a new day or a broken file: start fresh
        // A pause outlives a lock: "done for today" should still be done after lunch.
        const paused = s.pausedUntil > now;
        if (gap >= awayMin * MIN || (s.pausedUntil && !paused)) {
            if (paused) {
                this.pausedUntil = s.pausedUntil;
                return;
            }
            if (s.pausedUntil)
                return; // the pause ran out while we were gone: nothing was sat, nothing is owed
            // The screen was locked long enough to count as a break.
            const wasDue = s.mode === 'break' || s.savedAt >= s.workStart + this.cfg.moveEveryMin * MIN;
            this._emit('log', {type: 'sit', start: s.sitStart, end: s.savedAt});
            this._emit('log', {type: 'move', t: now, result: 'away', counted: wasDue, snoozes: s.snoozes ?? 0});
            this._emit('welcome-back');
            return;
        }
        for (const k of Object.keys(s)) {
            if (k !== 'savedAt')
                this[k] = s[k];
        }
        this.fired = this.fired ?? {};
        this.pausedUntil = this.pausedUntil ?? 0;
        this.waterAt = this.waterAt ?? now;
        this.waterAskUntil = this.waterAskUntil ?? 0;
        this.lastTick = now;
    }

    _setLevel(level) {
        if (level === this.level)
            return;
        const from = this.level;
        this.level = level;
        this._emit('level', {level, from});
    }

    // ---- the clock

    // waterDone: today's glasses are all drunk, so nobody asks for more.
    // The other three come from the prayer reminders (core/prayers.js), which go before a break:
    //   defer    'new': a break that falls due now waits, one already asked for goes on. 'all': both wait. Nothing is
    //            owed for it, the card simply comes later
    //   mute     no eye breaks, posture or water either
    //   awayMin  how long away counts as a break, when it is not the usual
    tick(now, {quietReasons = [], idleMs = 0, waterDone = false, defer = null, mute = false, awayMin = this.cfg.awayBreakMin} = {}) {
        const c = this.cfg;

        // Paused: nothing counts, nothing fires. When the pause runs out, a fresh cycle starts.
        if (this.pausedUntil) {
            this.lastTick = now;
            this.quietReasons = [];
            this.quietSince = null;
            if (now < this.pausedUntil)
                return;
            this.resume(now);
        }

        // A jump in time means the machine was suspended. Same rule as a locked screen.
        if (now - this.lastTick >= awayMin * MIN && this.mode === 'work') {
            const wasDue = this.lastTick >= this.dueAt;
            this._emit('log', {type: 'sit', start: this.sitStart, end: this.lastTick});
            this._emit('log', {type: 'move', t: now, result: 'away', counted: wasDue, snoozes: this.snoozes});
            this.sitStart = now;
            this._resetCycle(now);
        }
        this.lastTick = now;

        const reasons = [...quietReasons];
        if (now < this.manualHoldUntil)
            reasons.push('manual');
        this.quietReasons = reasons;
        const quiet = reasons.length > 0;
        if (quiet)
            this.quietSince ??= now;
        else
            this.quietSince = null;

        if (this.mode === 'break') {
            if (this.brk.forced && reasons.some(r => TALKING.includes(r))) {
                // A call started in the middle of a takeover. Get out of the way and collect later.
                this.mode = 'work';
                this.brk = null;
                this.held = true;
                this.heldSince = now;
                this.debt = true;
                this.ladderAt = null;
                this._emit('fold');
                this._setLevel(Level.CALM);
            } else if (now >= this.brk.end) {
                this._finishBreak(now);
            }
            return;
        }

        // Away from the desk. Calls and films keep the keyboard idle too, so they don't count.
        const awayMs = awayMin * MIN;
        if (!quiet && idleMs >= awayMs) {
            this.awaySince ??= now - idleMs;
        } else if (this.awaySince !== null && idleMs < awayMs) {
            const wasDue = this.awaySince + awayMs >= this.dueAt || now >= this.dueAt;
            this._emit('log', {type: 'sit', start: this.sitStart, end: this.awaySince});
            this._emit('log', {type: 'move', t: now, result: 'away', counted: wasDue && this.awaySince < this.dueAt + 60 * MIN, snoozes: this.snoozes});
            this.awaySince = null;
            this.sitStart = now;
            this._resetCycle(now);
            this._emit('welcome-back');
            return;
        }
        const away = this.awaySince !== null;

        this._fireSmallStuff(now, quiet || away || mute);
        this._water(now, quiet || away || mute || waterDone);

        // Breaks are switched off: the eyes and the water carry on, nothing is ever due.
        if (!c.moveEnabled) {
            this.held = false;
            this.heldSince = null;
            this.debt = false;
            this.ladderAt = null;
            this._setLevel(Level.CALM);
            return;
        }
        if (now < this.dueAt) {
            this._setLevel(this.dueAt - now <= c.headsUpMin * MIN ? Level.HEADSUP : Level.CALM);
            return;
        }

        // The move break is due.
        if (quiet || away) {
            if (!this.held) {
                this.held = true;
                this.heldSince = now;
            }
            if (quiet)
                this.debt = true;
            this.ladderAt = null;
            this.waitStart = null;
            this.graceUntil = 0;
            this._setLevel(Level.CALM);
            return;
        }
        if (this.held) {
            this.held = false;
            this.heldSince = null;
            this.graceUntil = now + c.graceSec * 1000;
        }
        if (defer === 'all' || (defer && this.ladderAt === null)) {
            this.ladderAt = null;
            this.waitStart = null;
            this._setLevel(Level.HEADSUP);
            return;
        }
        if (now < this.graceUntil || now < this.snoozeUntil) {
            this._setLevel(Level.HEADSUP);
            return;
        }
        if (this.ladderAt === null) {
            // Don't drop a card into the middle of a sentence.
            this.waitStart ??= now;
            const gapOk = idleMs >= c.typingGapSec * 1000 || now - this.waitStart >= c.typingWaitSec * 1000;
            if (!gapOk) {
                this._setLevel(Level.HEADSUP);
                return;
            }
            this.ladderAt = now;
            this.waitStart = null;
        }

        const e = now - this.ladderAt;
        // Gentle: a card, twice, and never the screen.
        if (c.strictness === 'gentle') {
            this._setLevel(e >= c.nagAfterMin * MIN ? Level.NAG : Level.NUDGE);
            return;
        }
        if (c.takeoverEnabled && e >= c.takeoverAfterMin * MIN) {
            this.startBreak(now, true);
            return;
        }
        if (e >= c.pressureAfterMin * MIN)
            this._setLevel(Level.PRESSURE);
        else if (e >= c.nagAfterMin * MIN)
            this._setLevel(Level.NAG);
        else
            this._setLevel(Level.NUDGE);
    }

    _fireSmallStuff(now, muted) {
        const c = this.cfg;
        const offset = now - this.workStart;
        const every = c.eyeEveryMin * MIN;
        // no eye break in the last minute before a move break; without move breaks they just go on
        const limit = c.moveEnabled ? c.moveEveryMin * MIN - MIN : offset + every;
        for (let i = 1; i * every <= limit; i++) {
            const at = i * every;
            if (c.eyeEnabled && offset >= at && !this.fired[`eye${i}`]) {
                this.fired[`eye${i}`] = true;
                // An eye break that can't be shown on time is dropped, never queued.
                if (!muted && offset < at + MIN) {
                    this._emit('eye', {seconds: c.eyeSec});
                    this._emit('log', {type: 'eye', t: now});
                }
            }
            const half = at - every / 2;
            if (c.postureEnabled && offset >= half && !this.fired[`posture${i}`]) {
                this.fired[`posture${i}`] = true;
                if (!muted && offset < half + MIN)
                    this._emit('posture');
            }
        }
    }

    // Water: he asks in the bar when the last glass is a while ago. Never on top of a break that is near, and
    // never in a call: it just comes a little later then.
    _water(now, muted) {
        const c = this.cfg;
        const near = c.moveEnabled && now >= this.dueAt - c.headsUpMin * MIN;
        if (this.waterAskUntil) {
            if (!c.waterEnabled || muted || near) {
                this.waterAskUntil = 0; // waterAt stays: he asks again as soon as it is quiet
            } else if (now >= this.waterAskUntil) {
                this.waterAskUntil = 0;
                this.waterAt = now;
            }
            return;
        }
        if (c.waterEnabled && !muted && !near && now - this.waterAt >= c.waterEveryMin * MIN) {
            this.waterAskUntil = now + c.waterAskMin * MIN;
            this._emit('water');
        }
    }

    // ---- what the user can do

    // A glass, asked for or not: the next question is a full round away.
    drank(now) {
        this.waterAt = now;
        this.waterAskUntil = 0;
    }

    // "I'm in a meeting", from the break screen: it folds away and the break stays owed, quiet for `minutes`.
    canFold() {
        return this.mode === 'break' && !this.manualHoldUsed;
    }

    fold(now, minutes) {
        if (!this.canFold())
            return false;
        const early = this.brk.early;
        this.mode = 'work';
        this.brk = null;
        this.manualHoldUsed = true;
        this.manualHoldUntil = now + minutes * MIN;
        this.ladderAt = null;
        if (!early) {
            this.held = true;
            this.heldSince = now;
            this.debt = true;
        }
        this._setLevel(Level.CALM);
        this._emit('fold');
        return true;
    }

    // Strict has no early exit, except from a break that was not due: that one was a favour.
    get canLeave() {
        return this.mode === 'break' && (this.cfg.strictness !== 'strict' || this.brk.early);
    }

    startBreak(now, forced = false) {
        if (this.mode === 'break')
            return;
        this.resume(now); // a break wins over a pause, or the paused tick would never end it
        const lateMs = this.cfg.moveEnabled ? Math.max(0, now - this.dueAt) : 0;
        this.mode = 'break';
        this.brk = {start: now, end: now + this.cfg.moveMin * MIN, forced, lateMs, early: !this.cfg.moveEnabled || now < this.dueAt};
        this.ladderAt = null;
        this.held = false;
        this._setLevel(forced ? Level.TAKEOVER : Level.CALM);
        this._emit('break-start', {forced});
    }

    _finishBreak(now) {
        const b = this.brk;
        this._emit('log', {type: 'sit', start: this.sitStart, end: b.start});
        this._emit('log', {
            type: 'move', t: b.start, result: 'taken', counted: true, forced: b.forced,
            snoozes: this.snoozes, lateMin: Math.round(b.lateMs / MIN), owed: this.debt,
        });
        this.mode = 'work';
        this.brk = null;
        this.sitStart = now;
        this._resetCycle(now);
        this._emit('break-end', {result: 'taken'});
    }

    // Leaving a break before it ends. Past the halfway mark it still counts.
    leaveBreak(now) {
        if (!this.canLeave)
            return null;
        const b = this.brk;
        const done = (now - b.start) / (b.end - b.start);
        if (done >= 0.5) {
            this._finishBreak(now);
            return 'taken';
        }
        this.mode = 'work';
        this.brk = null;
        if (b.early) {
            // An early break the user changed their mind about. Nothing was owed, nothing is lost.
            this._emit('break-end', {result: 'cancelled'});
            return 'cancelled';
        }
        this._emit('log', {type: 'move', t: now, result: 'skipped', counted: true, forced: b.forced, snoozes: this.snoozes});
        this._resetCycle(now);
        this._emit('break-end', {result: 'skipped'});
        return 'skipped';
    }

    get snoozesAllowed() {
        return this.cfg.strictness === 'strict' ? 0 : this.cfg.maxSnoozes;
    }

    canSnooze(now) {
        return this.mode === 'work' && now >= this.dueAt && this.snoozes < this.snoozesAllowed &&
            (this.level === Level.NUDGE || this.level === Level.NAG);
    }

    snooze(now) {
        if (!this.canSnooze(now))
            return false;
        this.snoozes++;
        this.snoozeUntil = now + this.cfg.snoozeMin * MIN;
        this.ladderAt = null;
        this.waitStart = null;
        this._setLevel(Level.HEADSUP);
        return true;
    }

    skip(now) {
        if (this.mode !== 'work' || !this.cfg.moveEnabled || now < this.dueAt)
            return false;
        this._emit('log', {type: 'move', t: now, result: 'skipped', counted: true, snoozes: this.snoozes});
        this._resetCycle(now);
        this._emit('break-end', {result: 'skipped'});
        return true;
    }

    canHold(now) {
        return this.mode === 'work' && !this.manualHoldUsed && now >= this.manualHoldUntil;
    }

    hold(now, minutes) {
        if (!this.canHold(now))
            return false;
        this.manualHoldUsed = true;
        this.manualHoldUntil = now + minutes * MIN;
        return true;
    }

    releaseHold() {
        this.manualHoldUntil = 0;
    }

    // Stop counting until `until`: the end of the working day, a long meeting off the desk.
    // The sitting so far is logged, and nothing is owed when it ends.
    canPause() {
        return this.mode === 'work' && !this.pausedUntil;
    }

    pause(now, until) {
        if (!this.canPause() || !(until > now))
            return false;
        this._emit('log', {type: 'sit', start: this.sitStart, end: now});
        this.pausedUntil = until;
        this.awaySince = null;
        this.manualHoldUntil = 0;
        this._resetCycle(now);
        return true;
    }

    resume(now) {
        if (!this.pausedUntil)
            return false;
        this.pausedUntil = 0;
        this.sitStart = now;
        this._resetCycle(now);
        return true;
    }

    // Milliseconds to the next eye break of this cycle, or null when none is left before the move break.
    _nextEye(now) {
        const c = this.cfg;
        if (!c.eyeEnabled || this.mode !== 'work' || this.pausedUntil)
            return null;
        const every = c.eyeEveryMin * MIN;
        const at = (Math.floor((now - this.workStart) / every) + 1) * every;
        if (c.moveEnabled && at > c.moveEveryMin * MIN - MIN)
            return null;
        return this.workStart + at - now;
    }

    // ---- a read-only picture of the state, for the UI

    view(now) {
        const c = this.cfg;
        const cycleMs = (c.moveEveryMin + c.moveMin) * MIN;
        const v = {
            mode: this.mode,
            level: this.level,
            held: this.held || (this.quietReasons.length > 0 && this.mode === 'work'),
            heldDue: this.held,
            quietReasons: this.quietReasons,
            debt: this.debt,
            away: this.awaySince !== null,
            moveEnabled: c.moveEnabled,
            snoozesAllowed: this.snoozesAllowed,
            snoozesLeft: Math.max(0, this.snoozesAllowed - this.snoozes),
            snoozedUntil: now < this.snoozeUntil ? this.snoozeUntil : 0,
            canSnooze: this.canSnooze(now),
            canHold: this.canHold(now),
            holdLeftMs: Math.max(0, this.manualHoldUntil - now),
            sitMs: now - this.sitStart,
            cycleMin: c.moveEveryMin + c.moveMin,
            ceiling: this.quietSince !== null && now - this.quietSince >= c.holdCeilingMin * MIN,
            paused: this.pausedUntil > 0,
            pausedUntil: this.pausedUntil,
            canPause: this.canPause(),
            canFold: this.canFold(),
            canLeave: this.canLeave,
            waterAsk: now < this.waterAskUntil,
            waterInMs: c.waterEnabled ? Math.max(0, this.waterAt + c.waterEveryMin * MIN - now) : null,
            eyeInMs: this._nextEye(now),
        };
        if (this.mode === 'break') {
            v.breakLeftMs = Math.max(0, this.brk.end - now);
            v.breakTotalMs = this.brk.end - this.brk.start;
            v.forced = this.brk.forced;
            v.early = this.brk.early;
            v.minute = c.moveEveryMin + Math.floor((now - this.brk.start) / MIN);
            v.progress = Math.min(1, (c.moveEveryMin * MIN + (now - this.brk.start)) / cycleMs);
            return v;
        }
        if (!c.moveEnabled) {
            // nothing is coming: no countdown, no progress
            return {...v, leftMs: Infinity, overdueMs: 0, minute: 0, progress: 0, workFraction: 0};
        }
        v.leftMs = this.dueAt - now;
        v.overdueMs = Math.max(0, -v.leftMs);
        v.minute = Math.min(c.moveEveryMin, Math.floor((now - this.workStart) / MIN));
        v.progress = Math.min(c.moveEveryMin * MIN, now - this.workStart) / cycleMs;
        v.workFraction = Math.min(1, (now - this.workStart) / (c.moveEveryMin * MIN));
        if (this.ladderAt !== null && c.takeoverEnabled && c.strictness !== 'gentle')
            v.takeoverInMs = Math.max(0, this.ladderAt + c.takeoverAfterMin * MIN - now);
        return v;
    }
}
