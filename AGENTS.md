# Map animation app: read this first

There are two small Mac apps here for one person, a solo video maker who is not a programmer and edits in DaVinci Resolve on an Apple Silicon MacBook Pro:

- **Meridian** (`app/`) makes animated map clips. Most of this file is about it.
- **Excerpt** (`quotes/`) makes clips of a page with words highlighted on it, and of people and things cut out of photos. See "The quotes app".

More may follow. The list is in `PLAN.md`, under "Later: other tools like these".

Read this file, then `PLAN.md`. Do only the stage you were given, and stop at its gate.

## How much care to spend on testing and GitHub

The owner said on 28 and 29 December 2026: they run these apps only on their own MacBook Pro, will never give them to anyone else, do not care about CI/CD, and do not want a lot of time spent on testing. **Getting it working comes first, and it has to be easy to use and flexible.** So:

- Try what you changed once, in the real app, and look at the picture. Do not write big test suites or chase rare cases.
- **Nothing is built or checked on GitHub.** There was a job there that made the Mac apps. It failed too often, and on 29 December 2026 the owner said to drop it, whether it works or not. Do not bring it back.
- Do not work on signing, installers, updates, other computers or other people's needs.

## Where things stand

**The quotes app is built, with photo cutouts (29 December 2026), and the owner has not tried either yet.** It has only been run on Linux, never on a Mac, and no video from it has been put into Resolve. The owner ran `Install on this Mac.command` for the first time on 30 December 2026. It stopped at "Making Meridian": the Bash on a Mac is old (3.2), and reads a special character right after a name, as in `$NAME…`, as part of the name. Write `${NAME}…`. Mended, and run to the end with stand-ins for what a Mac has; whether it now finishes on the Mac is not known yet. When the owner reports something, write it in `PLAN.md` and fix it first.

About Meridian:

**All seven parts of the next round were built on 30 December 2026, and wait for the owner.** See "The next round" below, and what to ask them in `PLAN.md`. Nothing of it has been run on a Mac: not the colour picker, not how fast a video with an area, a Low shot or the sea floor is made there, and not how any of it looks in Resolve.

**Stage 3 is built, and waits for the owner.** Every check an agent can make has been made. What is left can only be done by people:

- The owner looks at one clip in each look (`clips/look-*.json`) and says yes or no.
- The owner puts a whole map and a see-through video in DaVinci Resolve. Nobody has recorded doing that, for any video from this project.
- Two or three YouTubers try it. `PLAN.md` has a sheet for watching them. Their problems come first after that.

**Reworked on 28 December 2026.** An agent looked at the app as a video editor would, and the owner said to rework the four worst problems: typed times, fading out, disputed borders, and names of seas and places. `PLAN.md` has the list, and what was found but not done.

Decided on 28 December 2026: **no paid Apple account.** The owner uses the app only on their own Mac. So do not add signing, and do not ask again unless they want to give the app to other people. A downloaded app is refused until "Open Anyway" is pressed in System Settings. That is why the apps are now made on the Mac itself.

When a gate is passed, a decision is made or a stage ends, update this section and the table below in the same change.

- Stage 1: on 28 December 2026 the owner said to go on to stage 2. They gave no notes on single clips.
- Task 3.1 now has something to work from: the owner used the app, and what stopped them is listed in `PLAN.md` under "What stopped the owner". Add to it when they report something.
- Stage 2: on the same day they said to do the last stage. They did not report making the two clips, and gave no list of places where they hesitated. Do not treat an agent's own trial as that list.
- **The app is in `app/`,** on top of `engine/`. See "The app" below. `prototype/` is kept untouched, as a reference. Do not fix things in it.
- To run it: `cd app && npm ci && npx install-electron && npm start`
- To test it: `npm test`. The suites run side by side, and in a pretend screen where there is none.
- **Only the owner's own Mac matters:** Apple Silicon, macOS 26 (they had 26.7.3 on 28 December 2026). Do not test on, or make room for, other Macs or systems.
- **To get both finished apps, the owner double-clicks `Install on this Mac.command`** in the main folder, on their Mac. It gets the newest version if the folder came from git, fetches Node if there is none, makes both apps with `app/tools/package.mjs` and puts them into Applications. An app made on the Mac itself should open without "Open Anyway"; nobody has seen that yet. The tests are run here, before you push.
- After changing the engine, the data or the exporter, run `python3 tools/check_geo.py`, export at least one clip that zooms and one that pans, run `tools/check_clip.py` on both (`python3 tools/check_clip.py clips/1-egypt.json out/1-egypt-1080p24.mp4`), and look at frames at full size. If you touched marks or the camera, also export one with `--clear` and run `tools/check_see_through.py whole.mp4 clear.mov`.
- To see a test clip without the app: `python3 tools/export.py --serve`, then http://127.0.0.1:8140/engine/?clip=1-egypt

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
| `app/` | The map app. See "The app" |
| `quotes/` | The quotes app. See "The quotes app" |
| `Install on this Mac.command` | Makes both apps on the owner's Mac and puts them into Applications |
| `engine/engine.js` | The real map drawing engine, from stage 1. No dependencies |
| `engine/data/` | Finished map data the engine reads. Built by `tools/`, so do not edit by hand |
| `engine/fonts/` | Montserrat and Barlow, packaged |
| `clips/*.json` | Eleven test clips, and one clip in each look (`look-*.json`), in the format under "How a map is stored". `6-hormuz.json` has typed times, a fade and names of seas. `7-french-claim.json` and `8-front-line.json` have markers that fly in, move and pulse. `9-dash-line.json` and `10-rise-and-fall.json` have areas. `11-cut-and-low.json` cuts to a Low view and stays there |
| `tools/export.py` | Clip to PNG frames to MP4. Also live preview and stills |
| `tools/check_clip.py`, `tools/check_see_through.py`, `tools/check_geo.py` | Checks for finished videos and for map data |
| `tools/fetch_data.py`, `build_geo.py`, `build_relief.py` | Rebuild `engine/data/` from the originals |
| `data/SOURCES.md` | Where the data came from, licences, disputed borders, how to rebuild |
| `prototype/run.py` | Opens the working prototype: `python3 run.py`, then http://127.0.0.1:8130 |
| `prototype/app.html` | The whole interface: markup, then one `Component` class |
| `prototype/engine.js` | The first version of the engine. Replaced by `engine/engine.js` |
| `prototype/render_frames.py` | Renders a sample clip to PNG frames. Replaced by `tools/export.py` |
| `prototype/test_prototype.py` | Clicks through the interface: 22 checks, all passing at handoff |
| `prototype/placeholder-borders.js` | Old, coarse borders. Replaced. Do not ship |
| `prototype/assets/relief-*.webp` | Invented mountains. Replaced. Do not ship |
| `prototype/preview-runtime*.js` | A small shim, with React inside, that lets `app.html` run here. Do not ship |
| `design/screens/` | How each screen should look |
| `design/review-notes/` | How the design was argued out. Background only. `r1` to `r4` are rounds |

The "YouTuber" in the review notes was simulated by an AI. It is not user research.

## Run the app, or the prototype, before you write any code

1. Start it, choose "Or start with an empty map", and pick Route.
2. Click three or four places and double-click to finish. Drag the line to bend it. Choose the ship.
3. Add a marker. Drag the map and press "Pan to here". Press Play.

That is the product. The app was built to match it. Keep it that way unless the owner says otherwise.

## What is fake in the prototype

All of this is real in the app, except the name.

- **Make video** shows a progress bar and creates no file.
- Maps vanish when the page reloads.
- The mountains were painted from memory. They are not elevation data.
- The borders are out of date. For example, Sudan still includes South Sudan.
- The city list is about 80 cities, typed by hand.
- Country keys are French words (`egypte`, `espagne`) because of the placeholder data. Replace them with ISO codes.
- "Meridian" is a placeholder name.

## The next round (30 December 2026)

The owner sent `design/next/PROMPT.md`: seven parts, so that Meridian can replace After Effects for map shots. It should not replace DaVinci Resolve: cutting, sound, titles and colours stay there. On the same day they said "do all parts then merge", so the stops between the parts were left out. **They have not seen or judged any of it yet.** `PLAN.md` has the list.

The pictures of mountains and sea floor went from 24 MB to 49 MB on disk, just over double. The brief said to offer a smaller set in that case (Asia only at level 5). The sharp set went in, and the owner was told; if they want the smaller one, stop the squares of Asia at level 5 in `tools/build_relief.py`.

## Decisions already made

Do not reopen these without asking the owner.

- **A clip is a row of shots.** No tracks, no keyframes, no easing curves and no layers panel. The play bar shows the shots and the moment each thing happens, and both can be dragged (30 December 2026). That is as far as it goes.
- **What a thing does later is a list of steps, one time each** ("Then...": move, change colour, pulse, go away). No end times, no durations, no curves. Added on 30 December 2026 with the owner's list.
- **Each thing may have one typed time,** "Appears at 5.5 seconds", to match a voiceover. The owner agreed to this on 28 December 2026. It is one number, not the start of a timeline: do not add an end time, a duration or a second one.
- **Six visible tools:** Move, Highlight, Area, Route, Marker, Label (Area was added on 30 December 2026, with the owner's list). Clicking the map with Move opens a short menu offering the same things.
- **Moving the map never changes the clip by itself.** The app offers "Pan to here" (or "Zoom in to here"), "Change this shot" and "Go back". Play and Make video would leave the new view out, so they ask first (an agent added that, because the owner lost a zoom that way twice; the owner has not commented on it).
- **Each stop of a route may have a view of its own,** when the camera follows that route: "Zoom at each stop". The owner asked for finer control of the zoom at each step on 28 December 2026. It is one view for each named stop, and the app works out the time between them. It is not the start of keyframes.
- **The dashed arrow that shows where the camera will go stays.** The owner asked what it was, and said to leave it.
- **The camera is never completely still.** It drifts gently, and tilts when close in. There are no sliders for this, only three angles on each shot: Flat, Gentle and Low (30 December 2026).
- **A shot may start with a cut** instead of the camera travelling there, and "Stay here" adds a shot that goes on with the same view (30 December 2026).
- **Paper texture and folds belong to the map,** so they move and scale with it. They must never stick to the screen.
- **Areas are clicked round their edge, point by point,** as a route is. Freehand drawing stays out.
- **Routes are placed by hand.** They do not follow roads or railways.
- **Length is typed in seconds** to match a voiceover. Two spare seconds are added at the end, outside that number.
- **Five looks:** Documentary, Field notes, After dark, Newsprint, Clean. New maps start in Documentary; the four examples keep theirs. Excerpt has only the last four.
- **Plain words on screen.** Say "see-through background", not "alpha channel".

Out of scope for this version: Windows, mobile, a web version, accounts, vertical or square video, historical borders, freehand drawing, large icon libraries, road-following routes, sound.

## How a map is stored

```js
{ name, look: 'doc' | 'field' | 'night' | 'news' | 'clean',
  borders: { crimea: 'UKR' },              // choices about disputed land. Anything left out is drawn as whoever holds it
  shots: [ {
    id, name, secs, still,                 // still = the angle "Flat"
    angle: 'low',                          // looks along the ground, 45 degrees. Missing is "Gentle"
    cut: true,                             // jumps to this shot instead of travelling
    stay: shotId,                          // "Stay here": its view is always where that shot, the one before, ends
    set: 'shot' | 'total',                 // somebody typed this length, on the card or as a total: do not change it by itself
    cam: { lon, lat, deg },                // deg = how many degrees of longitude fit across the frame
    names: 'auto' | [countryKey],          // faint background country names: wherever there is room, or a list. [] is none
    seas: true,                            // names on the water
    marks: [
      { id, kind: 'hl',    keys: [countryKey], color, noname },   // noname: its names stay off the map
      { id, kind: 'line',  pts: [[lon, lat]], names: [stopName or ''], views: [{ lon, lat, deg } or null], rider, follow, dash, straight, color },
      { id, kind: 'icon',  icon, img, text, lon, lat, size, color },
      { id, kind: 'area',  pts: [[lon, lat]], text, color,
        over: 'sea' | 'land', edge: 'line',            // missing: everywhere, and a soft edge
        how: 'spread' | 'grow' | 'sweep',              // missing: fades in. A sweep leaves nothing behind
        from: 'n' | 'e' | 's' | 'w' | [lon, lat] },    // where it starts. Missing: the north, or its middle
      { id, kind: 'point', style: 'label' | 'circle' | 'arrow', text, lon, lat, rx, ry, color }
    ]
} ] }
```

Every mark also has:

- `name`: the line shown under the shot.
- `when`: `'moving'` or `'after'`.
- `until`: the number of the shot that removes it. Missing means it stays to the end. When shots are added, moved or deleted, `followShots` in `ui/maps.js` keeps it on the same shot.
- `then`: what it does after it has appeared, in any order. **Replace this list, never change it in place,** or Undo breaks (`copyShots` copies marks one level deep). `shot` is the id of a shot, not its number. A step in a shot before the thing's own does nothing.

```js
then: [
  { id, do: 'move',  shot: shotId, at, lon, lat },   // 1.2 s. Markers and labels
  { id, do: 'color', shot: shotId, at, color },      // a flash, then the new colour, 0.6 s
  { id, do: 'pulse', shot: shotId, at },             // a pale ring, twice. Markers and highlights
  { id, do: 'away',  shot: shotId, at },             // half a second. An area that grew shrinks back in 1.2 s, with `until` too
]
```

- `at`: a typed time, in seconds **from the start of its shot**. The screen shows seconds of the clip. It wins over `when`. A route the camera follows ignores it.

A marker (`icon`) may also have:

- `how`: how it arrives. Missing is popping up, `'fly'` comes from the nearest edge of the frame, `'from'` slides out from behind the marker `src`.
- `shape: 'octagon'`: black outline, and its words in white on a black strip underneath.

A `line` may have `glow: true`, and one that hangs on a marker has `link: markId, elbow: true`. It has two points, or three if the maker moved its bend. The first is always where the marker is: `tidy` in `ui/maps.js` keeps it so, and removes the line when its marker goes. `tidy` runs after every change. It also keeps the view of a "Stay here" shot where the shot before it ends, and lets go of it when the shots are put in another order.

`views` has one place for each point of a route. It counts only while the camera follows the route, and never for the last point: there the camera is at the `cam` of the shot. Whoever adds, moves or removes a point does the same to `views` (`viewsOf`, `setViews`, `carryView` in `ui/maps.js`).

If `color` is missing, the look's default colour is used. `img` is the user's own picture: a 512 x 512 copy, written into the map file itself.

On disk each map is `Maps/<id>.json`: the fields above, plus `format: 4`, `id`, `changed` (a date) and, for the four samples, `example: true`. If you change the format, raise the number and keep reading the old one. Format 1 had no `borders`, `set`, `seas`, `at` or `'auto'`, format 2 no `views`, format 3 no areas and none of `then`, `how`, `src`, `shape`, `link`, `elbow`, `glow`, `angle`, `cut` and `stay`. All are read as they are.

## The app

Electron, with React for the screens. Plain files, no framework beyond that.

| Path in `app/` | What it does |
|---|---|
| `main/main.js` | The window, menus, quitting, and what the screens may ask of the computer |
| `main/maps.js` | Reads and writes maps |
| `main/video.js`, `video/draw.js` | Make video |
| `ui/App.jsx` | The list of maps, and when to save |
| `ui/Editor.jsx` | Everything that happens to an open map. `Bar`, `Stage`, `Panel` and `Shots` only draw the pieces |
| `ui/places.js` | Search (countries, states, cities, and "nature": seas, straits, deserts, mountains, rivers, regions), city dots and snapping |
| `ui/flags.js`, `assets/flags/` | The flags, and which country each belongs to |
| `ui/Borders.jsx` | What the app says about disputed land, and where the maker chooses |
| `ui/maps.js` | Names, the four samples, all the sums about time (`shortest`, `share`, `relength`), and what "Change place" does |
| `ui/Shots.jsx` | Play, the play bar (`Track`), and the cards. `moments` in `Editor.jsx` lists what happens when, for the bar and the cards alike |
| `ui/Guide.jsx` | The three notes shown the first time. Whether they were seen is in `Seen.json`, beside the maps folder |
| `ui/MakeVideo.jsx`, `ui/ChangePlace.jsx` | The Make video sheet, and the Change place box |
| `test/` | The suites. `MERIDIAN_APP` tests a packaged app, `MERIDIAN_WINDOW=1080x672` a small window, `MERIDIAN_PICTURES` keeps pictures of the screens |
| `tools/package.mjs` | Makes `Meridian.app` and the disk image, with `How to open Meridian.txt` in it |
| `tools/pictures.py` | Redraws the look buttons and the icon. Run it if the looks change |

- **Maps are in `~/Library/Application Support/Meridian/Maps`,** one file each, with the version before the last change beside it. A save happens a sixth of a second after a change, is written under another name and then swapped in. Quitting waits for it. A save that fails, as on a full disk, is told and tried again every 4 seconds; quitting asks first.
- **A length somebody typed is never changed by the app,** unless what is in the shot cannot be shown at all. A new total takes the time from shots nobody set, and never from before the last typed time. If a shot gets longer or shorter, typed times in later shots stay at the same second of the clip.
- **Disputed land:** the app warns beside a highlighted country, and again on the Make video sheet. The words are in `ui/Borders.jsx`. Keep them short, true and fair to both sides, and check them when the news changes. Crimea, Western Sahara, the Golan Heights, Somaliland and Abu Musa were checked against the news on 28 December 2026; the others were written from general knowledge.
- **The first screen has five sentences** (`sentence` in `ui/Home.jsx`, made in `ui/maps.js`). In a window lower than 940 it shows three and "More ideas". Each must give a clip that could go into a video as it is. The one with "claims" has to read the flag first, so it waits for that.
- **While a block on the play bar is stretched, the bar keeps its scale** until it is let go, or the edge would run away from the pointer.
- **Playing starts only once React has drawn "playing".** Started any earlier, the first step saw the old state and Play hung for good. `test/times.mjs` tries it twelve times.
- **Videos go to Movies.** The big button never writes over an old file: the next one is "Egypt 2.mp4". Only "Replace the old file" does, and the old one stays whole until the new one is finished. Which file belongs to which map is kept in `Videos.json`. A half-made video lives in `Unfinished videos` and is removed if anything goes wrong.
- **The see-through video is ProRes 4444 in a MOV, with "straight" alpha:** colours are not mixed with black at the edges. The file cannot say so itself, so the app tells the user which Resolve setting to try if edges look wrong. The background names are left out of it.
- **Resolve may go on showing the old picture after a file is replaced,** until it is opened again. Users report this; nobody has tried it here. The app says so after a replacement.
- **Room on the disk is checked before a video starts.** The guess is in `KINDS` in `main/video.js`, about twice what a busy map took. Excerpt gives its own numbers in `quotes/main/main.js`, because film grain makes files about ten times as large: 10 seconds of 1080p took 98 MB.
- **A sleep, or a graphics chip that goes missing, may not spoil a video.** `video/draw.js` looks at every frame before it hands it on, and draws it again if it is empty. `test/trouble.mjs` compares such a video with an undisturbed one, frame by frame.
- **"Change place" always makes a copy.** It moves the camera of every shot that shows the place, keeps the moves and lengths, and lists words that came along and are probably wrong now.
- **`video/draw.js` must give the same picture as `tools/export.py`.** Several hidden windows draw frames on the processor, one collects them in order for ffmpeg. Drawing them on the graphics chip made the app itself stutter in tests without a real one; nobody has tried it on a real Mac's chip, and it may be quicker there. 15 seconds of 4K take about eight and a half minutes on GitHub's small 3-core Mac, where two windows draw. A real MacBook uses up to five; nobody has timed it there.
- **Nothing goes online.** Every request that is not to the app's own files is refused in `main.js`.
- **The hint bar over the map must not catch clicks meant for the map.** Clicks go through its words, and it moves to the bottom when the last point is near the top.
- **Keep the app usable in its smallest window** (1080 x 700). A test on a Mac with a small screen found lost clicks and a hidden tool.
- Text in the page's security rule forbids `eval`, so Playwright's `waitForFunction` with a string does not work in tests. `until` in `test/open.mjs` does.
- ffmpeg inside the app is under the GPL. Its licence and where to get its source are in `app/licences/`, and go into the app. Check this again before selling the app.

What the app does that the prototype did not. The owner has not commented on these:

- Maps can be deleted (to the Trash, after a second click). The samples are marked "Example".
- Highlight has a switch between countries, and states and provinces. When close in, or once that switch was used, the click menu offers the state too.
- "Add more..." on a highlight: every click on the map puts a place into it, until Done. Countries go with countries, states with states (`joining` in `Editor.jsx`).
- A clip can be at most 120 seconds long.
- Space plays and pauses. Arrow keys and Enter work in the search list.
- "Everything except the map" is also shown on the map itself, over a checkerboard, while the Make video sheet is open. The sheet starts at "Whole map" each time a map is opened, so nobody makes a see-through video by accident.
- Own pictures: a photo fills the circle, a logo with a see-through background is shown whole. SVG works. iPhone photos (HEIC) are read by the Mac itself, and that path has not been tried with a real one.

## The quotes app

"Excerpt" is a placeholder name. You bring in a page, drag over the words, and the camera moves in while they are marked. Or you bring in a photo, and the app cuts out who or what is in it. It is made to feel like Meridian: the same looks, shots, "Move to here" question, typed times, saving and Make video sheet.

**Cutouts are in this app and not in one of their own,** so that somebody can stand beside their own words. An agent decided that; the owner has not commented on it.

- To run it: `cd app && npm ci && npx install-electron && npm run quotes`. There is one set of libraries for both apps, in `app/node_modules`.
- To try the everyday things after a change: `npm run test:quotes` in `app/`. Two minutes. `EXCERPT_PICTURES=folder` keeps pictures, `EXCERPT_APP=path` tries a finished app.
- To get the finished Mac app: `Install on this Mac.command`, which makes both.

| Path in `quotes/` | What it does |
|---|---|
| `engine/stuff.js` | What things are made of: crumpled paper, worn ink, marker strokes, the old papers under the page |
| `engine/page.js` | Draws everything, as `window.PageCore`. Also puts itself in the place of `window.MapCore`, so the map app's exporter and small pictures work unchanged |
| `ui/App.jsx` | The list of clips, saving, and pages that are dropped, pasted, chosen or typed |
| `ui/Editor.jsx` | Everything that happens to an open clip. `Bar`, `Stage`, `Panel` and `Shots` only draw the pieces |
| `ui/clips.js` | What a clip is made of, the sums about time and pages, and the three examples |
| `ui/read.js`, `ui/words.js` | Where the words of a page are, and finding, dragging over and clicking them |
| `ui/typeset.js` | Turns typed words into a page |
| `ui/CutOut.jsx` | The box where a photo is cut: click a thing, paint it in, rub it out |
| `ui/finder.js`, `ui/cut-worker.js` | Find who or what is in a photo, away from the screen so that nothing stutters |
| `ui/outline.js` | From what was found to an outline: smooth, white edge, torn edge, and the picture of the cutout |
| `assets/example/` | The photo of the fourth example and its cutout, made with the app beforehand |
| `main/main.js`, `main/preload.cjs` | The window, the menus, and what the screens may ask of the computer |

**It shares code with the map app.** `app/main/maps.js` (saving), `app/main/video.js` and `app/video/draw.js` (Make video), `app/ui/maps.js` (sums about time), `app/ui/style.css`, `icons.jsx` and `pictures.js`, and from `engine/engine.js` the looks and the pen (`MapCore.kit`). If you change one of these, try both apps.

A clip is `Clips/<id>.json` in `~/Library/Application Support/Excerpt`, and its pages are pictures in `Pages/` beside it, with their words in a file of the same name:

```js
{ name, look,
  shots: [ {
    id, name, secs, set, still,
    angle: 'low' | 'flat' | 'left' | 'right',  // missing is 'low', leaning back a little
    cam: { x, y, w },                          // the middle, and how much of the desk fits across. A page is 1000 wide
    on: pageId, whole: pageId,                 // the page it looks at. `whole`: always fit all of that page
    by: markId, mine: true,                    // made only to move in on that highlight. `mine`: the maker chose this view, so leave it
    marks: [
      { id, kind: 'page', src, w, h, x, y, turn, size, crop, edge: 'torn', how: 'there' | 'drop' | 'slide', typed },
      { id, kind: 'hl', page, style: 'marker' | 'under' | 'ring' | 'tear' | 'strike' | 'bar' | 'lift', boxes, text, from, to, ink, dim, pace: 'quick', secs },
      { id, kind: 'point', page, style: 'label' | 'circle' | 'arrow', text, hand, x, y, unit, size, rx, ry, ink }
    ] } ] }
```

`name`, `when`, `at` and `until` work as in a map.

- **The look is meant to be that of Johnny Harris's videos,** as if real paper was filmed with a real camera. The owner said on 29 December 2026 that the first version did not look like that. `film` in `DESKS` (`page.js`) holds how much grain, light leak, contrast and dark corners each look has. **Clean has no `film`,** and is drawn as everything was before: smooth paper, a gliding camera, no grain. Only the camera angles are steeper than they were, in all four.
- **Grain, blur, light leaks and dust are one WebGL step** (`lay` in `page.js`), the last one. It depends only on the time, so every window that draws a video gets the same picture. What goes by fast is smeared by comparing the camera with where it was a moment ago (`was`).
- **The words that are marked are always sharp,** however shallow the focus: `keep` is worked out from them.
- **The camera moves in every frame, paper only twelve times a second** (`TWOS`), and cutouts shift a hair six times a second. That is on purpose, like stop motion. "Flat and still" stops it.
- **The old papers under the page belong to the desk,** so the see-through video leaves them out. They are chosen by the id of the first page (`pile` in `stuff.js`), so they are always the same for one clip.
- **Drawing a frame takes about 2 seconds without a graphics chip,** three times as long as before. On a Mac the last step runs on its chip. Nobody has timed it there.
- **Highlighting words adds a shot that moves in on them,** unless they can already be read well from where the camera is. "Stay where it is" puts the highlight into the shot before.
- **The words of a PDF come from the PDF. Those of a picture are read with Tesseract** on this computer, in English, in the background after the page is shown. That takes a few seconds. Where it fails, a box can be drawn by hand (Option and drag).
- **Tesseract must look for columns** (`tessedit_pageseg_mode` 3). Left alone, it reads two columns as one.
- **Nothing goes online,** so it cannot open a web page by its address. A screenshot of the page can be pasted.
- **Lengths are automatic until somebody types one.** A highlight is swept at the speed of reading aloud, unless "Quick" or a number of seconds is chosen.
- Pages are never deleted from the `Pages` folder, even when no clip uses them any more.

**Cutouts.** One on the desk is a `page` mark with these fields besides. It has no words, so what looks for pages with words uses `papers`, not `allPages`:

```js
{ cut, crop,                                     // the picture of the cutout, and its box in the photo
  edge: 'wide' | 'torn' | 'none',                // missing is a white edge
  tone: 'grey' | 'dots',                         // black and white, or like a newspaper. Photo pages may have it too
  flip, lift: 'flat' | 'high', layer: 'back',    // mirrored; how far above the desk (missing is a little); behind the pages
  how: 'drop' | 'left' | 'right' | 'slide' }     // how it arrives. 'slide' comes from below
```

Something lifted out of a photo that is on the desk is a highlight with `style: 'lift'`, and has `cut`, `edge` and `tone` too. The outline is in `Pages/` beside the picture, under the same name with `.json`.

- **Two models find the outline, on this computer.** BiRefNet lite finds the main thing by itself. A small Segment Anything finds what is under a click. Nine photos were compared: the first has the better edges, the second can tell one person from another. After a click the first looks again, only at that part of the photo, for a finer edge.
- **A click may take only a part,** such as a coat without its owner. Clicking the rest adds it, and the box says so.
- **They run as WebAssembly on several cores,** which needs `SharedArrayBuffer`, switched on in `main/main.js`. Finding takes about 5 seconds on 4 slow cores, and the first time 8 more to get ready. Nobody has timed it on a Mac. They are put away after 3 idle minutes.
- **They make the app 170 MB larger.** Both are packages in `app/package.json`, and `tools/build.mjs` copies out only what is used.
- **The depth is real, not a trick:** something at a height above the desk is drawn larger, measured from the point right under the camera (`above` in `page.js`), so it moves against the page when the camera moves. Clicks and handles go the same way back (`lower`, `lowered`).
- **A new cutout starts in black and white** (`tone: 'grey'`, in `ui/App.jsx`), as in the videos it should look like. "Colour" is one click away. Something lifted out of a photo on the desk keeps the colours of that photo.
- **Cutouts that arrive in a shot stay lit when the rest goes dark.** That is how somebody stands beside their quote.
- **A new cutout looks for room by itself** (`stand` in `clips.js`): not over marked words or another cutout, and at the bottom of the picture if the photo cuts the person off there.

## The engine

`window.MapCore` in `engine/engine.js`:

- `load(folder)` reads the map data once. `loadStates(folder)` adds states and provinces, which then work as keys like countries do (`US-WA`).
- `fonts(shots)` loads the letters a clip uses. Wait for it before the first frame.
- `frame(shots, seconds, look, options)` works out one moment: camera, visible marks, names. It depends only on its inputs, so the same time always gives the same picture. Keep it that way, because export relies on it.
- `ready(canvas, frame)` resolves when the mountain pictures that moment needs have been read.
- `render(canvas, frame)` draws that moment at whatever size the canvas is.
- `use(borders)` puts disputed land together the way a map wants it. `frame` and `render` do it themselves. Before `fit`, `hit` or `outline` outside a map, call `use()`, or the last map's choice still counts. `disputes(countries, borders)` lists what can be chosen, `reach(piece)` says where it is.
- `quiet(shots, n)` is the list of faint names in a shot, `nature` the names of seas and places, `fitBox` a camera for one of them.
- `hit` also says which state or province is under a point, if you ask. Routes and markers may use longitudes past 180, so Tokyo to Los Angeles crosses the Pacific.
- Options: `{ clear: true }` for a see-through background, `{ exact: true }` for export, `{ borders }` for the maker's choices. Leave `borders` out anywhere and that picture shows Crimea differently from the rest.
- `plan`, `total` handle timing. `hit`, `project`, `back` convert between screen and map. `fit`, `fitPts` choose a camera. `chip` gives the graphics chip's context, to see whether it was lost.

Things that will catch you out:

- **Export with `{ exact: true }`, and wait for `ready` before every frame.** Without `exact`, `render` keeps a base map in `canvas.__b` and stretches it during small camera moves: good for live preview, but slow pans jitter in a finished video. It also skips points of an outline that are less than a pixel apart, which makes busy coasts about four times quicker to redraw.
- **Two detail levels.** The coarse outline is used only where it is within a third of a pixel of the fine one, so the switch cannot be seen. Do not go back to switching at a fixed width.
- **Shapes are turned into pixels in JavaScript, every frame.** Letting the canvas scale map units loses precision close up, and lines shiver.
- **The projection is Web Mercator.** The tilt is a small WebGL step that looks up every pixel. The old way, in rows, is only a fallback and shows faint lines.
- **Mountains are blended between two levels at all times,** so they never pop. Sharp ones exist only for some places (see `data/SOURCES.md`), and melt into the soft ones over 2.5 degrees round the edge. Do not switch a whole frame from soft to sharp: in a fast zoom that snaps.
- **The sea floor is a second set of pictures** (`SEABED`, in `engine/data/floor`), laid on the water before the coast. Only a look with `floor` shows it, which is Documentary; the others keep flat water. Leave it out of the see-through video.
- **Check the 4K file too, not only 1080p.** 4K uses sharper mountains, so it can fail where 1080p passes. That has happened.
- **Chromium moves perfectly level or upright lines in hops of about a fifth of a pixel.** Slow drifts show this on straight desert borders if you measure it, not if you look. Drawing at double size and shrinking would cure it.
- **How far a shot leans is `tiltOf(shot, cam)`,** never `tiltFor` by itself. A Low shot needs a much larger flat map (`room`), so one Low shot makes every frame of its clip slower to draw. All frames of a clip use the same size, or a move from Gentle to Low would redraw everything every time. Clips without one stay as fast as they were.
- **In a Low shot, names are placed where they are seen** (`M.V` in `plot`): further away there is less room between things. In all others they are placed as on a flat map, as before.
- **A shot starts from `o.from`,** worked out in `origin`: exactly where the camera was when the shot before ended. It used to start as if that shot had drifted for its whole length, and the picture hopped by about 1 percent at the start of every shot after the second.
- **Mark sizes scale from a 1280-pixel-wide frame.** Do not hard-code pixel sizes.
- **A camera that follows a route makes one smooth move** (`chase`), from the view before to the view of its shot. It leans towards the front of the route only as far as it must to keep that in sight. It used to go to the start of the route, wait, and rush to the last view, which the owner called "out of control". `test/camera.mjs` measures jolts and counts separate moves. With `views` it is one such move from each view to the next (`ride`), the front of the route arrives at a stop together with the camera, and waits at the start if that has a view. `passes(shots, n)` says when the route is at each point, and `calm` how long the shot should be.
- **A route is 128 short straight pieces between each two points** (`FINE`). With 16, corners showed when the camera came close to a long route. If you need to know which stretch a piece belongs to, work it out from the length of `trace`, not from the number.
- **Hand-drawn circles and arrows change shape 12 times a second,** on purpose.
- **Things fade out over half a second** (`FADE`) after the shot that removes them starts. While that lasts, `render` draws the frame twice, with and without them, and mixes the two. That is right for see-through too.
- **Disputed land is cut out of its country in the data,** as pieces that share their borders with it. `settle` joins them to whoever gets them, so no line shows inside.
- **`frame` puts the place, colour and ring of the moment into the copy of a mark that it hands to `render`** (`act`), so that `render` stays simple: `ring` is how far a pulse has got, `shift` how far from its place a marker still is while it flies in, `tone` the settled colour, by which the ink of a name is chosen.
- **Areas lie on the ground** (`drawAreas`): over the land's colours, under the outlines of highlights, and before the tilt. Only when a clip shows one are colours and outlines of highlights drawn apart (`lights`), so clips without areas stay as they were. Soft edges are worked out on a sheet about a third as large. They use plain see-through colour, not a blend with the map, or the see-through video would look different.
- **Names keep clear of every place a marker goes to in that shot** (`everywhere`), or they would jump when it moves.
- **Names stay put on the map.** Their place is worked out from the shot's resting camera, never from the moving one, and all names of a shot at once in a fixed order (`plot`). Otherwise two drawing windows could disagree, and names would flicker in the video.
- **The name of a highlighted country stays where it was first written while it can be read there.** After a big zoom out, or when the camera leaves it behind, it fades and comes back in the best place of the new shot (`stands`).
- **Names of highlighted countries look for room:** inside the country on one line, on two, or on its side; else beside it, rather over the sea than over a neighbour, and never over a neighbour when only a corner of the country is in the picture. They keep clear of routes, markers and words, also of those in later shots. The quiet background names are left out if there is no free spot.
- **Countries a few pixels wide are lit up as a dot,** such as Vatican City.
- **Documentary has values of its own in `LOOKS`:** `floor` (how strongly the sea floor shows), `edgeW` (thinner outlines) and `isles` (small islands get small rings, so a reef is a bright speck and not a blurry dot).
- **The darker edge of the frame lies under names and marks,** so that they stay easy to read, and look the same in the see-through video.

What stage 1 changed in how a clip behaves. The owner has not commented on these:

- A **pan in a shot longer than 7 seconds** glides for most of the shot, at a steady speed. It used to finish in 3.2 seconds however long the shot was, so a slow pan was impossible.
- Markers and labels set to appear **while the camera moves** pop up as the camera reaches them.
- **Stop names choose their own side of the dot,** to keep off the line.
- `straight: true` on a line (the tick "Straight") keeps it ruler-straight, from point to point, and leaves out the dots at points without a name. A line with only two points otherwise gets a gentle curve.

## Map data

The finished data is already in `engine/data/`. You need the files below only to rebuild it, and `data/SOURCES.md` says how.
They are in the owner's `~/Downloads`. They were checked and are complete. Treat them as read-only. If you are not on the owner's Mac, `tools/fetch_data.py` downloads the same files.

| File | Use | Licence |
|---|---|---|
| `ne_10m_admin_0_countries.zip` | Countries | Public domain |
| `ne_10m_admin_1_states_provinces.zip` | States and provinces | Public domain |
| `ne_10m_populated_places.zip` | Cities | Public domain |
| `10m_physical.zip` | Coast, islands, rivers, lakes, and the names of seas, deserts and mountains | Public domain |
| `ne_10m_admin_0_disputed_areas.zip` | The disputed areas. Not in the owner's Downloads: `tools/fetch_data.py` gets it | Public domain |
| `ETOPO_2022_v1_60s_N90W180_surface.tif` | World elevation, 21600 x 10800 | CC0 |
| `ETOPO_2022_v1_15s_N60W135_surface.tif` | Sharper elevation, 45 to 60 N, 135 to 120 W | CC0 |
| `gshhg-shp-2.3.7.zip` | Very detailed coast, for the close zoom test | LGPL. Check the terms before shipping it |

Notes:

- The Natural Earth website's own download links were failing on 27 December 2026. `https://naciscdn.org/naturalearth/10m/...` worked, and so did Natural Earth's Amazon copy, which `tools/fetch_data.py` uses.
- Natural Earth draws borders by who controls the land. Some are disputed. The app now says so and lets the maker choose for eleven of them. If you make a clip for the owner yourself, tell them about any it shows instead of choosing silently.
- If you use OpenStreetMap for close zooms, its credit must appear in the video.

## Working with the owner

- Use plain English. Show them clips and screens, not code.
- They judge how things look. You cannot pass a "looks good" gate for them.
- Ask before deleting anything, before changing a decision above, and before adding anything that costs money or needs an account.
- Say clearly what works, what is faked and what you did not test.
