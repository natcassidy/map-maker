# Map animation app: read this first

You are building a small Mac app that makes animated map clips for videos. The person who owns it is a solo video maker. They are not a programmer. They edit in DaVinci Resolve on an Apple Silicon MacBook.

Read this file, then `PLAN.md`. Do only the stage you were given, and stop at its gate.

## The goal, in the owner's words

- "A novice video editor could use easily to create beautiful map animations for videos."
- "It just needs to be able to create clips so that it can be imported into DaVinci Resolve."
- "This software does not need to be extraordinarily complex."
- "Just needs to make beautiful maps and really easy, like really easy."
- The look they want is the documentary map style of channels such as Johnny Harris.

When easy and powerful conflict, easy wins.

## What is in this package

| Path | What it is |
|---|---|
| `PLAN.md` | The three stages, split into tasks with checks |
| `prototype/run.py` | Opens the working prototype: `python3 run.py`, then http://127.0.0.1:8130 |
| `prototype/app.html` | The whole interface: markup, then one `Component` class |
| `prototype/engine.js` | The map drawing engine. No dependencies. This is the part to keep |
| `prototype/render_frames.py` | Renders a sample clip to PNG frames. Start the exporter from here |
| `prototype/test_prototype.py` | Clicks through the interface: 22 checks, all passing at handoff |
| `prototype/placeholder-borders.js` | Old, coarse borders. Replace in stage 1 and do not ship |
| `prototype/assets/relief-*.webp` | Invented mountains. Replace in stage 1 and do not ship |
| `prototype/preview-runtime*.js` | A small shim, with React inside, that lets `app.html` run here. Do not ship |
| `design/screens/` | How each screen should look |
| `design/review-notes/` | How the design was argued out. Background only. `r1` to `r4` are rounds |

The "YouTuber" in the review notes was simulated by an AI. It is not user research.

## Run the prototype before you write any code

1. Start it, choose "Or start with an empty map", and pick Route.
2. Click three or four places and double-click to finish. Drag the line to bend it. Choose the ship.
3. Add a marker. Drag the map and press "Pan to here". Press Play.

That is the product. Match how it behaves unless the owner says otherwise.

## What is fake in the prototype

- **Make video** shows a progress bar and creates no file.
- Maps vanish when the page reloads.
- The mountains were painted from memory. They are not elevation data.
- The borders are out of date. For example, Sudan still includes South Sudan.
- The city list is about 80 cities, typed by hand.
- Country keys are French words (`egypte`, `espagne`) because of the placeholder data. Replace them with ISO codes.
- "Meridian" is a placeholder name.

## Decisions already made

Do not reopen these without asking the owner.

- **A clip is a row of shots.** There is no timeline, no keyframes, no easing curves and no layers panel.
- **Five visible tools:** Move, Highlight, Route, Marker, Label. Clicking the map with Move opens a short menu offering the same things.
- **Moving the map never changes the clip by itself.** The app offers "Pan to here" (or "Zoom in to here"), "Change this shot" and "Go back".
- **The camera is never completely still.** It drifts gently, and tilts when close in. There are no sliders for this, only "Flat and still" on each shot.
- **Paper texture and folds belong to the map,** so they move and scale with it. They must never stick to the screen.
- **Routes are placed by hand.** They do not follow roads or railways.
- **Length is typed in seconds** to match a voiceover. Two spare seconds are added at the end, outside that number.
- **Four looks:** Field notes, After dark, Newsprint, Clean.
- **Plain words on screen.** Say "see-through background", not "alpha channel".

Out of scope for this version: Windows, mobile, a web version, accounts, vertical or square video, historical borders, freehand drawing, large icon libraries, road-following routes, sound.

## How a map is stored

```js
{ name, look: 'field' | 'night' | 'news' | 'clean', shots: [ {
    id, name, secs, still,                 // still = "Flat and still"
    cam: { lon, lat, deg },                // deg = how many degrees of longitude fit across the frame
    names: [countryKey],                   // faint background country names
    marks: [
      { id, kind: 'hl',    keys: [countryKey], color },
      { id, kind: 'line',  pts: [[lon, lat]], names: [stopName or ''], rider, follow, dash, color },
      { id, kind: 'icon',  icon, img, text, lon, lat, size, color },
      { id, kind: 'point', style: 'label' | 'circle' | 'arrow', text, lon, lat, rx, ry, color }
    ]
} ] }
```

Every mark also has:

- `name`: the line shown under the shot.
- `when`: `'moving'` or `'after'`.
- `until`: the number of the shot that removes it. Missing means it stays to the end.

If `color` is missing, the look's default colour is used.

## The engine

`window.MapCore` in `engine.js`:

- `frame(shots, seconds, look, options)` works out one moment: camera, visible marks, names. It depends only on its inputs, so the same time always gives the same picture. Keep it that way, because export relies on it.
- `render(canvas, frame)` draws that moment at whatever size the canvas is. Pass `{ clear: true }` in the options for a see-through background.
- `plan`, `total` handle timing. `hit`, `project`, `back` convert between screen and map. `fit`, `fitPts` choose a camera.

Things that will catch you out:

- **Clear the cache when exporting.** `render` keeps a base map in `canvas.__b` and stretches it during small camera moves. That is good for live preview, but it makes slow pans jitter in a finished video. Set `canvas.__b = null` before every exported frame.
- **Detail level switches at 50 degrees wide.** Coarser outlines are used beyond that. For export, always use the finest, or the coast may visibly change mid-zoom.
- **The projection is Web Mercator.** Tilt is faked by drawing the flat map in rows, 2 pixels high. Check for faint row lines at 4K.
- **Mark sizes scale from a 1280-pixel-wide frame.** Do not hard-code pixel sizes.
- **Hand-drawn circles and arrows change shape 12 times a second,** on purpose.
- **Fonts must be loaded before the first frame,** and must be packaged with the app. They are Barlow (interface) and Montserrat (map), both from Google Fonts.
- **At 4K the placeholder coast looks angular and the mountains and paper look soft.** The line work is already clean. Fixing the rest is the point of stage 1.

## Map data

All files are in the owner's `~/Downloads`. They were checked and are complete. Treat them as read-only.

| File | Use | Licence |
|---|---|---|
| `ne_10m_admin_0_countries.zip` | Countries | Public domain |
| `ne_10m_admin_1_states_provinces.zip` | States and provinces | Public domain |
| `ne_10m_populated_places.zip` | Cities | Public domain |
| `10m_physical.zip` | Coast, islands, rivers, lakes | Public domain |
| `ETOPO_2022_v1_60s_N90W180_surface.tif` | World elevation, 21600 x 10800 | CC0 |
| `ETOPO_2022_v1_15s_N60W135_surface.tif` | Sharper elevation, 45 to 60 N, 135 to 120 W | CC0 |
| `gshhg-shp-2.3.7.zip` | Very detailed coast, for the close zoom test | LGPL. Check the terms before shipping it |

Notes:

- The Natural Earth website's own download links were failing on 27 December 2026. `https://naciscdn.org/naturalearth/10m/...` worked.
- Natural Earth draws borders by who controls the land. Some are disputed. Tell the owner about any that affect their clip instead of choosing silently.
- If you use OpenStreetMap for close zooms, its credit must appear in the video.

## Working with the owner

- Use plain English. Show them clips and screens, not code.
- They judge how things look. You cannot pass a "looks good" gate for them.
- Ask before deleting anything, before changing a decision above, and before adding anything that costs money or needs an account.
- Say clearly what works, what is faked and what you did not test.
