# Noodle's face: brief for the two variants

Noodle is the mascot of a break reminder app: a fat bendy tube body, tube arms and legs, white three-fingered gloves,
a round head. He is a 2.5D SVG rig with baked shading. His voice (core/copy.js, read it) is funny, needy, a bit
dramatic, never mean. Body, hands, outfits and shading style are settled. This round is the face only.

Your folder already holds a copy of the current rig (rig.js = engine, hands.js, poses/*.js = pose data, build.js,
rsvg_check.py, tools/). The face is `face()` in rig.js, drawn on a sphere in head units (head radius 14): `pr(lon, lat)`
projects a point and squashes it near the edge, so features slide round when the pose's `turn` rotates the head. The
head is assembled in `render()` under "---------- head"; the tray icon is `renderTray()`.

## What is wrong with today's face (my critique; look for yourself too)

Render a few of today's heads zoomed in before you start (e.g. render('late','desk',{viewBox: head box})).

1. The eyes are two small black ovals with no white, so they cannot look anywhere. `look` only nudges a highlight.
   He never looks at his hands, the user or the clock.
2. Brows are 1.4-unit hairlines used in three poses. They vanish at 96 px and hide under the curl.
3. Lids are a flat skin-coloured cut with a line: "sleepy" reads as annoyed. Slump and held wear the same face.
4. Mouths are small, centred and symmetric. No cheeks, no corners, teeth once (wrist), tongue only inside "big".
5. Nothing reaches the rest of the head: the blush is fixed, the curl is fixed, the head is always a perfect circle.
6. Acting does not match the moment: "late" is mild worry, not panic; "held" is bored, not conspiratorial;
   the stretches are all the same serene shut eyes, no effort and no relief; "due" has no charm or cheek.
7. The tray face is the full face with fatter strokes via a regex. At 16 px fresh, brk and due are one blob.

## Shared requirements (both variants)

### Expressions are data
- Add an expression layer to rig.js: a small set of numeric parameters (your choice of set; think brow height / angle /
  curve per side, lid top and bottom per side, eye scale / squash, gaze x y, pupil size, mouth shape parameters,
  cheek push, blush amount, head squash, curl mood, plus a list of marks such as sweat, tears, sparkle, anger vein,
  steam, zzz). A new expression must be ONE entry in a table.
- `R.EXPRESSIONS` = {name: params}. `R.blendExpr(a, b, t)` interpolates two expressions (names or param objects);
  numeric params lerp, marks switch at .5. Everything must be drawable at any blend so in-between frames are free.
- A pose's `face` may be a preset name ('panic'), or `{expr: 'panic', look: [x, y], ...param overrides}`, or
  `{mix: ['strain', 'relief', .4]}`. `look` is a gaze target in face units, independent of the expression.
- `render(pose, outfit, opts)` keeps working; `opts.blink` takes 0..1 (true = 1) and closes the lids by that much on
  ANY expression; `opts.expr` overrides the pose's face.
- Asymmetric expressions (smug, suspicious, one brow up) must mirror with the pose: `mirror()` flips left and right
  of the face, the gaze and the marks. The light stays top left.
- Emotion must reach the head: head squash and stretch (the head sphere scaled non-uniformly along its own axes,
  shading kept), the curl as a mood signal (perky, drooping, sprung straight in a fright, wilted flat), blush that
  changes, cheeks that push into the eyes on a big smile. With the beanie / chef hat / hood outfits the curl is
  absent: the expression must not depend on it.
- Works turned: features slide and foreshorten at turn up to +-.7 and pitch -.3..+.5 without breaking (no brow
  floating off the head, no mouth leaving the face, the far eye narrowing correctly).
- Keeps the 2.5D look: flat baked colours from the rig's ramps, the dark outline colour, no gradients needed on the
  features but lids and cheeks must take their colour from the skin ramp of the flavour (egg, spinach, ink, tomato,
  wheat) so every outfit works. Glasses and headphones must still sit right.

### Head-only renderer (used by the sheet and for review)
`R.renderHead(expr, outfit, opts)` returns an SVG, viewBox `-28 -34 56 60` (head units, head centre at 0,0, radius 14;
room for the curl and for marks), with the head sphere, hair / hat / accessory of the outfit, face and marks. No body.
opts: `{turn, pitch, tilt, blink, look: [x, y], lod: 'small', idp}`. `expr` is a name or a param object.

### Tray icon
`R.renderTray(state, outfit, opts)` returns a 24 x 24 viewBox head-only icon, its own simplified drawing: thick strokes,
few shapes, the expression is the entire message. It has to read at 16 px. States: fresh, lean, slump, headsUp, due,
late, held, snoozed, brk, away, paused (these are the keys of `quip` in core/copy.js; "away" is an empty chair moment
so he is proud, "paused" is asleep with headphones on). Each state must be tellable from the others at 16 px by
silhouette of the features alone: do not rely on colour or on detail under 1.5 px at 24.

### The expression list (both variants draw exactly these, with these names)
neutral (content, idle) · fresh (pleased with himself, bright) · bored (the lean: "mostly upright. Mostly.") ·
slump (drained: "I am becoming a croissant") · nudge (polite, hopeful "psst") · plead (big wet eyes, please) ·
sulk (snoozed: "Fine. I wrote it down.") · panic (late: real comic panic) · shush (held: conspiratorial, a secret
between you two) · strain (the effort of a stretch) · relief (the "ahhh" after it) · proud ("You left. I'm so
proud": moved, a happy tear is allowed) · sleepy (paused, nodding off) · celebrate (the break: unrestrained joy) ·
surprised (caught off guard) · smug (told you so) · ouch (comic hurt: "I melted a little") · deadpan (the pressure
level: "THE CHAIR HAS FILED A COMPLAINT", flat, unblinking) · suspicious ("Still typing. I'm telling your
chiropractor.", side-eye) · lookfar (the eye break: gazing at something far away, a little dreamy).
You may add up to four of your own if copy.js suggests them.

### Pose to expression mapping (edit `face` in poses/*.js; do not change limbs, spine or hands)
neutral: neutral looking at the user · fresh: fresh · slump: slump · due: nudge, eyes to the raised finger then the
user (pick one) · late: panic · held: shush, a sideways conspiratorial glance · brk: celebrate · neck / neckDown:
relief · shoulder: strain · wrist: strain or ouch · reachMid: a mix of neutral and strain (anticipation) · reach:
strain with an open mouth · side: relief · look: lookfar, eyes on the window · standing: proud · seated: bored,
eyes on where a screen would be · watch: nudge with the eyes on the watch · thumbs: proud or smug · wave: fresh ·
pinch: smug. The gaze should go to what the hands are doing wherever that makes sense.

### Sizes to test (render through librsvg and LOOK at them)
- Head large: renderHead at 320 px.
- Full figure at 520 px (as now), at 96 px and at 48 px. `opts.lod === 'small'` exists for the hands; make the face
  honour it too (fewer, fatter shapes) and use it at 96 and 48.
- Tray at 24 and 16 px. Also view them scaled up x8 with nearest-neighbour to see the actual pixels.

### Fixed constraints
- Generated SVG is static with baked colours: no script, filter, CSS / style attributes, animation, blend modes,
  images or external references (GNOME Shell loads them with librsvg). Gradients, clipPath, mask, `<use>` are fine.
- Every generated file must render through librsvg (python3 rsvg_check.py). Keep build.js's static check.
- Keep the face's cost down: report bytes per head for today's face versus yours.
- He must still be recognisably Noodle: same round head, same warm palette, the blush, the curl, the dark outline.

### Files to produce (build.js, rewritten for this round; it writes only in your folder)
The comparison rig for "today" is `../../a-noodle-hands/rig.js` (read only; never write outside your folder).
Drop the old before/ and before-data.js steps and the hand library output.
- `svg/head-<expr>.svg` for every expression, front view (turn 0), desk outfit.
- `svg/head-<expr>-tqL.svg` and `-tqR.svg`: turn -.6 and +.6.
- `svg/head-<expr>-blink.svg`: blink 1.
- `svg/head-neutral-blink-<0..4>.svg`: a five-frame blink (open, 1/3, 2/3, shut, half open with the settle).
- `svg/tween-<a>-<b>-<0..4>.svg`: in-betweens via blendExpr for neutral>panic, strain>relief, bored>surprised,
  nudge>plead.
- `svg/head-<expr>-<outfit>.svg` for hoodie, knit and rain on at least: panic, shush, celebrate, smug, plead, strain.
- `svg/<pose>-<L|R>-<outfit>.svg`: every pose, both sides, in desk and one other outfit (as build.js does now).
- `svg/sm-<pose>-small.svg` and `-full.svg` for the app states (rsvg_check.py renders sm-* at 96 and 48).
- `svg/tray-<state>.svg` for the eleven states; make rsvg_check.py render tray-* at 24 and 16 as well as 48
  (`tray-<state>@24.png`, `@16.png`).
- `svg/sizes.json`, and `svg/cost.json` with, per expression, the face's bytes in your rig and today's.
- `expressions.md` is NOT wanted. Document the parameter schema in a comment block above the table in rig.js.

### How to work
Build, render, LOOK, fix, repeat. Use `python3 tools/zoom.py` / `tools/png.py` or your own script to make contact
sheets of the PNGs and Read them. The Playwright browser hangs on this machine: use librsvg PNGs. Judge like a
character animator: is each expression readable in half a second with no label? Can you tell every pair apart? Is he
appealing? Do not stop at the first version that renders. Expect at least three full look-and-fix passes over the
large heads, one over the turned heads, one over the full figures and two over the tray icons.

Do not write outside your folder. Do not commit. Do not install packages. Do not start servers.

### Report back
The parameter schema and one example entry; which expressions you think are strong and which are weak; what you saw
and fixed in each pass; how it holds turned and at 96 / 48 / 24 / 16; bytes per face against today's; the output of
build.js and the last lines of rsvg_check.py; anything you could not get right.
