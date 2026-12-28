# Round 1: the style position

**Sources** (S); everything unmarked is my craft judgement, including the ranking and timings.
- S1: Harris's own [How I Make My Maps](https://rosetta.to/u/johnnyharris/how-i-make-my-maps), read as a summary of an auto-transcript. Keyframes include **bearing and pitch**; position holds still at key points while pitch shifts slightly; bearing is delayed so the camera orbits; place labels get stripped.
- S2: [No Film School, Vox-style maps](https://nofilmschool.com/how-create-vox-style-map-animations-after-effects): desaturated map, vignette, film grain, 10fps stepping.
- S3: [Adobe forum](https://community.adobe.com/t5/after-effects-discussions/how-does-johnny-harris-do-this-mask-reveal-animation-in-after-effects/td-p/15191636): users guessing how his WW2 occupation spread works. Accepted answer: a patterned copy revealed by a mask.

## 1. The shots, most needed first

1. **Push in.** Wide region to one country filling about half the frame height. 3s. Fast start, long settle (peak speed about 30% in). Tilt goes 0 to 25°; a 4° turn starts 0.4s late. *Feels good because* it lands into a drift, not a stop.
2. **Light up a country.** Outline draws (0.6s), fill soaks in (0.5s), neighbours darken, name arrives last. Mountains stay visible through the colour.
3. **Mark it.** On a held map, a rough circle, arrow or underline draws in 0.4s, then a short label. The line wobbles and varies in thickness. Hold 2s. Like a person pointing.
4. **Follow a route.** Line draws over 3 to 5s, easing at both ends. Camera travels with it, line tip about 40% across frame. Place names appear as the line reaches them.
5. **Spread.** Colour grows from a point with a ragged, inky edge, 2 to 4s.
6. **Light up a group.** Countries land 0.3s apart; the camera eases out to fit them.
7. **Pull back.** 3 to 4s, revealing something *already lit*.

## 2. Version 1, honestly

**Good:** Field notes and After dark have a real mood. Spaced capitals for land and italics for sea are correct. The step cards match how a story is told.

**Template tells:**
- **The camera is dead for about 10 of 13 seconds.** Only "Fly to Egypt" moves it, then it stops cold. Biggest problem.
- **The paper is stuck to the screen.** In `engine.js`, folds and grain are drawn at fixed screen positions, so the map slides *under* its own creases. Filter, not object.
- **Highlight is an orange circle growing out of the middle.** That is a slideshow wipe. The fill is flat and opaque, with a hard sticker shadow.
- **The route draws at constant speed**, with a clip-art arrowhead, while the camera sits still.
- **Label clutter.** The opening frame names about a dozen countries, though the story needs Mumbai, Rotterdam and Egypt.
- **The Suez Canal tag is a software tooltip.**

**Missing:** tilt, turn, terrain, directional light, hand-drawn marks, overlap between steps (each waits for the last).

## 3. Must-haves

1. Camera with tilt, turn and permanent drift. Draw the map flat, then tilt it as a WebGL plane; names stay upright. No 3D mountains.
2. Terrain shading under every look, lit from the top left. Cap zoom where the free data goes soft.
3. Folds and paper locked to the map. Only film grain and vignette stay on the screen.
4. "Mark a spot" with three choices: **Label, Circle, Arrow**.
5. "Light up" rebuilt: outline, then fill, blended over terrain.
6. "Spread from a point" as an option inside Light up, for countries and states.
7. Route with a following camera.
8. Automatic label diet: only places used in the steps, plus at most three neighbours and one sea.

**Cuts to pay for it:**
- Six looks become three: Field notes, After dark, Newsprint. Dossier is a muddy Field notes, School atlas fights every highlight, Clean looks generic.
- Six tiles become four: Fly to a place (with "Pull back" inside), Light up (one or many), Draw a route, Mark a spot.
- "Fade everything else" checkbox: always on.
- Dotted line, grid lines, Square shape, 60fps.
- "Just the graphics": later. Graphics tied to a moving map camera rarely sit on footage.

## 4. Automatic defaults

- **Drift:** every hold keeps pushing 1% per second and turning 0.3° per second, continuing the previous move.
- **Overlap:** each step starts 0.3s before the last one ends.
- **Order:** camera, then shape, then words.
- **Framing:** subject slightly off centre, leaving room for its label. Tilt 0° at world scale, 25° at country scale.
- **Colour:** one accent per clip, muted base.
- **Texture:** hand-drawn marks and grain flicker at 12fps; the camera stays at full frame rate. Stepping everything at 10fps (S2) makes long camera moves stutter.
- **Tail:** two extra seconds of drifting hold on export, for cutting room.
- **Reading time:** warn if a label is up for under 1.5s: "This label may be too quick to read."

## 5. Where I expect a fight

The YouTuber will say "why is my map moving when I didn't ask it to?" The designer will want a "Camera motion" slider and all six looks.

I will hold: **drift and tilt are on by default, with no strength sliders.** Harris's walkthrough keeps a little pitch alive during holds (S1), and a beginner will never know a frozen frame is why their clip looks cheap. My one concession is a single switch per step, "Keep camera still".

If time is tight, cut looks before motion. Viewers forgive a plain map that moves well, not a pretty one that sits dead.
