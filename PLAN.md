# Build plan: three stages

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

**Status:** tasks 2.1 to 2.8 are built, and every check below passes in the tests. Nothing was cut. The gate is open: the owner has not made their two clips yet.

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

**Where the owner hesitated:** nothing yet. Fill this in at the gate.

---

## Stage 3: Make it dependable

**Goal:** the owner would trust it on deadline night.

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

**Gate (the owner decides):** those YouTubers each make a clip with a route and a marker without help, and the owner has used a clip in a published video.

---

## What to say to start an agent

> Read AGENTS.md and PLAN.md in this folder, then run the prototype. Do stage 1 only. Tell me your approach in a few plain sentences before you start. Stop at the stage 1 gate and show me the clips.

For later stages, change the number and add what happened at the last gate.
