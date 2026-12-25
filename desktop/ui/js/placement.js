// Where every Fasla window goes, on Windows and on macOS. Pure: no DOM, no clock, no imports (core/panels.js, which
// knows the panel's sizes, comes in as an argument, so the tests can load this file from the repo).
//
// The native side (src-tauri/src/shell.rs, or mock/mock.js playing it) only measures the screens and moves windows:
// it sends `place`, the brain answers with the rectangle in `put`. The pages use spot() on the same geometry to know
// where in their own window the panel is, so a panel stands in the right place whatever the window around it does.
//
// Units: the native side's own. Monitors come in physical pixels with their scale factor (Rust), or in points with
// scale 1 (the mock, and macOS). spot() and homeOn() answer in CSS px from the monitor's top left corner.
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
//   card, alert  what those windows show: a core/panels.js kind, or 'hang' while he hangs from his home. The native
//              side only knows 'toast' for "clicks go through"; the brain puts the kind back in before it asks
//
// ---- which window draws what ---------------------------------------------------------------------
//   pill, tray, menu bar item   his home. macOS has no pill: the item's picture is drawn by menubar-item.js
//   popover     the menu, hanging from his home
//   card        the panel where he lives (due, eyes, done, updates, hello), and he himself when he hangs there
//   alert-<i>   the panel on every screen (late, then the last call and the warning in the middle)
//   glow-<i>    the whole screen, clicks go through: the room that dims, and the panel while it travels between his
//               home and the middle, which no small window could show
//   take-<i>    the break screen, over everything
//   settings, stats   ordinary titled windows
//
//   macOS levels and Spaces (platform/mac): every Fasla window joins all Spaces and may sit beside a fullscreen app
//   and is a non-activating panel, so showing a card never takes focus. glow at the status level (25, above the menu
//   bar at 24); popover, card, alert at the pop-up menu level (101); take at the screen saver level (1000), and it
//   takes key focus so Esc and typing reach it.
// -------------------------------------------------------------------------------------------------

const PILL_MARGIN = 12;  // the pill's default distance from the work area's corner
const PILL_TOP = 2;      // from the pill window's top to the pill (noodle.css .pill-wrap)
const PILL_BOTTOM = 12;
const PILL_HEAD = 31;    // from the pill window's left to the middle of his head
const PILL_GAP = 6;      // between the pill and the panel over it
const SIDE = 44;         // room round a panel in its window, for the shadow and the curves that join it to the bar
const BELOW = 48;
const ABOVE = 34;        // over a panel that does not hang from the top: a raised arm, a tall hat
const HANG = {w: 190, h: 150}; // his own window while he hangs there

const clamp = (v, lo, hi) => Math.max(lo, Math.min(v, hi));
const has = (r, x, y) => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h;
const whole = m => ({x: m.x, y: m.y, w: m.w, h: m.h});

export function monitorAt(monitors, x, y) {
    return monitors.findIndex(m => has(m, x, y));
}

// label -> {role, i}: 'alert-1' is an alert on monitor 1.
export function roleOf(label) {
    const [role, i] = label.split('-');
    return {role, i: i === undefined ? null : Number(i)};
}

// The monitor with his home on it: where the menu and the small panels go, and where the break screen's main part
// opens. macOS: the display in use. Windows: the pill's.
export function homeMonitor(g) {
    if (g.os === 'mac')
        return clamp(g.active ?? 0, 0, g.monitors.length - 1);
    const i = g.pill ? monitorAt(g.monitors, g.pill.x, g.pill.y) : -1;
    return i < 0 ? g.primary : i;
}

// His home on monitor i: {home: 'bar' | 'pill', edge, nx, joined, area}, for core/panels.js and core/moves.js.
// home 'bar': panels hang down from edge and he drops in head first. 'pill': they stand on edge and he climbs up.
// joined: the panel grows out of a bar (square at the top, curved into it). nx: null when his home is elsewhere.
export function homeOn(i, g) {
    const m = g.monitors[i], s = m.scale || 1, wa = m.work;
    const area = {x: (wa.x - m.x) / s, w: wa.w / s};
    if (g.os === 'mac') {
        const it = g.items?.[i];
        return {home: 'bar', joined: true, area, edge: m.fs ? 0 : m.menuBar, nx: it ? it.x + it.w / 2 - m.x : null};
    }
    const top = (wa.y - m.y) / s, bottom = (wa.y + wa.h - m.y) / s, p = g.pill;
    if (!p || monitorAt(g.monitors, p.x, p.y) !== i)
        return {home: 'pill', joined: false, area, edge: bottom, nx: null};
    const y = (p.y - m.y) / s, nx = (p.x - m.x) / s + PILL_HEAD;
    // dragged up to the top of the screen there is no room over the pill: hang from it instead
    return y - top > 420 ? {home: 'pill', joined: false, area, edge: y + PILL_TOP, nx}
        : {home: 'bar', joined: false, area, edge: y + p.h / s - PILL_BOTTOM + PILL_GAP, nx};
}

// A panel on monitor i: {panel, win, home}. panel: its rectangle (core/panels.js: x, y, w, h, r, nx, floor), win: the
// window round it. kind 'hang' is him alone. h: the menu's height, and room: the height its window is made for.
export function spot(kind, i, g, Panels, {h, room = h} = {}) {
    const m = g.monitors[i], s = m.scale || 1, W = m.w / s, H = m.h / s, home = homeOn(i, g);
    const inside = r => {
        const x = Math.max(0, Math.round(r.x)), y = Math.max(0, Math.round(r.y));
        return {x, y, w: Math.min(Math.round(r.x + r.w), Math.round(W)) - x, h: Math.min(Math.round(r.y + r.h), Math.round(H)) - y};
    };
    const up = home.home === 'pill';
    if (Panels.PANELS[kind]?.place === 'middle') {
        const panel = Panels.middleRect(kind, {x: 0, y: 0, w: W, h: H});
        return {panel, home, win: inside({x: panel.x - SIDE, y: panel.y - ABOVE, w: panel.w + 2 * SIDE, h: panel.h + ABOVE + BELOW})};
    }
    const panel = Panels.hangRect(kind === 'hang' ? 'due' : kind, {...home, edge: up ? home.edge - PILL_GAP : home.edge, h});
    if (kind === 'hang')
        return {panel, home, win: inside({x: panel.nx - HANG.w / 2, y: up ? home.edge - HANG.h : home.edge, ...HANG})};
    const tall = Math.max(panel.h, room ?? 0);
    const win = up ? {x: panel.x - SIDE, y: home.edge - PILL_GAP - tall - ABOVE, w: panel.w + 2 * SIDE, h: tall + ABOVE + PILL_GAP}
        : {x: panel.x - SIDE, y: home.edge, w: panel.w + 2 * SIDE, h: tall + BELOW};
    return {panel, home, win: inside(win)};
}

// The rectangle {x, y, w, h} for window `label` with content `size` ([w, h] in CSS px), or null
// for "leave it where it is".
export function place(label, size, g, Panels) {
    const {role, i} = roleOf(label);
    const mons = g.monitors;
    if (role === 'glow' || role === 'take')
        return mons[i] ? whole(mons[i]) : null;
    if (!size)
        return null;
    if (role === 'pill')
        return placePill(size, g);
    if (role === 'settings' || role === 'stats')
        return g.os === 'mac' ? centred(size, mons[g.active]) : null;
    const at = role === 'alert' ? i : role === 'popover' && g.os === 'mac' ? g.anchor : homeMonitor(g);
    const m = mons[at];
    const kind = role === 'popover' ? 'menu' : role === 'alert' ? g.alert : g.card;
    if (!m || !kind || (g.os !== 'mac' && role !== 'alert' && !g.pill))
        return null;
    // the menu's page asks for the height its window needs
    const up = homeOn(at, g).home === 'pill';
    const {win} = spot(kind, at, g, Panels, role === 'popover' ? {h: size[1] - (up ? ABOVE + PILL_GAP : BELOW)} : {});
    const s = m.scale || 1;
    return {x: m.x + Math.round(win.x * s), y: m.y + Math.round(win.y * s), w: Math.round(win.w * s), h: Math.round(win.h * s)};
}

// The pill: in the corner above the taskbar, or where it was dragged.
function placePill(size, g) {
    const mons = g.monitors, at = g.pillAt;
    let mi = at ? mons.findIndex(m => has(m.work, at[0], at[1])) : -1;
    const inside = mi >= 0;
    if (!inside)
        mi = g.primary;
    const m = mons[mi], wa = m.work, s = m.scale;
    const [w, h] = [Math.round(size[0] * s), Math.round(size[1] * s)], gap = Math.round(PILL_MARGIN * s);
    const [x, y] = inside ? at : [wa.x + wa.w - w - gap, wa.y + wa.h - h - gap];
    return {x: clamp(x, wa.x, wa.x + wa.w - w), y: clamp(y, wa.y, wa.y + wa.h - h), w, h};
}

function centred([w, h], m) {
    const v = m.work;
    return {x: v.x + Math.round((v.w - w) / 2), y: v.y + Math.max(0, Math.round((v.h - h) / 2)), w, h};
}
