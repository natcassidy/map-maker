# Meridian: the next round of changes

You are working in the `map-maker` repo, on **Meridian**, the map app in `app/` and `engine/`. Read `AGENTS.md` and `PLAN.md` in full before anything else. This file says what to build next. Where it disagrees with those two, this file wins, because the owner has read it and sent it to you. The decisions it changes are listed below.

## The goal

The owner makes documentary videos in the style of Johnny Harris and edits in DaVinci Resolve. **Meridian should replace After Effects for map shots. It should not replace Resolve.** Cutting, sound, titles and colour grading stay in Resolve.

It must stay easy enough for somebody who is not a programmer or a motion designer. When easy and powerful conflict, easy wins.

An earlier agent rebuilt six map sequences from Johnny Harris's "Why China Will Never Surrender the South China Sea" in today's Meridian. The list below is what was missing. You cannot see that video, so each part describes the effect in words.

## What you have been given

These sit beside this file, in `design/next/`:

| File | What it is |
|---|---|
| `start.patch` | Working code for the first half of Part 1. Made against `main` at `87811b0` and checked: it applies, and a test frame of `clips/1-egypt.json` stayed identical |
| `before-after.png` | Left: Meridian today. Right: the look to aim for |
| `test-maps/scs-*.json` | The six rebuilt sequences. They use `look: 'doc'` and `noname`, so they need the patch |

If any of these is missing, say so and carry on. The values you need are also written out here.

## How to work

- Make a branch called `next-round` from the newest `main`. Do not push to `main` or merge without the owner's yes.
- **One part at a time, in this order. Stop at the end of each part**, show the owner stills or a short clip, and wait for their answer.
- Commit at the end of each part, so that any one part can be undone.
- Try each change once in the real app and look at the picture. The owner does not want big test suites, GitHub checks, signing or installers. Do run the existing `npm test` in `app/` before each stop, and update tests that fail only because something was changed on purpose.
- Use plain words on screen, as in the rest of the app. No "keyframe", "layer", "easing", "polygon" or "opacity".
- `engine/engine.js`, `app/main/maps.js`, `app/main/video.js`, `app/ui/maps.js` and `app/ui/style.css` are shared with Excerpt (`quotes/`). Run `npm run test:quotes` if you change them.
- Update `AGENTS.md` and `PLAN.md` in the same commit as the change they describe.

### Rules of the engine that must stay true

- `frame()` depends only on its inputs. The same clip and time always give the same picture, because several windows draw one video.
- Maps saved before your change must open and look the same as before.
- Everything new must also work in the see-through export (`clear: true`).
- `copyShots` copies marks only one level deep. A list inside a mark, such as `then` in Part 3, must be replaced and never changed in place, or Undo breaks.
- Sizes scale from a frame 1280 wide (`u = W / 1280`). Never hard-code pixels.

## Decisions this changes

The owner agreed to these by sending you this file. Record them in `AGENTS.md` under "Decisions already made".

| Before | Now |
|---|---|
| Four looks | Five. The new one is Documentary |
| Five tools | Six. The new one is Area |
| One typed time for each thing | Still one time for when it appears. Each "Then" step also has one time. No end times or durations |
| No timeline | Still no tracks. The play bar shows shots and moments, and they can be dragged |
| The camera always travels between shots | A shot may also start with a cut |
| Freehand drawing out of scope | Still out. An Area is clicked point by point, like a route |

Still true: no keyframes, no easing curves, no layers panel. Also still out of scope: sound, historical borders, going online, vertical video, other computers.

---

## Part 1: The Documentary look, and names

**Why:** the biggest improvement for the least work.

1. Apply `design/next/start.patch`. It adds:
   - The look `doc`, with blue sea, warm land, thin dark outlines, no folds and no dimming.
   - `edgeW: [main, small islands]`, an optional line width for each look. Looks without it keep 3.4 and 1.5.
   - `noname: true` on a highlight, which leaves its names off the map and frees their space for others.
   - Provinces in `tools/export.py`. Until now it did not load them, so clips with provinces came out without those highlights.

   The look, in case the patch does not apply:
   ```js
   doc: { name: 'Documentary', water: '#6C9FC0', ring: ['#76A8C7', '#86B4CF', '#A0C6DA'], tint: ['#DCCBA0', '#D8C698', '#E1D1A9', '#DAC99D'], coast: '#2E2A20', border: 'rgba(60,45,28,.38)', river: '#6C9FC0', sea: ['#E6F1F7', 'rgba(70,118,150,0)'], text: '#2B2418', halo: 'rgba(238,226,196,.8)', hl: ['#7A2E27', '#2F5E4C', '#5E3460', '#33427E', '#94801F'], line: '#D8342A', pen: '#A3200F', edge: 'rgba(24,18,10,.8)', edgeW: [1.5, .8], relief: 1, paper: .26, vig: .5, dim: ['#3A2810', 0], hla: .74 }
   ```
2. **Tidy the sea round tiny islands.** The pale rings (`K.ring`, widths 44, 27 and 12 in `base`) turn small islands into big blurry dots. In `doc`, make them much smaller round islands only a few pixels wide, so a reef reads as a small bright speck.
3. **Put Documentary first in the look picker** (`Shot` in `ui/Panel.jsx`), and make it the look of new maps (`empty`, `zoomIn`, `goFrom` and `lightUp` in `ui/maps.js`). `lightUp` also reads its colours from `looks.field`: change that too. Make its button picture with `app/tools/pictures.py`, which needs a `doc` entry in `HL`. Do not change the four examples or Excerpt's looks.
4. **A "Show names" switch** on every highlight in the panel, stored as `noname`. Names start off when somebody highlights a state or province whose country is already lit, because they pile up on top of the country's name.
5. **Any colour.** After the five swatches, add "Other colour", using the Mac's own colour picker (`<input type="color">`). Show the last five custom colours used in this map. `setLook` already leaves colours alone when they are not from the old look's palette: keep that.

**Done when**
- `scs-4-front-line.json` at 14.8 s and `scs-3-dash-line.json` at 10.8 s look like the right side of `before-after.png`, or better.
- One old clip in each of the four looks gives the same picture as before.
- A highlight can be given a colour that is not in the palette. It survives saving, reopening and changing the look.

**Stop.** Show the owner stills of the six test maps.

---

## Part 2: Easier to understand and to time

**Why:** the owner said they did not understand the map page at first. And nobody can see when anything happens, because the play bar is a plain slider.

1. **A play bar that shows the clip** (`ui/Shots.jsx`).
   - Behind the slider, one block for each shot, as wide as its seconds, with its name if there is room.
   - A small tick for each thing that appears, in its own colour, with its name when pointed at.
   - Clicking a tick picks that thing, as clicking its line on the card does.
   - Dragging a tick sets when it appears, through `setAt`. It cannot leave its shot. The time shows while dragging.
   - Dragging the line between two blocks changes the length of the shot before it, through `setSecs`.
   - Keep the typed boxes. Keep the bar one row high. Arrow keys must still work.
2. **Say when a card holds more than it shows.** The list on a card scrolls, but nothing says so. Show "+ 4 more" at the bottom.
3. **Rename a shot** by clicking its name on the card.
4. **Open a map by clicking its name** on the first screen, not only its picture.
5. **A first-time guide on the map page.** Three short notes, one at a time, pointing at the real thing:
   - The map: "Drag to move. Click a country to add something."
   - The cards: "Each card is one shot. The camera travels from one to the next."
   - The play bar: "This is when things happen. Drag a mark to match your voiceover."

   Each has "Next" and "Skip". They show once and can be opened again from the Help menu. Keep whether they were seen outside the map files.

**Done when**
- The Hormuz clip (`clips/6-hormuz.json`) can be retimed using only the play bar.
- Everything still fits in a window of 1080 x 700.

**Stop.** Ask the owner to open the app and say where they hesitate. Write that in `PLAN.md`.

---

## Part 3: Things that act

**Why:** this is the largest gap. Things can only pop up and fade out. To "move" the Nationalist flag in the test map, it had to be removed and a second one added.

### 3a. How a marker arrives

A choice called "How it arrives", stored as `how`. Missing means it pops up, as today.

| On screen | `how` | What happens |
|---|---|---|
| Pops up | missing | As today |
| Flies in | `'fly'` | Comes from the nearest edge of the frame and slows down into place, in about 1.2 s |
| Comes out of another marker | `'from'`, with `src: markId` | Starts behind that marker and slides out, in about 0.7 s |

### 3b. "Then..."

Under "Appears" in the panel, a button "Then...". It adds a step, with one time each:

```js
then: [
  { id, do: 'move',  shot: shotId, at, lon, lat },   // glides there in about 1.2 s
  { id, do: 'color', shot: shotId, at, color },      // flashes bright, then settles, in about 0.6 s
  { id, do: 'pulse', shot: shotId, at },             // a pale ring grows and fades, twice
  { id, do: 'away',  shot: shotId, at },             // fades out in half a second
]
```

| Step | Works on |
|---|---|
| Move to... | Markers and labels |
| Change colour | Everything |
| Pulse | Markers and highlights |
| Go away | Everything |

- `at` is in seconds from the start of the shot in `shot`, like a mark's own `at`. On screen it is seconds of the clip.
- `shot` is the shot's id, not its number, so moving shots about does not break it. If that shot is deleted, delete its steps too. `fresh` in `ui/maps.js` gives shots and marks new ids: carry `shot` and `src` over to them.
- For "Move to...", the maker clicks the map to say where. While the marker is picked, show a faint copy at each place it goes to, which can be dragged.
- Steps show as ticks on the play bar and as lines on the card of their shot. They can be dragged and typed like the rest.
- "Goes away" (`until`) stays for old maps and still works.
- Teach `plan`, `shortest`, `relength`, `share`, `followShots` and `swap` about steps. In `relength`, a step keeps its second of the clip, as a typed time does.
- `taken` must keep names clear of every place a marker goes to in that shot, or names will jump.
- `frame` puts the marker's place, colour and ring for that moment into the mark it hands to `render`. Keep `render` simple.

### 3c. Badges and connectors

1. **Shape:** "Round" or "Octagon", stored as `shape: 'octagon'`. The octagon has a thick black outline, and its words sit on a black strip underneath, in white capitals.
2. **Flags of countries:** "Use a flag" beside "Use my own image", with search. Bundle one public domain or openly licensed set, and note the licence in `data/SOURCES.md`. Store the picked flag in `img`, as own pictures are.
3. **"Link to..."** on a marker: click a place, and a thin line with one bend draws itself from the marker to there. Store it as a normal line with `link: markId` and `elbow: true`. If the marker moves, the line follows.
4. **Glow** for routes: a switch, stored as `glow: true`. The line gets a bright core and a soft halo. This is the golden trade route effect.

Raise the file format to 4 in this part and describe it in `AGENTS.md`. Formats 1 to 3 must still be read. `app/main/maps.js` is shared: raise the number for Meridian only. `test/borders.mjs` checks for 3.

**Done when**
- `scs-2-french-claim.json`, remade in the app: the French flag flies in as an octagon, then two bent lines draw to the islands.
- `scs-4-front-line.json`, remade with **one** Nationalist marker that moves three times.
- Undo, moving a shot, deleting a shot and "Make a copy" all keep the steps right.

**Stop.** Show the owner both clips.

---

## Part 4: Areas

**Why:** only land that is already in the data can be coloured. Claims on the sea, zones of influence and front lines cannot be shown.

A sixth tool, **Area**. Click round the edge and double-click to finish, as with a route. Points can be dragged, added and removed.

```js
{ id, kind: 'area', pts: [[lon, lat]], color,
  over: 'sea' | 'land',                     // missing: both
  edge: 'line',                             // missing: soft
  how: 'spread' | 'grow' | 'sweep',         // missing: fades in
  from: 'n' | 'e' | 's' | 'w' | [lon, lat], // where it starts
  text }
```

| On screen | `how` | What happens |
|---|---|---|
| Fades in | missing | Half a second |
| Spreads across | `'spread'` | A wide soft edge travels across it from one side, in about 2 s |
| Grows from a point | `'grow'` | Grows outwards from a place, in about 1.5 s. "Go away" shrinks it back |
| Sweeps through | `'sweep'` | A soft band crosses it and leaves nothing behind, in about 2.5 s |

- Draw it on the flat map before the tilt, over the land and under the outlines of highlights, so that it lies on the ground.
- "Only over the sea" is the useful default when most of the area is water. Cut the land out using the shapes the engine already has.
- The edge is smooth between points, with a closed version of the curve in `curve`.
- An area can have "Then" steps, words, and its own tick on the play bar.
- Colour must look right on the blue sea and in the see-through video. Do not use a blend that needs the map underneath.
- Soft edges cost time. Measure a 1080p export with and without an area, and tell the owner the difference.

**Done when**, in `scs-3-dash-line.json`:
- The South China Sea turns deep blue, spreading from north to south.
- A red band sweeps south from China, and the nine dashes appear as it passes, using their typed times.
- In `scs-5-expansion.json`, a see-through red zone grows out of Japan and shrinks back.

**Stop.** Show the owner both clips.

---

## Part 5: The camera

1. **Steeper tilt.** A choice on each shot: "Flat", "Gentle" (as today) and "Low". Store it as `angle: 'low'`, and keep `still` for old maps. Low is about 45 degrees.
   - The flat map must be drawn larger, or the corners go empty. `room` allows 1.12 by 1.18 for export, which only fits 20 degrees. With the camera distance `F = 1.6`, these are the least that will do:

     | Tilt | Width | Height |
     |---|---|---|
     | 20 | 1.07 | 1.14 |
     | 30 | 1.11 | 1.29 |
     | 40 | 1.17 | 1.53 |
     | 45 | 1.21 | 1.72 |

   - Use one size for the whole clip, from its steepest shot. A size that changes during a move would redraw everything in every frame. Clips without a Low shot must keep today's size, so that they stay as fast and look the same.
   - The preview has its own margins, `MW` and `MH`.
   - Clicking, dragging and `sees` work out the tilt from `tiltFor(cam.deg)`. They must use the shot's own angle.
   - The far edge may look soft. If it does, fade it gently into haze.
2. **Cut.** Between two cards, a choice of "Travel" or "Cut". Store it as `cut: true` on the later shot. `travel` is 0, names are there at once, and things leaving with `until` go at once. Guard against dividing by `o.travel`.
3. **Stay here.** On the "Next shot" card, a button that adds a shot with the same view, for when only the marks change. Start it from where the drift has got to, or the camera slides back a little.

**Done when** one clip cuts from a flat wide view of the region to a Low view of the Spratly Islands, stays there for a second shot, and has no empty corners at 1080p and 4K.

**Stop.** Show the owner the clip.

---

## Part 6: Better starting points

**Why:** the first screen offers three sentences. They are the best teaching the app has.

Add two, in the same style, each with its own preview:

- **"[France] claims [Paracel Islands]"**: lights up the country, its flag arrives, a line draws to the place, and the place is named.
- **"Spread from [Japan] to [Korea], [Philippines], [Indonesia]"**: lights up the first, then the rest in order of distance, a third of a second apart, in one colour with names off.

Every sentence must give a clip that could go into a video unchanged. If five sentences crowd the smallest window, show three and "More ideas".

**Stop.** Ask the owner which one they would really use.

---

## Part 7: Better ground

This needs about 1.2 GB of downloads. On the owner's Mac, `python3 tools/fetch_data.py --from ~/Downloads` reuses what is there. Ask before downloading the rest. It touches only `tools/`, `engine/data/` and one place in the engine, so it can be done at any time after Part 1.

1. **The sea floor.** The elevation file already holds ocean depth. `heights()` in `tools/build_relief.py` sets everything that is not land to 0, and tiles without land are skipped. Build a second, separate set of pictures for the sea. Do not mix it into the land set, because the old looks draw flat water. Levels 0 to 4 are enough.
   - Show it in `doc` only, through a new look value `floor`.
   - Aim for faint ridges and trenches, much quieter than the mountains, with shallow water a little lighter. Names on the sea must stay easy to read.
2. **Sharper mountains in Asia.** `SHARP` in `tools/fetch_data.py` lists the sharp squares. None of them is in East or South-East Asia. Add the squares covering 90 to 150 E and 15 S to 60 N. Check how NOAA names the squares at and south of the equator before you download them.
3. The mountain pictures take 24 MB now. **Tell the owner the new size before you commit it.** If it more than doubles, offer level 5 only for Asia.
4. Run `python3 tools/check_geo.py`. Export one zoom and one pan in 4K, and look for seams and pops.

**Stop.** Show before and after stills of the South China Sea and of Japan.

---

## Not now

Good ideas for later. Do not start them:

- Timing things to a transcript of the voiceover.
- Pinning pictures, satellite images and old maps to the map.
- Joining Meridian and Excerpt into one app.
- Historical borders and dates.
- Separate files for map, marks and names in Resolve.

If something you build now would make one of these harder, say so.

## Known things about the test maps

- The dashes, the trade routes and the order in which provinces fall were placed by eye. They test the app and are not history.
- They show Taiwan apart from China. If you make clips for the owner to publish, tell them about any disputed land shown, as `AGENTS.md` says.
- Flags inside them are simple drawings, to be replaced by the real set from Part 3.

## Your first message

Do not write code yet. Reply in plain English, in under 200 words:

1. What you will do in Part 1.
2. Anything in this file that does not match the code you found.
3. Any question you need answered before you start.
