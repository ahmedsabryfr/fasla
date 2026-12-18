// Where every Noodle window goes, on Windows and on macOS. Pure: no DOM, no clock, no imports.
// The brain asks this for a rectangle whenever the native side (src-tauri/src/shell.rs, or
// mock/mock.js playing it) sends `place`; the native side only measures the screens and moves
// windows to the rectangle it gets back with `put`.
//
// Units: the native side's own. Monitors come in physical pixels with their scale factor (Rust),
// or in points with scale 1 (the mock, and macOS). A window's size comes in CSS pixels, as its
// page measured it, and is scaled by the monitor it lands on.
//
// g, the geometry the native side sends:
//   os         'windows' or 'mac'
//   monitors   [{x, y, w, h, work: {x, y, w, h}, scale, fs, menuBar}]
//              work: what windows may use (Windows: minus the taskbar; macOS: NSScreen.visibleFrame,
//              minus the menu bar and the Dock, the whole display in a fullscreen Space)
//              fs, menuBar: macOS only. fs: the display shows another app's fullscreen Space.
//              menuBar: the menu bar's height on that display (taller with a notch)
//   primary    index of the primary monitor
//   pill       the pill window's rectangle now, or null (Windows)
//   pillAt     where the user dragged the pill, [x, y], or null (Windows)
//   active     the display the user works on: the key window's, else the pointer's (macOS)
//   anchor     the display whose menu bar item was clicked last (macOS)
//   items      the Noodle menu bar item on each display, [{x, w}] (macOS). Status items sit at the
//              same distance from the right edge on every display.
//   alert      'nag' or 'pressure', what the alert windows show now
//   card       'nudge' or 'toast', what the card window shows now (macOS uses it; older callers may leave it out)
//
// ---- macOS: the rules, here as code ---------------------------------------------------------
//   tray        NOT a window: the menu bar item. The brain sends set_tray with the pose and the text
//               drawn as one wide picture (ui/js/menubar-item.js, 18 pt high, @2x, not a template).
//               Left click: toggle_popover. Right click: the tray.rs menu. There is no pill.
//   popover     under the item that was clicked: centred on it, top at the menu bar's bottom edge,
//               kept inside the visible frame. Hides when it loses focus.
//   card        the eye toast (clicks go through) or the nudge, on the active display, top at the menu
//               bar's bottom. The toast: right edge lined up with the item's right edge (plus the card's
//               own shadow margin). The nudge: Noodle stands at its right, so he is put under the item
//               he came from (his middle under the item's middle). In a fullscreen Space: the top right
//               corner of the display.
//   alert-<i>   nag: top right of the visible frame on every display. pressure: centred, 40 up.
//   glow-<i>    the whole display, clicks go through. The page also draws a dark wash, because the
//               system cannot grey other apps. The grey setting is hidden and never asked for.
//   take-<i>    the whole display, over the menu bar and the Dock. The active display gets
//               kind=main (message, countdown, Esc), the others kind=stretch; one display gets both.
//   settings, stats   ordinary titled windows, centred on the active display's visible frame.
//
//   Levels and Spaces (the native side's part, so the cards show over a fullscreen app): every
//   Noodle window joins all Spaces and may sit beside a fullscreen app (collectionBehavior
//   canJoinAllSpaces | fullScreenAuxiliary | stationary | ignoresCycle), and is a non-activating
//   panel, so showing a card never takes focus from the user's app. glow-<i> at the status level
//   (25, above the menu bar at 24); popover, card, alert-<i> at the pop-up menu level (101);
//   take-<i> at the screen saver level (1000), above the Dock and the menu bar, and it takes key
//   focus (the app activates) so Esc and typing reach it.
// -------------------------------------------------------------------------------------------------

const PILL_MARGIN = 12;  // the pill's default distance from the work area's corner
const POPOVER_GAP = 4;   // between the pill and the popover
const NAG_MARGIN = 8;    // Windows: the nag's distance from the corner, or from the pill
const PRESSURE_UP = 40;  // the pressure card sits this much above the middle
const CARD_SHADOW = 22;  // macOS: the transparent margin to the right of the toast card
// macOS: from the nudge window's right edge to the middle of Noodle standing beside the card: the page's right
// padding (14, noodle.css .nudge) plus half his slot (core/cast.js STAGES.nudge, 120 wide in the default look).
const NUDGE_FIGURE = 74;

const clamp = (v, lo, hi) => Math.max(lo, Math.min(v, hi));
const has = (r, x, y) => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h;
const whole = m => ({x: m.x, y: m.y, w: m.w, h: m.h});

export function monitorAt(monitors, x, y) {
    return monitors.findIndex(m => has(m, x, y));
}

// label -> {kind, i}: 'alert-1' is an alert on monitor 1.
export function roleOf(label) {
    const [role, i] = label.split('-');
    return {role, i: i === undefined ? null : Number(i)};
}

// Which part of the break a takeover window shows: the message ('main'), the stretches, or both.
export function takeKind(i, g) {
    if (g.monitors.length === 1)
        return 'both';
    return i === (g.os === 'mac' ? g.active : g.primary) ? 'main' : 'stretch';
}

// The rectangle {x, y, w, h} for window `label` with content `size` ([w, h] in CSS px), or null
// for "leave it where it is".
export function place(label, size, g) {
    const {role, i} = roleOf(label);
    const mons = g.monitors;
    if (role === 'glow' || role === 'take')
        return mons[i] ? whole(mons[i]) : null;
    if (!size)
        return null;
    const px = m => [Math.round(size[0] * m.scale), Math.round(size[1] * m.scale)];
    const gap = (m, v) => Math.round(v * m.scale);
    return g.os === 'mac' ? placeMac(role, i, px, gap, g) : placeWindows(role, i, px, gap, g);
}

// ---- Windows: the pill above the taskbar, and everything hangs from it

function placeWindows(role, i, px, gap, g) {
    const mons = g.monitors;
    const at = g.pillAt;
    if (role === 'pill') {
        let mi = at ? mons.findIndex(m => has(m.work, at[0], at[1])) : -1;
        if (mi < 0)
            mi = g.primary;
        const m = mons[mi], wa = m.work;
        const [w, h] = px(m);
        const inside = at && mons.some(x => has(x.work, at[0], at[1]));
        const [x, y] = inside ? at : [wa.x + wa.w - w - gap(m, PILL_MARGIN), wa.y + wa.h - h - gap(m, PILL_MARGIN)];
        return {x: clamp(x, wa.x, wa.x + wa.w - w), y: clamp(y, wa.y, wa.y + wa.h - h), w, h};
    }
    // above the pill, right edges lined up, kept inside the pill's monitor
    if (role === 'popover' || role === 'card') {
        const p = g.pill;
        if (!p)
            return null;
        const mi = monitorAt(mons, p.x, p.y);
        const m = mons[mi < 0 ? g.primary : mi], wa = m.work;
        const [w, h] = px(m);
        const d = gap(m, role === 'popover' ? POPOVER_GAP : 0);
        let y = p.y - h - d;
        if (y < wa.y)
            y = p.y + p.h + d;
        return {x: clamp(p.x + p.w - w, wa.x, wa.x + wa.w - w), y: clamp(y, wa.y, wa.y + wa.h - h), w, h};
    }
    if (role === 'alert') {
        const m = mons[i];
        if (!m)
            return null;
        const [w, h] = px(m);
        if (g.alert === 'pressure')
            return {x: m.x + Math.round((m.w - w) / 2), y: m.y + Math.round((m.h - h) / 2) - gap(m, PRESSURE_UP), w, h};
        // bottom right, above the pill when the pill is on this monitor
        const wa = m.work;
        const bottom = g.pill && monitorAt(mons, g.pill.x, g.pill.y) === i ? g.pill.y : wa.y + wa.h;
        return {x: wa.x + wa.w - w - gap(m, NAG_MARGIN), y: bottom - h - gap(m, NAG_MARGIN), w, h};
    }
    return null;
}

// ---- macOS: the menu bar item on every display, and everything hangs from the menu bar

function placeMac(role, i, px, gap, g) {
    const mons = g.monitors;
    if (role === 'popover') {
        const m = mons[g.anchor], v = m.work, it = g.items[g.anchor];
        const [w, h] = px(m);
        return {x: clamp(Math.round(it.x + it.w / 2 - w / 2), v.x, v.x + v.w - w), y: m.y + m.menuBar, w, h};
    }
    if (role === 'card') {
        const m = mons[g.active], v = m.work, it = g.items[g.active];
        const [w, h] = px(m);
        if (m.fs)
            return {x: m.x + m.w - w, y: m.y, w, h};
        const right = g.card === 'nudge' ? it.x + it.w / 2 + gap(m, NUDGE_FIGURE) : it.x + it.w + gap(m, CARD_SHADOW);
        return {x: clamp(Math.round(right - w), v.x, v.x + v.w - w), y: v.y, w, h};
    }
    if (role === 'alert') {
        const m = mons[i];
        if (!m)
            return null;
        const [w, h] = px(m);
        if (g.alert === 'pressure')
            return {x: m.x + Math.round((m.w - w) / 2), y: m.y + Math.round((m.h - h) / 2) - gap(m, PRESSURE_UP), w, h};
        return {x: m.work.x + m.work.w - w, y: m.work.y, w, h};
    }
    if (role === 'settings' || role === 'stats') {
        const m = mons[g.active], v = m.work;
        const [w, h] = px(m);
        return {x: v.x + Math.round((v.w - w) / 2), y: v.y + Math.max(0, Math.round((v.h - h) / 2)), w, h};
    }
    return null;
}
