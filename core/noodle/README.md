# Noodle: the rig

One 2.5D rig for Noodle, merged from the design rounds (`../a-noodle-*`, kept as history; nothing here imports them).
Soft shoulders with a tapered hose arm, the jointed glove hands, two faces (dot eyes, big eyes), three head tops
(bare, farfalle bow, noodle hair). Output is a static SVG string with every colour baked: no script, CSS, filters,
animation, blend modes or external references (gradients, clip paths, masks and `<use>` by local id only). It renders
through librsvg (GNOME Shell) and in browsers.

The rig is plain ES modules with pure functions: no DOM, no Node APIs, no module state. A page can
`import * as Noodle from './noodle/index.js'` and call `render()` every frame. Only `build.js` and `rsvg_png.py`
(the sheet) use Node / Python.

## Render API (`index.js`)

```js
render(pose, look, opts)      // -> SVG, viewBox "0 -12 200 262" (canvas 200 x 250, ground at y = 240)
renderHead(expr, look, opts)  // -> SVG, viewBox "-28 -34 56 60" (head units: centre 0,0, radius 14)
renderTray(state, look, opts) // -> SVG, 24 x 24 tray / top bar icon. Always the bare head (look.top, hats, outfit ignored)
renderBust(pose, look, opts)  // render() cropped to head and chest
renderHand(hand, opts)        // one glove on a stub of forearm (hand editor preview)
lerpPose(a, b, t)             // pose t of the way from a to b (pose objects, not names)
tween(a, b, t, {at})          // lerpPose made safe for animation (anim.js; see "Animations")
sampleAnim(anim, ms, poses)   // an animation's pose at a time; animFrames(anim, fps, poses) -> [{pose, ms}]
mirror(pose)                  // left <-> right; same as opts.side = 'R'
resolveLook(look)             // the look with defaults applied and garments resolved
```

`pose`: a name from `POSES` or a pose object. `look`: a look object, or an outfit name as a shortcut.

`render` opts: `side` 'L' | 'R' (R = mirrored) · `expr` (expression overriding the pose's face) · `look` [x, y] (gaze
target) · `blink` 0..1 (true = 1, closes the lids on any expression) · `lod` 'small' (fatter, fewer details for 104
and 48 px) · `idp` (id prefix; default is a hash of the inputs) · `viewBox` · `noGround` · `flat` (no cast shadows) ·
`noHands` · `noUnion` · `debug` (spine, shoulder line, joints).

`renderHead` opts: `turn` -1..1, `pitch`, `tilt` (deg), `blink`, `look`, `mirror`, `lod`, `acc`, `noFace`, `viewBox`, `idp`.
`renderTray` opts: `mirror`, `idp`. Tray states: `TRAY_STATES` (fresh lean slump headsUp due late held snoozed brk away paused,
and the calm praySoon prayStill prayWait prayBack), or a TRAY-like entry `{expr: spec, tilt}` to draw any expression at tray size (the studio's check strip does this).

Registries (all plain objects, add an entry to extend): `POSES` (and `POSE_GROUPS`), `FACES` (each with its
`EXPRESSIONS` and `TRAY`), `HEAD_TOPS`, `HATS`, `SKINS`, `OUTFITS`, `TOPS` (garment tops), `BOTTOMS`, `SHOES`,
`Hands.SHAPES`. Also exported: `DIM`, `BODY`, `arm`, `leg`, `legs`, `blendExpr(face, a, b, t)`, `EXPRESSIONS`
(by face), `ramp`, `skinRamp`, `curve`, `LIGHT`, `W`, `H`, `GROUND`.

Identical inputs give identical strings. Inline several SVGs in one page with different `idp`s if they differ
(the default hash already does that).

## Look

```js
{face: 'dots', top: 'bare', skin: 'egg', outfit: 'desk', hat: undefined, acc: undefined}   // the defaults
```

- `face`: a key of `FACES`: `'dots'` (default) or `'eyes'`.
- `top`: a key of `HEAD_TOPS` (`'bare'` default, `'bow'`, `'strands'`) or `{style, colour}`; colour tints a pasta top
  (default: the skin colour; the bow defaults to semolina cream).
- `skin`: a key of `SKINS` or a skin object `{body, blush, over}`. Default: the outfit's suggested skin, else egg.
- `outfit`: a key of `OUTFITS` or an outfit object (below).
- `hat` / `acc`: override the outfit's (`hat: null` takes the hat off).
- `who`: a key of `CHARACTERS` (below). Missing or unknown is Noodle.
- `prayer`: `true` or a key of the character's prayer clothes, worn instead of `outfit` and its hat.

## Characters (`characters.js`)

`CHARACTERS`: `noodle` and `sister`, his sister Noona (نونة). They share the skeleton, height, gloves, line and every pose.
An entry holds `lash` (lashes at the outer corner of each eye, in both faces and on the tray icon), the default `top` and
`outfit` (used when the look names none), and `prayer` `{key: outfit}`, the first being the default. Noona's hair,
`bunches`, is in `CHARACTER_TOPS` (`tops/index.js`), not in `HEAD_TOPS`, so it is not offered as a head top for Noodle.

```js
render('wave', {who: 'sister'})                      // everyday: bunches, tunic, trousers
render(pose, {who: 'sister', prayer: 'b'})           // the isdal, colour b
render(pose, {prayer: true})                         // Noodle's galabeya and taqiyah
```

## Prayer clothes

`PRAYER_OUTFITS` in `garments.js`, kept out of `OUTFITS`. Chosen, and what `prayer: true` gives: `a`, the white galabeya for
Noodle and the cream isdal with lilac flowers for Noona. The other colours stay as data: Noodle `b` grey-blue, `c` beige,
`cap` (everyday clothes and the taqiyah); Noona `b` dusty rose, `c` plain grey-blue.
Plain cloth: no trim, embroidery or symbols, socks and no shoes.

They are for standing poses only (`poses/prayer.js` and `wave`). A robe does not fold: sitting, slumping, side stretches and
arms overhead are not drawn right in one.

- A top with `robe: true` runs on past the pelvis to a level hem at y = 225 (its `t1` is worked out from the pose, and its
  hem widens to cover the feet's stance). Depths: legs 5 / 6, the robe 11.9, side arms 12 / 13 over it, then its shoulders
  once more at 30, cut along the arms' undersides, so arms grow out of the cloth and hands hang in front of it.
- `sleeve.stay` keeps a wide cuff at the wrist when the arm goes up. `placket` [t0, t1] is the front opening.
  `drape` adds the isdal's cape (z 31), which moves with the body. `flowers` {colour, centre} is the print, dropped at
  lod 'small'.
- Hats `taqiyah` and `isdal` (the hood; it moves with the head and covers all hair). `cloth.js`: the cloth ramp, the flower.

## Pose

Canvas 200 x 250, y down, ground at y = 240, light from the top left. Fields (* required):

- `spine`* `[[x, y], ...]` 3-5 joints, neck first, pelvis last (Catmull-Rom through them).
- `head`* `[x, y]` head centre (radius 25). `tilt` deg head roll (+ clockwise). `turn` -1..1 yaw (+ faces screen
  right). `pitch` nod (+ looks down, about -.3..+.5). `bodyW` torso width factor (1).
- `pelvis` `{tilt deg (absolute on screen), w half hip spacing (7.5), drop px (6)}`.
- `shoulders` `{tilt deg, t along the spine (.2), w half spacing (13.5)}`.
- `arms`* `[arm(side, s, e, h, {...})]`: `side` 'L' | 'R' (screen side), `s` shoulder (omit = from the shoulder line),
  `e` elbow, `h` wrist, `z` depth (<30 behind the torso, 30-40 over it, >40 in front of the head), `drop`,
  `hand` (a `Hands.SHAPES` name: relax open jazz flat stop wave fist point thumbsUp two pinch hook grip cup claw limp
  tap shush rest visor pull stretch, or `{shape, c, s, t}` with curls per joint, spread per finger and thumb
  `{out, opp, c}`), `view` 'back' | 'palm', `turn` deg (roll about the fingers), `pitch` deg, `rot` deg (hand
  direction, 0 = fingers screen right), `flip` ±1 (thumb side), `size`, `handZ`, `watch`, `cast`, `cap`, `join`,
  `lift`, `cuff` 0..1, `pocket`, and `grip`: `{arm: 'L'|'R', t, slide, reach, lean, thumb, split}` (wrap the other
  arm), `{hand: 'L'|'R', at, ang, k, thumb, split}` (hold the other glove's fingers) or `{tap: 'L'|'R', t, off}`
  (index fingertip on a point of the other arm); with a grip the wrist `h` is solved.
- `legs`* `[leg(side, knee, foot, {...})]`: `hip` (omit = from the pelvis), `knee`, `foot` (= ankle; a planted foot
  has y = 233), `dir` ±1 (toe direction), `z` (20/21; >30 in front of the torso), `ang` deg foot pitch, `snap` (put
  the sole on the ground), `ground` (force the contact shadow).
- `face`: an expression spec for any face (usually a name). `faceBy`: `{dots: spec, eyes: spec}` per-face overrides
  (the two faces have different parameter names), used before `face`.
- `acc` 'glasses' | 'headphones' (overrides the outfit). `cast` (all arms cast shadows). `recv` extra shadow
  receivers ('L', 'R', 'legL', 'legR'). `chair` [x, y] seat top. `window` [x, y].
  `props` `[{t: 'spark'|'sweat'|'lines'|'arc'|'q', p, pts, s, r, c, arrow, back}]`.
- `blink` 0..1: closes the lids (render's `opts.blink` overrides it).
- `mirrored`: set by `mirror()`; the face is flipped when drawn.

`lerpPose(a, b, t)`: joints and numbers lerp (`rot` the short way round), spines are resampled to the same joint
count, arms and legs match by side, hands blend joint by joint (as resolved curls), faces become
`{mix: [a, b, t]}` (looks lerp when both have one), and strings, signs (`flip`, `dir`, `thumb`), props, chair,
window and `mirrored` switch at t = .5. Grips keep working (their wrists are re-solved), but a grip that appears or
disappears between the two poses switches at .5.

## Animations (`anim.js`)

`{name, loop, keys: [{pose: name | pose object, mirror, hold: ms, move: ms, ease, at}]}`. Each key holds its pose for
`hold`, then moves to the next key over `move` (the last key moves back to the first when `loop` is on). `ease`:
`EASINGS` key (smooth linear in out step). `at`: when what cannot slide swaps during the move: 'start', 'middle'
(default), 'end' or 0..1. `animDuration(anim)`, `sampleAnim(anim, ms, poses)` -> `{pose, key, phase, t}`,
`animFrames(anim, fps, poses)` -> `[{pose, ms}]` (frames that would draw the same in a row are merged).
`resolveKeyPose(key, poses)`. `poses` defaults to `POSES`; pass `{...POSES, ...userPoses}` for saved poses.

`tween(a, b, t, {at})` is `lerpPose` without the jumps at t = .5: a field only one pose sets (tilt, a pinned shoulder,
pelvis or shoulder tilt, a hip, a wrist's rot / flip / cuff) is filled on the other with the value the rig computes
anyway; strings, signs, props, chair, window, `mirrored`, handZ and face marks swap at `at`; a hand going from back to
palm rolls to edge-on and swaps there; a grip present on one key only is off during the move, and the gripping wrist
slides to (from) the solved grip position, so it lands without a jump; the gaze slides on both faces (big eyes replace
their gaze with the look target, so the other key gets the look target that draws the same gaze). t = 0 and 1 return
exact copies; `tween(p, p, t)` draws exactly like `p` for every registry pose.

## Studio

`../studio.html` (Noodle Studio) poses and animates Noodle by dragging points on the figure; it imports this rig, so
what it shows is what ships. Run `node studio/server.js 127.0.0.1 38600` from `f-character-25d/` (host and port are
arguments; `0.0.0.0` to reach it over Tailscale) and open `http://<host>:38600/studio.html`. The server writes only
inside `noodle/user/`:

- `user/poses.json`: `{name: pose}`, the poses saved in the studio (same format as `POSES`; built-in names are refused).
- `user/animations.json`: `{name: animation}` (format above, plus the `look` and `side` it was made with).
- `user/exports/<animation>/frame-000.svg ...` + `manifest.json` (`{name, fps, loop, total, frames: [{file, ms}],
  viewBox, look, side}`): static SVG frames to swap on a timer; `user/exports/poses/<name>.svg`: single pictures.

Without the server (plain static hosting) the studio keeps work in the browser and offers download / copy of the JSON.

Using saved poses from code: read `noodle/user/poses.json` (fetch in a page, `Gio.File` / `JSON.parse` in GJS, `fs` in
Node) and either pass a pose straight to `render(userPoses.wave2, look)`, or merge them into the registry once:
`Object.assign(POSES, userPoses)` so `render('wave2', look)` works. Animations: `sampleAnim(anim, ms, {...POSES,
...userPoses})` live, or ship the exported frames and manifest.

## Expression

Each face has its own parameter set (the comment block above `EXPRESSIONS` in `faces/dots.js` and `faces/eyes.js`
documents every parameter). Both draw the same 20 names: neutral fresh bored slump nudge plead sulk panic shush strain
relief proud sleepy celebrate surprised smug ouch deadpan suspicious lookfar (eyes also has `alert`).

A spec is a name (`'panic'`), `{expr: 'panic', look: [x, y], ...param overrides}`, `{mix: [a, b, t], ...overrides}`,
or a full parameter object. Numbers and [l, r] pairs blend; marks (sweat, tear, zzz, ...) and strings switch at .5,
so any in-between frame draws. Per-side pairs are [screen-left, screen-right]; mirroring swaps them. Use
`FACES[k].blendExpr(a, b, t)` / `exprOf(spec)` for one face. A new expression is one entry in that face's table.

A face kit (the interface `head.js` uses) is described at the top of `faces/index.js`.

## Garments and outfits (`garments.js`)

An outfit: `{name, skin, top: {style, colour, ...}, bottom: {style, colour, ...}, shoes: {kind, colour}, hat: {style,
colour}, acc}`. `top.style` picks a `TOPS` template and any template field can be overridden inline
(`{style: 'tee', colour: '#ff6f61', sleeve: {t1: .6, hw: [[0, 2], [.6, 3]]}}`), which is what a garment editor
edits. Top fields: `t0`, `t1` (along the spine, 0 neck .. 1 pelvis), `body` [[t, ease px]], `neck` crew | hood |
roll | collar, `armhole` set | raglan, `rib`, `sleeve` {t1, hw [[t, ease]], hem, rib, slant}, `pocket`, `strings`,
`hood`, `stripes` [t] + outfit `stripe` colour, `buttons` [t], `print` (colour). `robe`, `drape`, `flowers`, `placket`: see "Prayer clothes". Bottom fields: `seat` [t0, t1],
`leg` {t1, hw}, `turnup`, `bib`. Shoes: `parts` [{p, w}], `sole`, `detail` {d, w}. Hats (`head.js` `HATS`):
beanie, chef; each has a fit per face. A head top hides under a hat unless it has a `hat()` drawing (the bow does).

## Skins (`palette.js`)

`{name, body, blush, over: {light, mid, core, rim, spec}}`: the base colour, the blush, and ramp steps that replace
the computed ones (`kit.ramp`).

## Head tops (`tops/`)

One file per option exporting `T => ({key, name, line, draw(ctx, k), hat?, hood?, tray?})`, registered in
`tops/index.js`. The header of `tops/index.js` documents `T` and `k`; tops react to the face's mood
(perk, fright, tight) and must draw at every in-between value.

## Files

`index.js` entry · `kit.js` maths, curves, colour ramps, shading primitives · `skeleton.js` pose solving · `body.js`
torso, garments, legs, arms, gloves · `hands.js` glove rig · `head.js` head, hats, accessories · `faces/` face kits ·
`tops/` head tops · `characters.js` Noodle and Noona · `cloth.js` cloth colours and print · `palette.js` skins · `garments.js` wardrobe · `props.js` props and marks · `pose.js` helpers,
mirror, lerpPose · `anim.js` animations and tween · `poses/` pose data · `user/` what the studio saves · `build.js` + `rsvg_png.py` the sheet (`node noodle/build.js` from
`f-character-25d/` writes `noodle/sheet/` and `../noodle.html`).
