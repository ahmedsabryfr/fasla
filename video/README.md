# Noodle launch video

Three versions of a teaser for Noodle: black glass, slow macro camera, one warm character in it. Every frame and every sound is made by the code in this folder.

- **v1** (38 s) is the mood piece. It looks right but never says what Noodle is.
- **v2** (46 s) keeps the look, the character and the sound, and is rebuilt so a viewer who has never heard of Noodle understands it with the sound off: it shows a desktop before going macro, puts a person next to Noodle so "you sit, he slumps" is visible, frames the escalation as what happens when you ignore him, and ends on a card that says what it is.
- **v3** (46 s) is v2 with the new character: the 2.5D rig from `design/f-character-25d/noodle/` (the same code as `core/noodle/`), animated with `design/g-animation/motion.js`. Same shots, timing, camera, captions and sound as v2; only Noodle changed.

## Render

```sh
cd video
npm install            # once: puppeteer-core, which drives the Chrome you already have
node render.mjs --v2   # v2: writes out/noodle-launch-v2.mp4 and out/contact-v2.png (about 20 min)
node render.mjs --v3 --final   # v3: writes out/noodle-launch-v3.mp4 and out/contact-v3.png
node render.mjs        # v1: writes out/noodle-launch.mp4 and out/contact.png (about 12 min)
```

Times are for 16 cores. `--v2` and `--v3` work with every option below; each writes its own `frames-v2/`, `stills-v2/`, `sfx-v2.wav`, `contact-v2.png` (and the same with `-v3`), so the versions never overwrite each other. v3 uses v2's encoding and sound settings. `--final` encodes with libx264 as described below; without it the encode is a quick NVENC draft. The render refuses to start while another render or a headless Chrome runs; `--force` starts anyway. Options, passed after `node render.mjs`:

| Option | What it does |
| --- | --- |
| `--still 3.2,9,21.5` | Only render PNG stills at those seconds into `out/stills/`. Use this while working on a shot. |
| `--workers 8` | Number of Chrome instances rendering in parallel. Defaults to cores minus four, at most 12. |
| `--keep` | Keep the PNG frames in `out/frames/` after encoding. |
| `--encode-only` | Skip the frames: re-make the sound, the mp4 and the contact sheet from the frames already in `out/frames/` (needs an earlier `--keep`). |
| `--from 0 --to 720` | Only render frames in that range (frame numbers). Useful for encoder tests. |

Chrome is expected at `/usr/bin/google-chrome`; set `CHROME=/path/to/chrome` to use another one. Both outputs are 1920x1080, 60 fps, H.264 high profile, yuv420p, AAC at 48 kHz.

Encoding differs. v1 uses temporal film grain at CRF 19 with `-tune grain` (about 111 MB). v2 uses a static luma dither (`noise=c0s=3:c0f=u`), CRF 19, `-preset slower` and `aq-mode=3` (about 15 MB). The dither matters: without it the dark gradients band visibly after compression; a static pattern costs the encoder almost nothing, temporal grain costs it everything.

## How it works

| File | What it does |
| --- | --- |
| `src/grid.js` | The 120 BPM beat grid, seeded randomness, typing rhythm. Shared. |
| `src/kit.js` | Easing, springs, the DOM builder, the 3D camera, the black glass (`soft` rims for v2) and the depth of field. Shared. |
| `src/v2/` | v2: `timeline.js`, `main.js` (the shots), `index.html`, `style.css` (captions, desktop, person, feature cards). |
| `src/v3/` | v3: a copy of v2's files with the new Noodle. `timeline.js` has v2's numbers unchanged; `acting.js` holds his performances (one animation per shot he is in, keyed to v2's beats); `main.js` draws him with the rig. |
| `src/timeline.js` | **The v1 timeline.** Shot boundaries, every timed event (typing, pose changes, selections, the countdown), and `cues()`, the list of sound cues built from those same numbers. |
| `src/main.js` | The v1 picture. `renderFrame(n)` puts the page in the exact state of frame `n`. No clocks, no CSS animations, all randomness seeded. |
| `src/noodle.js` | The old Noodle (v1 and v2) drawn in code, ported from `tools/noodle.py`, with pose blending so he can spring from upright to lean to slump and overshoot on the way. |
| `src/style.css` | Fonts and the materials (black glass, cards, tiles). |
| `audio/synth.mjs` | Synthesises every sound from oscillators and filtered noise, adds a small reverb, limits and normalises to -1 dBFS peak. `node audio/synth.mjs` writes just the WAV. |
| `render.mjs` | `--v2` picks the version. Serves the project root, renders frames in parallel headless Chrome, synthesises the sound, encodes with ffmpeg (adding fine luma grain), makes the contact sheet. |

In v1 and v2 the character art comes straight from `core/assets/*.svg`; v3 draws him with the rig every frame. The fonts are from `core/fonts/`. JetBrains Mono (OFL, licence in `fonts/`) is used for the mono cards.

The grid is 120 BPM: one beat is 0.5 s, 30 frames. All cuts land on whole or half beats. Picture and sound both read the version's timeline, so moving an event there moves its sound with it.

## v2 shot list

Times are seconds (beats in brackets). Captions are plain statements; Noodle's own lines come from `core/copy.js`.

| # | Time | Shot | On screen | Sound |
| --- | --- | --- | --- | --- |
| 1 | 0.0 to 7.0 (0 to 14) | **The desktop.** A whole GNOME-style screen, tilted in the dark: top bar with the clock, an editor with code appearing, a chat window. A gold ring lands on Noodle's indicator and the rest of the screen dims. At 4.25 s the camera pushes into the bar and lands on him; he hops. | "This is Noodle." / "A break reminder that lives in your top bar." · `Thu 3 Dec 09:12` · `50m` · `NEXT BREAK IN 50 MIN` | soft key clicks per code token, tick when the ring lands, push whoosh, tick on arrival, blinks |
| 2 | 7.0 to 16.0 (14 to 32) | **You sit, he slumps.** A person at a desk on the left (spine drawn in yellow, turning red), Noodle on the glossy floor on the right. Both go upright, lean, slump together while the sitting counter runs to 48. | "The longer you sit," / "the more he slumps." · `YOU` · `NOODLE` · `SITTING 01 MIN · BREAK AT 50` to `48 MIN` · his lines: "Spine like a breadstick." / "I'm still mostly upright. Mostly." / "I am becoming a croissant." | thud on the cut, a soft tick per minute, a squish on each pose change, blinks |
| 3 | 16.0 to 21.5 (32 to 43) | **Break's due.** The top bar again, indicator says `now`. Noodle drops out of the bar and a card types itself under it. The gold selection goes to snooze and presses it. | "Break's due." / "He asks nicely." · `50 MIN SITTING · BREAK IS DUE` · "Psst. Down here." · "That's 50 minutes. Stand up with me for 5?" · `Start break` · `5 more minutes` · then "You ignore him." | pop and whoosh as the card lands, a key per letter, ticks on the selection, a press |
| 4 | 21.5 to 24.5 (43 to 49) | **He gets louder.** The five level tiles slide past, each with how late you are; colour drains as the selection climbs. | "So he gets louder." · `01 HEADS-UP` `IN 2 MIN` · `02 NUDGE` `DUE NOW` · `03 NAG` `+3 MIN` · `04 PRESSURE` `+8 MIN` · `05 TAKEOVER` `+15 MIN` · his line for each level | whoosh, rising ticks, the tension riser starts |
| 5 | 24.5 to 26.5 (49 to 53) | **Final notice.** Grey screen, red edges, Noodle draped over the card's corner sweating (drops fall outside the card), countdown with camera kicks. | `LEVEL 4 OF 5 · 8 MIN OVERDUE` · "FINAL NOTICE." · "One of us has to stand up, and I do not have legs." · `Takeover in 0:03` to `0:00` | thud, louder count per beat, drips, riser to the cut |
| 6 | 26.5 to 29.0 (53 to 58) | **Takeover.** GET slams in, UP. on the half beat. | "GET UP." · `TAKEOVER · IGNORED FOR 15 MINUTES` · "He takes over the screen until you stand up." | big hit, smaller hit, tick |
| 7 | 29.0 to 34.0 (58 to 68) | **You stand, he stands.** Same two-figure frame as shot 2: the person stands and reaches up, Noodle springs tall, sparkles. The sitting bar empties and turns mint. | "You stand up." / "So does he." · "Reach up. Like me. Higher." · `SITTING 48 MIN` then `BREAK TAKEN · NEXT ONE IN 50 MIN` | whoosh and boing, shimmer, three rising plucks on the reset, blink |
| 8 | 34.0 to 41.0 (68 to 82) | **Features.** Four hard-cut cards, each a glossy tile with a small moving icon, a mono title and one plain line. | `EYE BREAKS` "Every 20 minutes, look away for 20 seconds." (eye blinks, looks away) · `WATER, COUNTED` "One click per glass. Goal: 8 a day." (glass fills) · `STREAKS` "Days in a row you took your breaks." (6 becomes 7) · `QUIET ON CALLS` "Mic or camera on? He waits until you hang up." (Noodle in headphones pops up) | a tick on every cut, plus blink, drip, tick, pop for each icon |
| 9 | 41.0 to 46.0 (82 to 92) | **End card.** Noodle pops up with a warm bloom, blinks, fade to black. | "Noodle" · "A break reminder that lives in your top bar." · `FREE AND OPEN SOURCE · GNOME TODAY, MORE PLATFORMS COMING` | warm chord with sub and shimmer, tick, blinks |

## v3: where the new Noodle is

The film is v2's, beat for beat (see the v2 shot list above). The old character was a yellow noodle with a face; the new one is a person-shaped Noodle with a round head, a mint tee, jeans and gloves, about as tall as the person in shots 2 and 7. Each place he appears, and what changed:

| # | Time | v2 | v3 |
| --- | --- | --- | --- |
| 1 | 0.0 to 7.0 | The small upright noodle in the top bar indicator; hops when the camera lands, blinks. | The rig's own top bar icon (`renderTray('fresh')`, his head) at the same size; same hop, glow and blinks. |
| 2 | 7.0 to 16.0 | Upright, lean, slump on the glossy floor with a reflection, springing between poses. | Feet on the same floor spot, 480 px tall: `fresh` (chest out, fists on hips), a lean (the rig's in-between of neutral and slump, bored face) at 10.0 s, `slump` at 12.75 s, then a lower sigh. Squash on each change, breathing, reflection and warm glow as in v2. |
| 3 | 16.0 to 21.5 | Hangs upside down out of the top bar beside the card, sways, droops on snooze. | Drops out of the bar and lands sitting on the card's top edge (right end, under his indicator), legs over the front, wagging his finger while it types (`seated` legs with `due`'s arm). On snooze he is surprised, then sulks with his hands in his lap. |
| 4 | 21.5 to 24.5 | A different drawing in each level tile, a small icon in the quote pill. | Tiles: the lean, `due` with his question mark, `watch` (tapping his watch), `late` (clutching his head, sweating), and `fresh` with a deadpan face. The pill shows his top bar icon for the level (heads-up, due, late). |
| 5 | 24.5 to 26.5 | Draped over the card's top-left corner, sweat dripping outside the card. | Standing just left of the card in `late`, trembling harder as the count runs out; a drop flies off his head on each drip sound, away from the words. |
| 7 | 29.0 to 34.0 | Springs from the slump to a full stretch, sparkles. | From the slump through `reachMid` to `reach` on the first beat, up on his toes (`reachHi`) on "Higher.". Same sparkles. |
| 8 | 39.25 to 41.0 | Noodle in headphones pops up by the mic tile. | `held` (headphones, finger to his lips) pops up on the tile's bottom corner. |
| 9 | 41.0 to 46.0 | Pops up above the name with a warm bloom, blinks. | Pops up the same way (`neutral`), waves once at 42.25 s, settles, blinks. |

Shot 6 (GET UP.) has no character, as in v2.

## v1 shot list

Times are seconds (beats in brackets).

| # | Time | Shot | On screen | Sound |
| --- | --- | --- | --- | --- |
| 1 | 0.0 to 2.0 (0 to 4) | **Black glass.** Fade up on glossy black folds; a light streak crosses; a warm out-of-focus dot hints at him. | nothing | low whoosh with the streak |
| 2 | 2.0 to 6.0 (4 to 12) | **The top bar.** Macro camera glides along a dark GNOME top bar, past the clock, and lands on the indicator at 4.5 s. Noodle hops when found, blinks; 48m rolls to 47m. | `Thu 3 Dec 14:02`, `48m`, `47m` | glide whoosh and thud, tick on arrival, blink pips, tick on the roll |
| 3 | 6.0 to 13.0 (12 to 26) | **Posture.** Noodle on a glossy floor with his reflection. Minutes run 04 to 49; he springs upright to lean (8.0 s) to slump (10.0 s), with squash and overshoot. His lines rise in word by word. | `MINUTE 04 / 50` counter and bar; "Spine like a breadstick. Enjoy it." / "A slight lean. Nothing to tell your mother about." / "I am becoming a croissant." | thud on the cut, a soft tick per minute, rubbery squish on each pose change, blinks |
| 4 | 13.0 to 18.0 (26 to 36) | **The nudge.** Extreme close-up as the card types itself; camera follows the caret, then pulls back to the whole card while Noodle drops in from the top bar on a spring. A gold selection lands on Start break, then jumps to snooze, which gets pressed. | `MINUTE 50 · BREAK IS DUE`, "Psst. Down here.", "That's 50 minutes. Stand up with me for 5?", `Start break`, `5 more minutes` | pop on arrival, one key click per typed letter, ticks on the selection, a press |
| 5 | 18.0 to 21.0 (36 to 42) | **Escalation.** Glossy tiles slide past in 3D with motion blur; the gold selection climbs the levels, colour drains as it goes. A pill underneath quotes him. | `01 HEADS-UP`, `02 NUDGE`, `03 NAG`, `04 PRESSURE`, `05 TAKEOVER`; "Two minutes. Wrap up the sentence." / "Psst. Down here." / "Hi. It's me. Your spine." / "FINAL NOTICE." / "GET UP." | whoosh, rising ticks per level, the tension riser starts |
| 6 | 21.0 to 23.5 (42 to 47) | **Final notice.** Greyed screen, rays, red edges pulsing; Noodle draped over the card sweating; the countdown punches down each beat with a camera kick. | `LEVEL 4 OF 5 · 8 MIN OVERDUE`, "FINAL NOTICE.", "One of us has to stand up, and I do not have legs.", `Takeover in 0:04` to `0:00` | thud, a louder tick per count, drips, the riser climbs to the cut |
| 7 | 23.5 to 25.5 (47 to 51) | **Takeover.** "GET" slams in on the hit, "UP." on the half beat after; shake, flash, reflection. | "GET UP.", `TAKEOVER · IGNORED FOR 15 MINUTES` | big hit, smaller hit, tick |
| 8 | 25.5 to 28.0 (51 to 56) | **Reach up.** Noodle springs up from below at full length; lines pop in on the beat; sparkles. | "Reach up." / "Like me." / "Higher." / "Pretend the ceiling owes you money." | whoosh and boing, three rising plucks, shimmer, tick |
| 9 | 28.0 to 34.0 (56 to 68) | **Mono cards.** Hard cuts on black, tiny glyph of Noodle beside each. | `EYE BREAKS, EVERY 20 MIN` · `WATER, COUNTED` · `STREAKS` · `QUIET WHILE YOU ARE ON A CALL` · `FREE AND OPEN SOURCE` · `NOODLE` · `NOODLE` (centred) · `NOODLE / STAND UP WITH ME` | a crisp tick on every cut |
| 10 | 34.0 to 34.25 (68 to 68.5) | Black. | | |
| 11 | 34.25 to 38.0 (68.5 to 76) | **The mark.** Noodle pops up out of nothing with a warm bloom, blinks twice, fade to black. | `NOODLE` | warm chord hit with sub and shimmer, blink pips |
