// Who Noodle plays in each moment: one table from an app moment (a cast key) to the rig's pose, the face he
// makes, the tray icon's state and how he is framed. surfaces.js names the moment (bar.cast, panel.cast,
// hang.cast, take.step.cast, menu.cast, statsHead().cast); each app draws it with the rig in ./noodle/
// (drawActor where he moves, drawFigure where he stands still, drawTray for the bare head).
//
// The look (who, face, head top, skin, outfit, hat) is one stored setting, `look`, a JSON string. normalizeLook() turns
// anything into a valid look; unknown values fall back to the default. who: 'sister' is Noona; a look without it is Noodle.
import {BOXES, PRAYER_BOXES, SISTER_BOXES} from './cast-boxes.js';
import * as Rig from './noodle/index.js';
import {whoOf} from './who.js';

// ---- the cast
//
// pose: a key of Rig.POSES. expr: the face, when it differs from the pose's own. tray: a Rig.TRAY_STATES key for the
// top bar / tray / menu bar head. kind: 'full' (whole body) unless 'bust' is wanted at every size.
// blink: false for a face whose eyes are shut already.
// prayer: true when it is worn in prayer clothes, whatever the everyday outfit is. Only around a prayer.
// anim: the moving version, where the app can draw one (core/acting/, the desktop only for now).
// The comments say where a pose is a stand-in for one not made yet (Noodle Studio work, see the integration proposal).
export const CAST = {
    // the working hour
    fresh: {pose: 'fresh', expr: 'fresh', tray: 'fresh'},
    lean: {pose: 'neutral', expr: 'bored', tray: 'lean'},             // stand-in: a mild lean is missing
    slump: {pose: 'slump', expr: 'slump', tray: 'slump'},
    straighten: {pose: 'fresh', expr: 'fresh', tray: 'fresh'},         // the posture wiggle
    headsUp: {pose: 'watch', expr: 'nudge', tray: 'headsUp'},
    // the panel. He looks out of the bar, stands on the panel, and gets worse
    hang: {pose: 'neutral', expr: 'nudge', tray: 'headsUp'},           // head down from the bar, a quick look
    wait: {pose: 'neutral', expr: 'suspicious', tray: 'due'},          // still hanging: you ignored the card
    due: {pose: 'due', expr: 'nudge', tray: 'due'},
    owed: {pose: 'due', expr: 'smug', tray: 'due'},                    // call over, break owed
    late: {pose: 'late', expr: 'panic', tray: 'late', anim: 'panic'},
    final: {pose: 'hip', expr: 'deadpan', tray: 'late'},
    warning: {pose: 'watch', expr: 'deadpan', tray: 'late', anim: 'tapWatch'},
    snoozed: {pose: 'watch', expr: 'sulk', tray: 'snoozed'},
    held: {pose: 'held', expr: 'shush', tray: 'held'},
    // breaks
    brk: {pose: 'brk', expr: 'celebrate', tray: 'brk'},
    'step-stand': {pose: 'standing', expr: 'proud', tray: 'brk'},
    'step-reach': {pose: 'reach', expr: 'strain', tray: 'brk', anim: 'reach'},
    'step-lean': {pose: 'side', expr: 'relief', tray: 'brk', anim: 'sideLean'},
    'step-cross': {pose: 'shoulder', expr: 'strain', tray: 'brk', anim: 'crossArm'},
    'step-neck': {pose: 'neck', expr: 'relief', tray: 'brk', anim: 'neckTilt'},
    'step-walk': {pose: 'wave', expr: 'fresh', tray: 'brk', anim: 'wave'}, // stand-in: a walk is missing
    eye: {pose: 'look', expr: 'lookfar', tray: 'away', anim: 'lookFar'},
    tease: {pose: 'late', expr: 'suspicious', tray: 'brk', kind: 'bust'},
    done: {pose: 'brk', expr: 'celebrate', tray: 'fresh', anim: 'celebrate'},
    away: {pose: 'thumbs', expr: 'smug', tray: 'away'},
    // other moments
    paused: {pose: 'seated', expr: 'sleepy', tray: 'paused', blink: false}, // stand-in: asleep is missing
    intro: {pose: 'wave', expr: 'fresh', tray: 'fresh', anim: 'wave'},
    watch: {pose: 'fresh', expr: 'fresh', tray: 'fresh'},
    pleased: {pose: 'thumbs', expr: 'smug', tray: 'fresh'},
    'up-work': {pose: 'fresh', expr: 'surprised', tray: 'fresh'},
    'up-fail': {pose: 'neutral', expr: 'ouch', tray: 'fresh'},
    // settings: what each level of strictness means, acted out
    gentle: {pose: 'watch', expr: 'fresh', tray: 'fresh'},
    balanced: {pose: 'late', expr: 'panic', tray: 'late'},
    strict: {pose: 'hip', expr: 'deadpan', tray: 'late'},
    // the stats page, by the longest sit
    'sit-fresh': {pose: 'fresh', expr: 'fresh', tray: 'fresh'},
    'sit-slump': {pose: 'slump', expr: 'slump', tray: 'slump'},
    'sit-late': {pose: 'late', expr: 'panic', tray: 'late'},
    'sit-melt': {pose: 'slump', expr: 'ouch', tray: 'slump'},          // stand-in: melting is missing
    // around a prayer
    'pray-soon': {pose: 'praySoon', tray: 'praySoon', prayer: true},
    'pray-still': {pose: 'prayStill', tray: 'prayStill', prayer: true},
    'pray-wait': {pose: 'prayWait', tray: 'prayWait', prayer: true},
    'pray-back': {pose: 'prayBack', tray: 'prayBack', prayer: true},
};

// The steps of the break (copy.js stretches[].cast and walk) and their figures.
export const STEPS = ['step-stand', 'step-reach', 'step-lean', 'step-cross', 'step-neck', 'step-walk'];

// Below this height a whole figure's face does not read: show head and chest instead.
export const FULL_MIN_PX = 140;

// A cast key for anything: a cast key, else 'fresh'.
export const keyOf = key => Object.hasOwn(CAST, key) ? key : 'fresh';

export const castOf = key => CAST[keyOf(key)];

// What to draw for a moment at a height: {key, pose, expr, frame: 'full' | 'bust', tray, blink}.
// frame: force one; otherwise whole body from FULL_MIN_PX up, head and chest below (or always, for a 'bust' entry).
export function figure(key, height = 200, {frame} = {}) {
    const c = castOf(key);
    const own = Rig.POSES[c.pose]?.face;
    return {
        key: keyOf(key),
        pose: c.pose,
        expr: c.expr && c.expr !== own ? c.expr : null,
        frame: frame ?? (c.kind === 'bust' || height < FULL_MIN_PX ? 'bust' : 'full'),
        tray: c.tray,
        blink: c.blink !== false,
    };
}

export const trayState = key => castOf(key).tray;

// ---- the look

const HAT_LOOKS = {beanie: {style: 'beanie', colour: '#ff6f61'}, chef: {style: 'chef'}};

export const DEFAULT_LOOK = Object.freeze({face: 'dots', top: 'bare', outfit: 'desk'});

// What each field can be. skin and hat may also be left out: the outfit's own then.
export const LOOK_CHOICES = Object.freeze({
    face: Object.keys(Rig.FACES),
    top: Object.keys(Rig.HEAD_TOPS),
    skin: Object.keys(Rig.SKINS),
    outfit: Object.keys(Rig.OUTFITS),
    hat: ['none', ...Object.keys(HAT_LOOKS).filter(k => k in Rig.HATS)],
});

const FIELDS = ['face', 'top', 'skin', 'outfit', 'hat'];

// Anything in (an object, a JSON string, garbage), a valid look out, fields in a fixed order.
// Noona's own hair and clothes are what she has when the look names none, so top and outfit may be missing for her.
// `other` holds what the one who is not here was wearing, so going back and forth loses nothing.
export function normalizeLook(raw) {
    let o = raw;
    if (typeof o === 'string') {
        try {
            o = JSON.parse(o);
        } catch {
            o = null;
        }
    }
    if (!o || typeof o !== 'object' || Array.isArray(o))
        o = {};
    const who = whoOf(o), out = {};
    for (const k of FIELDS) {
        if (LOOK_CHOICES[k].includes(o[k]))
            out[k] = o[k];
        else if (k in DEFAULT_LOOK && (k === 'face' || who === 'noodle'))
            out[k] = DEFAULT_LOOK[k];
    }
    if (who !== 'noodle')
        out.who = who;
    if (o.other && typeof o.other === 'object') {
        const kept = clothes(o.other);
        if (Object.keys(kept).length)
            out.other = kept;
    }
    return out;
}

const clothes = o => Object.fromEntries(FIELDS.filter(k => k !== 'face' && LOOK_CHOICES[k].includes(o[k])).map(k => [k, o[k]]));

// "Make him yours": the rows of choices, in order. core/copy.js look has their words. 'own' is Noona's own hair and
// clothes (core/noodle/characters.js).
export const LOOK_ROWS = [['who', ['noodle', 'sister']], ['top', ['bare', 'bow', 'strands']], ['outfit', ['desk', 'hoodie', 'knit', 'dungas', 'rain']], ['face', ['dots', 'eyes']]];
// Her hair stays: a bow or a strand on her bare head looks like she lost it.
const SISTER_ROWS = LOOK_ROWS.filter(([f]) => f !== 'top').map(([f, v]) => [f, f === 'outfit' ? ['own', ...v.filter(x => x !== 'desk')] : v]);
export const lookRows = raw => whoOf(raw) === 'sister' ? SISTER_ROWS : LOOK_ROWS;

// Which choice of a row a look has.
export function chosen(raw, field) {
    const l = normalizeLook(raw);
    return field === 'who' ? whoOf(l) : l[field] ?? 'own';
}

// The look after one choice. Some outfits bring their own hat, which would hide the head the user picks in the row
// above, so an outfit picked here comes without it; the skin is his own.
export function choose(raw, field, value) {
    const look = normalizeLook(raw);
    if (field === 'who') {
        if (value === whoOf(look))
            return look;
        return normalizeLook({...look.other, face: look.face, who: value, other: clothes(look)});
    }
    if (value === 'own') {
        const next = {...look};
        for (const k of field === 'outfit' ? ['outfit', 'skin', 'hat'] : [field])
            delete next[k];
        return normalizeLook(next);
    }
    return normalizeLook(field === 'outfit' ? {...look, outfit: value, skin: 'egg', hat: 'none'} : {...look, [field]: value});
}

// The stored form, and a cache key: the same look always gives the same string.
export const lookKey = raw => JSON.stringify(normalizeLook(raw));

// The look as the rig takes it. moment: a cast key, which may ask for prayer clothes.
export function rigLook(raw, moment = null) {
    const l = normalizeLook(raw);
    const out = {face: l.face};
    if (l.who)
        out.who = l.who;
    if (l.top)
        out.top = l.top;
    if (l.outfit)
        out.outfit = l.outfit;
    if (l.skin)
        out.skin = l.skin;
    if (l.hat)
        out.hat = l.hat === 'none' ? null : HAT_LOOKS[l.hat];
    if (moment !== null && castOf(moment).prayer)
        out.prayer = 'a';
    return out;
}

// ---- framing

// Whole figures keep one vertical scale (-14 .. 246 rig units, as the proposal's pictures do) so poses stand on one
// floor; a pose or a hat that reaches higher adds room on top. The sides are trimmed to what the pose reaches, from
// BOXES (measured with librsvg by tools/make_cast_boxes.js over every face, head top, hat and outfit).
const VB_Y = -14, VB_BOTTOM = 246, PAD = 4;

const r1 = n => Math.round(n * 10) / 10;

// True when the look wears something above the head (a head top other than bare, or a hat, its own or the outfit's).
function headwear(look) {
    const L = rigLook(look);
    const hat = L.hat !== undefined ? L.hat : Rig.OUTFITS[L.outfit]?.hat;
    return !!L.top && L.top !== 'bare' || !!hat;
}

// The viewBox for a pose: [x, y, w, h]. pose: a POSES name (or a pose object: the whole canvas then). dressed: in
// prayer clothes.
export function viewBoxOf(pose, frame = 'full', look = DEFAULT_LOOK, dressed = false) {
    const p = typeof pose === 'string' ? Rig.POSES[pose] : pose;
    if (frame === 'bust')
        return [r1(p.head[0] - 44), r1(p.head[1] - 34), 88, 88];
    const who = whoOf(look);
    const b = typeof pose === 'string' ? (dressed && PRAYER_BOXES[who][pose]) || (who === 'sister' ? SISTER_BOXES : BOXES)[pose] : null;
    if (!b)
        return [-10, VB_Y, 220, VB_BOTTOM - VB_Y];
    const top = Math.min(VB_Y, (headwear(look) || dressed ? b[3] : b[2]) - PAD);
    return [b[0] - PAD, top, b[1] - b[0] + 2 * PAD, VB_BOTTOM - top];
}

// ---- drawing

// Everything a picture depends on: the rig's pose, its options and the look. Equal specs draw equal pictures.
function spec(key, look, height, opts) {
    const f = figure(key, height, opts);
    const vb = viewBoxOf(f.pose, f.frame, look, !!castOf(key).prayer);
    if (opts.side === 'R')
        vb[0] = r1(200 - vb[0] - vb[2]); // mirrored about the canvas middle
    const ro = {viewBox: vb.join(' ')};
    if (f.expr)
        ro.expr = f.expr;
    if (opts.blink)
        ro.blink = opts.blink;
    if (opts.side)
        ro.side = opts.side;
    if (f.frame === 'bust')
        ro.noGround = true;
    if (height / vb[3] < 0.6)
        ro.lod = 'small'; // fatter lines, fewer details: a whole figure under about 150 px
    return {f, vb, ro, L: rigLook(look, key)};
}

// A moment as an SVG string: {svg, ratio (width / height), frame, figure}. look: anything normalizeLook takes.
// opts: frame ('full' | 'bust'), blink (0..1), side ('L' | 'R'), idp (id prefix, when one page shows several).
export function drawFigure(key, look, height = 200, opts = {}) {
    const s = spec(key, look, height, opts);
    const ro = opts.idp ? {...s.ro, idp: opts.idp} : s.ro;
    return {svg: Rig.render(s.f.pose, s.L, ro), ratio: s.vb[2] / s.vb[3], frame: s.f.frame, figure: s.f};
}

// width / height of drawFigure's picture, without drawing it.
export function ratioOf(key, look, height = 200, opts = {}) {
    const f = figure(key, height, opts);
    const vb = viewBoxOf(f.pose, f.frame, look, !!castOf(key).prayer);
    return vb[2] / vb[3];
}

// A slot that holds any of these moments at one size, so a layout does not move as he changes pose:
// {height, width} with height at most `height` and width at most `maxWidth`.
export function slot(keys, look, height, maxWidth) {
    const ratio = Math.max(...keys.map(k => ratioOf(k, look, height, {frame: 'full'})));
    const h = Math.max(1, Math.floor(Math.min(height, maxWidth / ratio)));
    return {height: h, width: Math.ceil(h * ratio)};
}

// ---- him as an actor
//
// On the panel and the break screen he moves: he hangs, flips, lands, grows. There every picture of him has the same
// frame, so swapping poses never moves him, and his size is one number: the height of his 260 unit figure in px.
// The picture is wider and taller than that, with room for raised arms and tall hats.
export const ACTOR = Object.freeze({w: 300, h: 310, unit: 260, x: 150, floor: 304, middle: 189, viewBox: '-50 -64 300 310'});

// For a figure h px tall: the picture's size, and where in it his middle, the line under his feet and the point he
// turns about are.
export function actorBox(h) {
    const s = h / ACTOR.unit;
    return {w: ACTOR.w * s, h: ACTOR.h * s, x: ACTOR.x * s, floor: ACTOR.floor * s, middle: ACTOR.middle * s, scale: s};
}

// opts: blink, side, idp; air: true leaves out the shadow on the floor (he hangs, or he is jumping).
function actorSpec(key, h, {blink = 0, side, air = false} = {}) {
    const c = castOf(key), own = Rig.POSES[c.pose]?.face, ro = {viewBox: ACTOR.viewBox};
    if (c.expr && c.expr !== own)
        ro.expr = c.expr;
    if (blink)
        ro.blink = blink;
    if (side)
        ro.side = side;
    if (air)
        ro.noGround = true;
    if (h <= (c.prayer ? 120 : 170)) // the flowers on her isdal go with the small drawing
        ro.lod = 'small';
    return {pose: c.pose, ro};
}
export function drawActor(key, look, h, opts = {}) {
    const s = actorSpec(key, h, opts);
    return Rig.render(s.pose, rigLook(look, key), opts.idp ? {...s.ro, idp: opts.idp} : s.ro);
}
export const actorKey = (key, look, h, opts = {}) => {
    const s = actorSpec(key, h, opts);
    return JSON.stringify(['actor', s.pose, s.ro, rigLook(look, key)]);
};

// ---- where he stands in the windows that do not move
//
// height: his height in px; maxWidth: the room the layout gives him; keys: every moment that can appear there, so
// the slot fits the widest and the layout does not move as he changes pose.
//   stats      beside the longest sit, feet on the line under it
//   strict     acting out how far he goes, in the settings
//   look       on his own stage, trying things on
export const STAGES = Object.freeze({
    stats: {height: 190, maxWidth: 140, keys: ['sit-fresh', 'sit-slump', 'sit-late', 'sit-melt']},
    strict: {height: 168, maxWidth: 150, keys: ['gentle', 'balanced', 'strict']},
    look: {height: 290, maxWidth: 260, keys: ['watch', 'intro']},
});

// The figure for a surface: {height, width, frame}. Draw him at `height` with `frame` and centre him in `width`.
export function stage(name, look = DEFAULT_LOOK) {
    const s = STAGES[name];
    // her hair stands higher than his bare head: a taller picture then, not a smaller girl
    const room = whoOf(look) === 'sister' ? Math.max(...s.keys.map(k => viewBoxOf(castOf(k).pose, 'full', look)[3])) / (VB_BOTTOM - VB_Y) : 1;
    const {height, width} = slot(s.keys, look, Math.round(s.height * room), s.maxWidth);
    return {height, width, frame: 'full'};
}

// The 24 x 24 head for the top bar, the tray and the menu bar. Always the bare head (the rig sees to that).
export function drawTray(key, look, opts = {}) {
    return Rig.renderTray(trayState(key), rigLook(look), opts);
}

// Cache keys: the same key always means the same picture (an app keeps one picture per key).
export const figureKey = (key, look, height = 200, opts = {}) => {
    const s = spec(key, look, height, opts);
    return JSON.stringify(['fig', s.f.pose, s.ro, s.L]);
};
export const trayKey = (key, look) => JSON.stringify(['tray', trayState(key), rigLook(look)]);
