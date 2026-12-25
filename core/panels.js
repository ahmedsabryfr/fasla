// The one panel, at every size it takes. Sizes are px at scale 1. core/surfaces.js says which kind is up and what it
// says; the apps draw it from this, so a due break has the same shape on GNOME, Windows and the Mac.
//
//   w, h      the panel. It is that size whatever it says, so nothing re-flows while it opens
//   fig       Noodle's height on it (core/cast.js actorBox)
//   text      where the words start and how wide they may be: [left, top, width]
//   size      the title: 'title' 23 px, 'big' 30 px, 'huge' 38 px
//   place     'home': it hangs from his home. 'middle': it has let go and stands in the middle of the screen
//   calm      the slow gear of core/motion.js MOVES
//   light     the warm light on his floor, a PALETTE name; edge: a coloured rim and how strong; ground: its colour
//   every     on every screen, not only the one with his home
//
// The prayer panels are calm and lilac. He wears his prayer clothes on them: the cast key says so (core/cast.js).
export const PANELS = Object.freeze({
    due: {w: 440, h: 184, fig: 160, text: [24, 24, 260]},
    owed: {w: 420, h: 168, fig: 148, text: [24, 24, 240]},
    late: {w: 570, h: 236, fig: 206, text: [24, 38, 340], size: 'big', light: 'tomato', edge: .55, every: true},
    final: {w: 640, h: 300, fig: 268, text: [30, 66, 410], size: 'huge', light: 'tomato', edge: 1, ground: 'pressureCard', every: true, place: 'middle'},
    warning: {w: 640, h: 300, fig: 268, text: [30, 40, 410], light: 'tomato', edge: 1, ground: 'pressureCard', every: true, place: 'middle'},
    done: {w: 330, h: 168, fig: 148, text: [26, 40, 180], size: 'big', light: 'mint'},
    away: {w: 330, h: 168, fig: 148, text: [26, 40, 180], size: 'big', light: 'mint'},
    eye: {w: 330, h: 150, fig: 128, text: [24, 34, 190], calm: true, light: 'sky'},
    hello: {w: 440, h: 300, fig: 236, text: [28, 44, 250], size: 'huge'},
    watch: {w: 440, h: 300, fig: 236, text: [24, 22, 270]},
    update: {w: 500, h: 166, fig: 144, text: [24, 26, 260], calm: true, light: 'mint'},
    notes: {w: 500, h: 240, fig: 144, text: [24, 26, 290], calm: true, light: 'mint'},
    praysoon: {w: 360, h: 150, fig: 128, text: [24, 34, 210], calm: true, light: 'lilac'},
    pray: {w: 500, h: 172, fig: 148, text: [24, 24, 340], calm: true, light: 'lilac'},
    praybig: {w: 560, h: 228, fig: 200, text: [28, 34, 380], size: 'big', calm: true, light: 'lilac', every: true},
    prayback: {w: 330, h: 150, fig: 128, text: [24, 44, 190], calm: true, light: 'lilac'},
    prayzone: {w: 480, h: 172, fig: 148, text: [24, 24, 300], calm: true, light: 'lilac'},
    city: {w: 440, h: 300, fig: 236, text: [24, 22, 270], light: 'lilac'},
    times: {w: 440, h: 300, fig: 236, text: [24, 26, 270], light: 'lilac'},
    menu: {w: 380, h: 500, fig: 142, text: [24, 34, 214]},
});

export const PANEL = Object.freeze({
    radius: 26, middleRadius: 32, // the corners; hanging from the bar the top ones are square
    fillet: 14,       // the curve that joins it to the bar
    margin: 24,       // from the edge of the screen
    noodleX: 98,      // from the panel's right side to his middle
    middleX: 118,     // the same, in the middle of the screen
    floor: 16,        // from the panel's bottom to his feet
    fuse: 4, fuseInset: 22, fuseBottom: 9,
    middleUp: 10,     // in the middle of the screen: a little under the exact middle, as the eye sees it
});

export const sizeOf = kind => PANELS[kind] ?? PANELS.due;

// Where a hanging panel goes on a screen. nx: the middle of his home on it (null: no home there, so the corner).
// area: {x, w} the room it must stay in, edge: the y it hangs from. h: another height (the menu's, see menuLayout).
// Returns {x, y, w, h, r, nx, floor}.
export function hangRect(kind, {area, edge, nx = null, home = 'bar', h = sizeOf(kind).h}) {
    const {w: want} = sizeOf(kind), P = PANEL;
    const w = Math.min(want, area.w - 2 * 15);
    const lo = area.x + 12, hi = area.x + area.w - 12 - w;
    const x = Math.round(Math.max(lo, Math.min(nx === null ? area.x + area.w - P.margin - w : nx + P.noodleX - w, hi)));
    // he stays under his chip as long as that is on the panel and off the words
    const mid = Math.max(x + w * .62, Math.min(nx ?? x + w - P.noodleX, x + w - 60));
    const y = home === 'pill' ? edge - h : edge;
    return {x, y, w, h, r: P.radius, nx: Math.round(mid), floor: y + h - P.floor};
}

// In the middle of a screen m {x, y, w, h}.
export function middleRect(kind, m) {
    const s = sizeOf(kind), P = PANEL, w = Math.min(s.w, m.w - 40);
    const x = Math.round(m.x + (m.w - w) / 2), y = Math.round(m.y + (m.h - s.h) / 2 + P.middleUp);
    return {x, y, w, h: s.h, r: P.middleRadius, nx: x + w - P.middleX, floor: y + s.h - 18};
}

// The break screen on a screen m, by its height, so it reads from two metres away on any of them. companion: a
// screen he only stretches along on. Everything in px.
export function stageLayout(m, companion = false) {
    const S = Math.min(m.h, m.w * 1.15), fig = S * (companion ? .42 : .52), ring = fig * .78;
    const floor = m.h * (companion ? .66 : .7);
    return {
        fig: Math.round(fig), x: Math.round(m.w / 2), floor: Math.round(floor),
        ring: {w: Math.round(ring), h: Math.round(ring * .3), y: Math.round(floor - ring * .16)},
        title: {y: Math.round(floor + S * .055), size: Math.round(S * (companion ? .062 : .078))},
        sub: {y: Math.round(floor + S * (companion ? .13 : .155)), size: Math.max(13, Math.round(S * .03))},
        top: {y: Math.round(S * .045), size: Math.max(13, Math.round(S * .03))},
        walk: {size: Math.round(S * .11)},
    };
}

// The menu, top to bottom: his line of words and himself, the rows, one button, the quick ones, the foot. It is as
// tall as its rows need; the Today page has one height. menu: core/surfaces.js picture().menu. Every y is from the top.
export const MENU = Object.freeze({head: 34, floor: 160, rows: 170, row: 44, go: 50, quick: 50, foot: 46, side: 18, hills: 214, week: 352, today: 500,
    time: 34, place: 380, pause: 414, prayer: 530});
export function menuLayout(menu) {
    const M = MENU;
    if (menu.page === 'today')
        return {h: M.today, foot: M.today - M.foot};
    if (menu.page === 'prayer')
        return {h: M.prayer, foot: M.prayer - M.foot};
    let y = M.rows + menu.rows.length * M.row + 8;
    const go = menu.go ? y : null;
    y += menu.go ? M.go : 0;
    const quick = menu.quick.length ? y : null;
    y += menu.quick.length ? M.quick : 0;
    return {h: y + M.foot, go, quick, foot: y};
}
