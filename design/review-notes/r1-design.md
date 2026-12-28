# Round 1: product designer

## 1. Mental model

A row of steps is wrong. It mixes places the camera goes ("Fly to Egypt") with things on the map ("Highlight Egypt") in single file. So v1 cannot draw a route *while* the camera moves, which this genre lives on. Nor can anything leave.

Teach two concepts:

- **View**: where the camera rests. Travel between views is automatic.
- **Mark**: a highlight, route or label.

Time is the **strip**: views on top, marks as bars below, all to scale.

- **Two things at once:** line up two bars; they snap. Slide a route bar under the travel and it draws as the camera moves.
- **Disappearing:** marks stay to the end. Drag a bar's right end to when it should go.
- **Changing the camera:** moving the map never silently alters the clip. A pill asks: **New view here | Change View 2 | Put back**.
- **Reordering:** drag a view; marks arriving in it follow. A mark whose exit now precedes its entrance resets to "stays to the end".
- **Deleting a view:** its marks move to the previous view, or the next if it was first.

## 2. Critique of v1

**Start.** A wizard before any value. Six thumbnails show Egypt whatever you type.

**Build**
- The map is a picture. "Drag the dot on the map" has no code behind it. Egypt fills the screen, yet you pick it from a dropdown.
- Changing the country under Highlight silently changes Fly too.
- Cards are equal width for 1.5s and 4s. No playhead, pause, delete, undo or reorder. Play always restarts from zero.
- Red marks selection, the main button, sliders and progress, beside a red route. Nothing stands out.
- Looks, a whole-clip decision, sit at stamp size under one step's controls.
- Rounded map corners lie about a square export.

**Add a step.** Leaving your map to change your map is the worst moment here. The tiles show Italy and Turkey, not your clip.

**Save.** Good words, needless page, no progress shown.

**Overall.** Pale grey, white cards, orange-red button: any settings page.

## 3. Version two: one screen, one small panel

At 1440 × 900:

- **Top bar, 48px.** Left: **Clips**, clip name. Centre: 360px search, **Find a place**. Right: undo, redo, **Save clip**.
- **Map, 1152 × 648**, square corners, 12px side margins.
- **Right column, 264px.** Nothing selected: **Look** (large thumbnails) and **Shape** (Wide, Square, Tall). Something selected: only its controls.
- **Strip, 168px, full width.** Left 72px: Play/Pause, "4.2 / 13.0s". Then scrub ruler (20px), views (76px), three mark rows (24px each, then scroll). Views are thumbnails as wide as their hold; travel is a wedge between them. Always fits the window; no zoom.

**One gesture adds everything.** Hover: the country outlines and names itself. Click: a menu opens at the pointer, always in this order:

> **Highlight Egypt**
> **Start a route here**
> **Label this spot**
> **Go to Egypt**

- **Highlight:** colour spreads from the click. Column: Colour, **Fade everything else**, **Stays**. Clicking Sudan now offers **Add Sudan to this highlight**. Zoomed in, a second row offers the province.
- **Route:** a line follows the pointer; "Click where it ends", or search. Drag the line to bend it. Column: Line style, **By sea / Direct**, **Camera follows the line**.
- **Label:** a text box opens on the map. Type, Return. Drag the text; its pointer line stays attached.
- **Go to:** frames the country and opens the camera pill.

Clicking an existing mark selects it and still opens the menu, with **Remove highlight** first. Otherwise you could never label Suez inside a highlighted Egypt.

New marks arrive in the current view, 0.4s after the last; the view lengthens if needed. The arrival plays once immediately.

**First run.** A live world map, search focused, one line above: **Where does your story happen?** Choose Egypt; the camera flies there and that becomes View 1. The strip says **Click the map to add something.** Quiet link: **Open the Suez example**.

**Save** is a 340px panel under its button: Whole map / Just the graphics, Size, Frames per second (remembered). For graphics, the real map behind turns to checkerboard. The button fills as it renders.

## 4. Visual direction

The surround must not flatter or fight looks running from near-white to near-black. So mid-grey, as in colour-grading rooms: desk `#7C8280`, panels `#C9CDCB`, ink `#16191A`.

Accent: **chart magenta** `#A81863`, edged in white over the map. Nautical charts overprint in magenta because it stands apart from land and water. Here it means "selected" or "now", nothing else. Save is solid ink.

Type: Barlow, Semi Condensed in the strip so long place names fit. Sizes 13 and 16. Controls 30px high, 2px corners, hairline dividers, no cards.

## 5. Ship / refuse

**Ship:** search and click menu; views; highlights (countries, provinces, groups); routes; labels; the strip; four looks (Field notes, After dark, Newsprint, Clean); Save. Cutting School atlas and Dossier pays for the strip.

**Refuse:** keyframes, easing curves, font pickers, tilt, streets, image import, border drawing, templates.

## 6. Where I expect a fight

**No Add button.** The YouTuber will want tiles; the specialist, an effects list. I hold: a catalogue teaches the catalogue; clicking a country and reading four verbs teaches the product, and every mark starts in the right place. I yield only if first-timers cannot make a highlight, a route and a label in two minutes, unaided.
