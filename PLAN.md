# Build plan

The map app comes first, in three stages. The quotes app, with its photo cutouts, and the list of later tools are at the end.

Read `AGENTS.md` first. Finish one stage, stop at its gate, and let the owner decide.

**How many agents?** One at a time is safest. If you use more, split only where a task says it can run alongside another. Give each agent its own files, and have one agent join the work together.

---

## Stage 1: Prove the picture

**Goal:** real clips on the owner's Resolve timeline before any app is built.

**Status:** done. On 28 December 2026 the owner said to go on to stage 2. They gave no notes on single clips, and nobody has recorded importing one into Resolve.

| # | Task | Done when |
|---|---|---|
| 1.1 | Convert borders, states, coast, rivers, lakes and cities into the engine's format, keyed by ISO code. Keep one fine and one coarse version. | South Sudan is separate, and no country has gaps or stray lines |
| 1.2 | Turn the elevation files into mountain shading that matches the current style: light from the top left, softer in the Clean look. Can run alongside 1.1. | The Alps, Himalaya and Red Sea hills are in the right places |
| 1.3 | Build the exporter from `render_frames.py`: PNG frames, then MP4 through ffmpeg, in 1080p and 4K at 24, 25 and 30 fps. Can run alongside 1.1 and 1.2. | The file has the right size, frame rate and length, and imports into Resolve |
| 1.4 | Fix what shows at 4K: angular coast, soft paper, soft mountains, faint tilt rows, jitter in slow pans. Needs 1.1 to 1.3. | Frames look sharp at full size, and a slow pan has no jumps |
| 1.5 | Make the five test clips below. | All five are in the owner's project folder |

**The five clips.** If the owner supplies script lines, use those instead.

1. Zoom in on Egypt.
2. Light up Spain and Portugal in different colours, then show the 1494 line in the Atlantic.
3. Moscow to Vladivostok by train, with named stops. The line should bend.
4. A slow pan along the Red Sea past several markers.
5. A very close zoom on Point Roberts, a small piece of the US attached to Canada near Vancouver.

**Check before showing the owner:** play each clip full screen, and step through any zoom frame by frame.

**Gate (the owner decides):** at least four of the five are good enough for a published video. If clip 5 fails, agree a limit on how close the app can zoom and carry on. If two or more of the others fail, fix them before stage 2.

---

## Stage 2: Build the working app

**Goal:** the owner makes a clip from start to finish without help.

**Status:** done. Tasks 2.1 to 2.8 are built, and every check below passes in the tests. Nothing was cut. On 28 December 2026 the owner said to go on to the last stage. They did not report making the two clips.

| # | Task | Done when |
|---|---|---|
| 2.1 | Create the Mac app. Electron is the suggested choice, because the engine has only been tested in Chrome. | It opens on an Apple Silicon Mac and works offline |
| 2.2 | Save each map as its own file. Save after every change, and keep the previous version. | Force-quitting loses no more than the last change |
| 2.3 | Rebuild the version 3 screens properly, without the preview shim: My maps, the five tools, shots, undo and redo. | Everything in `test_prototype.py` passes in the app |
| 2.4 | Full route editing: click to draw, drag to bend, move, add, name and remove points, type a start or end, choose what travels, camera follows. | A route with three named stops can be made and corrected without instructions |
| 2.5 | Markers: 15 icons, words, colour, size, drag to move. Can run alongside 2.4 once 2.3 is done. | A marker can be placed, changed and moved |
| 2.6 | Search and snapping with the full city list, states and provinces. Can run alongside 2.4 once 2.3 is done. | Search feels instant, and crowded areas do not snap to the wrong city |
| 2.7 | Connect the exporter to **Make video**: progress, cancel, and save to Movies. | A 4K clip of 15 seconds finishes, and the app stays usable |
| 2.8 | Length box: typing a total squeezes or stretches the shots, and warns when it is too short. | The exported file matches the typed length plus 2 seconds |

**If this stage drags, cut in this order:** marker sizes, dashed lines, then the car and person icons for routes. Do not cut route editing or panning.

**Gate (the owner decides):** they make two clips for real script lines, each in under 10 minutes. One has a route with at least three stops. Write down every place they hesitate.

**Where the owner hesitated:** they gave no list. If they remember something later, it goes here and is fixed first.

---

## Stage 3: Make it dependable

**Goal:** the owner would trust it on deadline night.

**Status:** built, and waiting for people. See the table under it.

| # | Task | Done when |
|---|---|---|
| 3.1 | Fix the hesitations and bugs written down in stage 2, worst first. | The owner agrees the list is dealt with |
| 3.2 | See-through export as MOV (ProRes 4444), using the same camera as the full map. | Laid over the full map in Resolve, the two line up exactly |
| 3.3 | "Replace the old file", "Show in Finder" and "Change place". | A typo can be fixed and Resolve picks up the new file |
| 3.4 | Use your own image as a marker. Store a copy inside the map file. | It still works after the original image is moved |
| 3.5 | Polish all four looks, including their icons. | The owner approves one clip in each look |
| 3.6 | Long clips, 4K, full disk, cancelled exports, sleep during export. | No broken files are left behind, and messages are in plain English |
| 3.7 | Package it as an app that opens with a double-click. | It opens on a Mac that has never run it. Ask the owner first if signing needs a paid Apple account |
| 3.8 | Watch two or three real YouTubers use it, without helping. | Notes are written up and the worst problems are fixed |

| # | Where it stands |
|---|---|
| 3.1 | Begun. See "What stopped the owner" below |
| 3.2 | Built. Laid over the whole map by a program, the two line up to a fiftieth of a pixel. **Not tried in Resolve** |
| 3.3 | Built and tested. **Whether Resolve picks up a replaced file by itself is not tried** |
| 3.4 | Built and tested: the picture is still there after the original is deleted |
| 3.5 | Built. **Waits for the owner to approve `clips/look-*.json`** |
| 3.6 | Built and tested: full disk, cancel, sleep, a lost graphics chip, the longest clip in 4K |
| 3.7 | Done for the only Mac that matters: the owner has it running on theirs. A plain double-click would need a paid Apple account, and the owner said no |
| 3.8 | **To do, with real people.** The sheet is below |

### What stopped the owner

From the first time they used the app, on 28 December 2026, in their own words:

| What they said | What was done |
|---|---|
| "What is this arrow that appears when I try to zoom in" | Explained. They said to leave it |
| "It starts zoomed out again. Why is that? I should be able to adjust the zoom, right?" They had zoomed in and pressed Play, which threw the zoom away | Play and Make video ask first: "Keep this view in your clip?" The same zoom now also survives adding a marker, and dragging a stop of a route |
| They did not understand the map page at all | They got a short video that shows how it works. **Nothing in the app explains it yet** |
| "Why does the zoom on the route look so weird? It's out of control" | The camera that follows a route now makes one smooth move, about half as fast |
| "It would be better to have more granular zoom controls for each step" | "Zoom at each stop": pick a stop of the route, zoom, "Keep this view". The shot gets longer if it needs to, unless its length was typed |
| "How do I run it now" (30 December 2026, after the installer stopped with "NAME?: unbound variable") | A mistake in `Install on this Mac.command`, mended |

### Would a video editor use it? (28 December 2026)

An agent made a real job with the app: a 16.5-second clip about the Strait of Hormuz, timed to a voiceover. These were the four worst problems. The owner said to rework all four, and that is done:

| Problem | Now |
|---|---|
| Nothing could be timed to a word in the voiceover. Things came up to 1.5 seconds late, and a typed total changed lengths set by hand | "Appears at" takes seconds. The play bar and the cards show the time. Typed lengths and times stay as they are |
| Things vanished between two frames, and moving or deleting a shot cancelled every "Goes away" | They fade out in half a second, and "Goes away" follows its shot |
| Crimea was drawn as Russia without a word | The app warns, and lets the maker choose, for eleven disputed areas |
| Search did not know the Strait of Hormuz, the Sahara or Europe, and the quiet names in the samples could not be put on your own map | About 1,850 seas, straits, deserts, mountains, rivers and regions. "Names of countries" and "Names of seas" on every shot |

The same clip, made again: every time is exact, and the length is 16.5. It is kept as `clips/6-hormuz.json`.

Found, and **not done**, because nobody asked for it yet:

- Labels, circles and arrows have one size, and arrows one direction.
- Routes have no arrowhead.
- "Next shot" always moves the camera. There is no "stay here".
- Shots cannot be renamed.
- Clicking a map's name on the first screen does not open it; only its picture does.

### The next round (30 December 2026)

The owner sent a list of seven parts, kept as `design/next/PROMPT.md`, and said to do all of them and merge. An agent had rebuilt six map sequences from a Johnny Harris video with the app (`design/next/test-maps/`), and the list is what was missing.

| Part | What it is | Where it stands |
|---|---|---|
| 1 | The Documentary look, "Show names", any colour | Built |
| 2 | A play bar that shows the clip, "+ 4 more" on cards, renaming a shot, a first-time guide | Built. The owner should open the app and say where they hesitate |
| 3 | "Then...", how a marker arrives, octagon badges, flags, "Link to...", glow | Built. Two of the test maps were remade with it in the app: `clips/7-french-claim.json` and `clips/8-front-line.json` |
| 4 | The Area tool: fades in, spreads, grows, sweeps. Only over the sea, or only over land | Built. The two clips it was meant for: `clips/9-dash-line.json` and `clips/10-rise-and-fall.json` |
| 5 | Camera angles Flat, Gentle and Low; "Cut" between two cards; "Stay here" | Built. `clips/11-cut-and-low.json` does all three. No empty corners at 1080p and 4K. Also mended: the picture hopped by about 1 percent at the start of every shot after the second |
| 6 | Two more sentences on the first screen: "... claims ..." and "Spread from ... to ..." | Built. The Spratly Islands were missing from the list of places and were added. Ask the owner which sentence they would really use |
| 7 | The sea floor in Documentary, and sharp mountains in East and South-East Asia | Built. 49 MB on disk instead of 24. A 4K zoom to Japan and a 4K pan across the Philippine Sea have no jumps and no seams. The other four looks are the same as before, to the pixel, in the five moments compared |

Times measured here, on 4 slow cores without a graphics chip: 72 frames of `9-dash-line.json` in 1080p took 21 seconds, and 18 to 21 without its areas. Nobody has timed any of this on a Mac.

Found by making three of the test clips again by clicking, for tutorial videos (30 December 2026). The owner said to add both:

- **Plain straight lines, for dashes on a map:** the tick "Straight" on a route.
- **Several provinces in one highlight:** "Add more..." on a highlight, one click for each place. "Same colour as..." in the click menu used to colour the whole country instead of the province.

Ask the owner:

- Is Documentary the look they want for new maps?
- Where do they hesitate in a new map: "Then...", the Area tool, or "Stay here"?
- Is Low tilted too far, or not enough?
- Which of the five sentences would they really use?

### Watching someone use it (task 3.8)

Sit beside them, or share a screen. Say only this: *"Here is an app that makes map clips. Please say out loud what you are thinking. I can't help, but nothing you do is wrong."* Do not point, and do not finish their sentences.

Ask them for three things, one at a time:

1. "Make a clip that zooms in on a country you have made a video about."
2. "Make a clip of a journey with at least one stop on the way, and a marker at the end."
3. "Your editor says the clip is too long, and a name is spelled wrong. Fix both and get the new version onto your timeline."

| Write down | Person 1 | Person 2 | Person 3 |
|---|---|---|---|
| Minutes for 1, 2 and 3 | | | |
| Every place they stopped for more than 5 seconds, and what they looked at | | | |
| Words they misread or asked about | | | |
| What they tried that did nothing | | | |
| Did clip 2 have a route and a marker, without help? | | | |
| "Would you use this in a video?" Their own words | | | |

What two people stumble on is a fault in the app, not in the people. Fix those first.

**Gate (the owner decides):** those YouTubers each make a clip with a route and a marker without help, and the owner has used a clip in a published video.

---

## The quotes app

**Goal, in the owner's words (29 December 2026):** "a user experience that's easy to use and that is flexible as well."

**Status:** built. Waits for the owner to try it.

Works, and was tried on Linux: pages from a PDF, a picture or typed words; dragging over words, clicking a sentence, pasting a quote to find it; six ways to mark words; darkening the rest; the camera moving in or staying; four camera angles; several pages on one desk; notes, circles and arrows; trimming, turning and torn edges; typed times and lengths; four looks; both kinds of video.

**Not tried:** a real Mac, pasting a screenshot on one, iPhone photos, and putting a video in Resolve.

### Photo cutouts (29 December 2026)

This was number 1 on the list of later tools. The owner said to build the next one. It became part of the quotes app, because its desk, paper, shadows and camera are the same, and because a person beside their own words is what it is wanted for most.

**Status:** built. Waits for the owner to try it.

Works, and was tried on Linux: the app finds the main person or thing by itself; clicking one person among several; painting in and rubbing out; four edges; colour, black and white, and newspaper print; dragging, size, turning, mirroring, and going behind the page; several photos at once; lifting somebody out of a photo that lies on the desk while the rest goes dark; both kinds of video.

**Not tried:** a real Mac and how fast it is there, and hair against a busy background beyond a few test photos.

### What stopped the owner

| What they said | What was done |
|---|---|
| "These don't look very similar to how it looks in Johnny Harris video" (29 December 2026, about the first video with a cutout) | The way everything is drawn was changed. Before, it was clean paper on an empty desk with a gliding camera. Now: crumpled paper with worn ink, old papers underneath, real marker ink, a soft pool of light instead of a box, a lens that blurs what is not in the middle, film grain and light leaks, a hand-held camera that whips across, and paper that is moved twelve times a second. New cutouts start in black and white. **The owner has not judged it yet.** No agent could watch his videos from here: it was done from written breakdowns of his style and from general knowledge. Ask the owner for two or three stills from a video they like, and compare side by side |

### Ideas for it, not promised

- Open a web page or a news article by its address, with its headline and the name of the paper. This needs the app to go online, which it now never does: ask the owner first.
- Apple's own text reader (Vision) in place of Tesseract, if words in photos are often read wrong. Also for other languages than English.
- Apple's own finder of people and things (Vision) in place of the two models, if outlines are poor or slow on the Mac. It would also make the app much smaller.
- Blur a name or a face instead of blacking it out.
- Type a quote's translation under it.

---

## Later: other tools like these

The owner asked on 29 December 2026 to keep this list for future phases. The order is a suggestion: the ones that save most work and share most with what is here come first. **Do not start one until the owner says so.**

| # | Tool | What it does | What it can take from here |
|---|---|---|---|
| 1 | **Connection board** | Photos, names and clippings pinned on a wall, with string drawn between them. The camera goes from one to the next | Pages, cutouts, notes and shots of the quotes app, routes of the map app |
| 2 | **Timeline** | A long line of years the camera travels along, stopping at dates with a picture and a few words | Shots and typed times |
| 3 | **Charts that tell a story** | One line or a few bars that grow as they are talked about, with one point marked by hand. Numbers pasted from a sheet | The looks, the pen, notes and arrows |
| 4 | **Showing scale** | Things set beside each other at their true size, such as a ship and a football pitch, or one million as dots | The looks and the camera |

Built already: photo cutouts, inside the quotes app.

Left out on purpose: titles, captions and words that type themselves. DaVinci Resolve already does those.

Before the next tool, think about one app with a choice at the start ("A map", "A page", ...) instead of many. The two now share most of their code, but are separate so that neither gets harder to use.

---

## What to say to start an agent

> Read AGENTS.md and PLAN.md in this folder, then run the prototype. Do stage 1 only. Tell me your approach in a few plain sentences before you start. Stop at the stage 1 gate and show me the clips.

For later stages, change the number and add what happened at the last gate.
