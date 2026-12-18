# What sits on top of Noodle's head: brief for the drawing agents

Repo: /home/ahmed-sabry/Desktop/Real Projects/Break reminder. Work folder: design/f-character-25d/a-noodle-tops/ (below: `tops/`).

Noodle is the mascot of a break reminder app: a fat bendy pasta-tube body, hose arms and legs, white three-fingered
gloves, a round head, drawn by a 2.5D SVG rig with baked shading (shaded tubes, blobs and spheres, a dark outline
#40150f, light from the top left). His voice (core/copy.js, worth a skim) is funny, needy, a bit dramatic, never mean.
He comes in five "pasta flavour" skins: egg #ffc95c, spinach #9fd872, squid ink #77707f, tomato #ff8d6e, whole wheat #ddab74.

Today a single spiral curl sits on his crown (one strand of pasta curled into a circle; `tops/curl.js`). The owner:
"the circle above his head, what is it, why is it there, I don't like it at all. Can you give me different options."
It does not read as what it was meant to be. We are drawing a wide range of real alternatives. Each option is one
`hair` style. Look at `scratch/curl.png` (the current curl through the preview tool) before you start.

## How the code is laid out
- `tops/index.js`  the shared module (read its header comment fully). Both face rigs (`a-dots/rig.js` dot eyes,
  `b-eyes/rig.js` big cartoon eyes) require it, so an option's code is identical for both faces by construction.
- `tops/<key>.js`  one file per option. `tops/curl.js` is the worked example: `module.exports = T => ({key, name,
  line, draw(ctx, k), hat?(ctx, k, kind), hood?(ctx, k), tray?(k)})`.
- The kit `T` has the rig's primitives: `T.tube(ctx, d, width, ramp, {L: k.L, ow: k.lw})` (a shaded tube along a path,
  outline included), `T.blob(ctx, d, ramp, wc, {L: k.L, ow: k.lw}).svg` (a shaded filled shape; wc = shade crescent
  size, try 6..30), `T.sphere([x, y], r, ramp, k.lw, {L: k.L})`, `T.ramp(hex)` -> {spec, light, base, mid, core, rim},
  `T.G(s)`, `T.curve(pts).d` (smooth path through points), `T.smooth`, `T.f`, `T.pt`, `T.lerp`, `T.rotv`, `T.clamp`,
  `T.mix(a, b, t)`, `T.OUT` (line colour). Plus head-space helpers: `T.P3(k, [x, y, z])` projects a 3D head-space point
  with the head's turn and nod, `T.surf(th, az, r)` a point on the head (th from the crown, az round from the front),
  `T.path3(k, pts3)` a smooth 2D path through projected 3D points, `T.decal(k, th, az)` an affine transform that
  lays a flat drawing onto the scalp, `T.moodShape(keys, k.mood)` blends key shapes {norm, perky, droop, sprung, tight},
  `T.stroke2` / `T.fill2` for the flat tray drawing. Read rig.js's `tube`, `blob`, `sphere` (around line 170..220)
  and `tops/index.js` before you draw.
- `k.colour` is the pasta colour (the hair object's colour, else his skin), `k.R` its ramp, `k.SK` the skin ramp.
  An option that is not pasta-coloured (basil green, a cream bow, steam) brings its own colours; keep them in the
  character's palette family (mint #7ef0c4, coral #ff6f61, lilac #c792ea, butter #ffd54a, cream #fff2e0, basil greens).
- Head units: radius 14, centre 0,0, y down. The crown is at y = -14. The head viewBox is -28 -34 56 60, so a top can
  rise to about y = -32 before it is cropped; keep the resting version under about y = -27.
- Draw order: sphere, eyes and mouth, then `front` (your top), then brows. `back` goes behind the head (and behind the
  hood). Draw in screen space facing right; mirroring is done for you (never flip yourself).

## The mood signal
`k.mood = {perk, fright, tight}`: perk -1 wilted .. 0 neutral .. 1 perky, fright 0..1 (sprung straight in a panic),
tight 0..1 (effort, b-eyes only). Values per expression (A = a-dots, B = b-eyes):
neutral 0/0 · celebrate perk 1 · slump perk -1 · panic A fright 1, B perk 1 + fright 1 · sleepy perk -.7 / -.6 ·
proud perk .5 / .2 · strain perk .8 (+ tight 1 on B) · surprised fright .5 / .6 · ouch perk -1.
Every value in between must draw (expressions blend), so interpolate key shapes, never switch on thresholds in draw()
(the tray may switch). If an option cannot carry mood well, say so, but try first.

## Per option, implement
1. `draw(ctx, k)` the full drawing, shaded like the rest of him (tubes / blobs / sphere bands, outline k.lw), reacting
   to k.mood, behaving when the head turns (use T.P3 / T.surf so a top rooted on the crown slides and foreshortens
   with k.yaw; at turn .6 it should not float off the head) and nods (k.pitch). `k.lod === 'small'` is the 96 / 48 px
   figure: make strokes fatter and drop fine detail.
2. `hat(ctx, k, kind)` optional: what shows when a beanie (kind 'beanie', crown at about k.hatTop = -19.6) or chef hat
   ('chef', top at about -29) is worn. Return nothing to hide it under the hat, or draw it poking out (a gag that can
   be very charming, e.g. a leaf poking through the top of the beanie). Decide per option.
3. `hood(ctx, k)` optional: drawn instead of draw() when the hoodie's hood is up (the hood is a big blob behind the
   head, outline top at y about -21.4). Default is draw() as is, in front of the hood. Squash or tuck it if that
   looks wrong.
4. `tray(k)` the 24 px tray icon's flat version: flat colours (k.SK.base / your own), thick strokes (at least
   ~3.5 head units, the icon is the head at about 9.4 px radius on a 24 px grid), outline via T.stroke2 / T.fill2 with
   k.lw. Return {back} to sit behind the head, {front} over it. It must read at 16 px and must not crowd the face.
   Up / down with mood by thresholds is fine here.

## What makes a good option (judge your own renders against this)
- A stranger understands what it is at a glance.
- The head silhouette (black shape) is better, not worse, than a plain round head, at 96 and 48 px and in the
  24 and 16 px tray icon where the head is nearly everything.
- It carries the mood: perk up when happy, droop when slumped, spring in panic, wilt when sleepy.
- It sits well with hats and the hood, with hands near the head (neck stretch hand at the temple, look's visor hand,
  reach, panic hands on head in "late"), when turned and tilted, on both faces and all five flavours.
- Finished and appealing, not a sketch: shaded like his body, clean silhouette, nice proportions (small is usually
  better; it must not compete with the face).

## Your loop
`cd design/f-character-25d/a-noodle-tops && node tools/preview.js <key>` writes `scratch/<key>.png` (rendered through
librsvg, the renderer GNOME Shell uses): big heads front / turned / mirrored / nodded / tilted on both faces, the six
mood expressions on both faces, seven figures (hand near head, mirrored), beanie / chef / hood, the five flavours,
and the small sizes (96 / 48 figure, 48 head, tray at 24 and 16). Read the PNG with the Read tool, look hard
(crop and zoom into regions with python PIL into scratch/ if you need detail: e.g. Image.open(...).crop(...).resize(...)),
fix, repeat. Iterate several times. Test small sizes seriously.

## Rules
- Static SVG only: no script, filter, CSS, style attributes, animation, blend modes, <image> or external refs.
  Gradients, clip paths, masks and <use> are fine (ids via ctx.def / ctx.clip / ctx.raw only, never hand-written).
  Opacity attributes are fine.
- Write ONLY your own files: `tops/<your keys>.js`, and scratch images named `scratch/<your key>*`. Do not edit
  tops/index.js, the rigs, tools/, other options' files, or anything outside a-noodle-tops/. If you need a kit helper
  that is missing, write it locally in your file. If you believe the shared code has a bug, describe it in your report.
- Do not commit. Do not install packages. Other agents are drawing other options in the same folder at the same time;
  a load error in their file does not stop yours (index.js catches it), and do not touch theirs.
- Do not use the Playwright MCP browser (it hangs on this machine).
- If an option does not hold up after honest work, say so and say why; a well-argued reject is a valid result.

## Report back (short)
For each option: what it is, how it does on recognisability, silhouette, small sizes (96, 48, 24, 16), mood, hats
and hood, hands near the head, turned heads, both faces and flavours; what you would still improve; whether you
would keep it or reject it. Also the final path of each preview PNG.
