# Round 3: product designer

**1. Rulings**
- Four looks: agree, if Clean gets soft terrain.
- Just the graphics: agree; default stays Whole map.
- Flat and still per shot: agree; tilt eases between shots.
- Starters: agree; three, never a gallery.

**2. Two changes**
- "After you move the map, a pill at its bottom centre offers **Change this shot / Make a new shot / Put it back**."
- "Ticking **Camera follows the line** adds a shot at the line's end and draws the line on the way there."

**3. Likeliest failure**

Automatic motion that looks cheap; no interface rescues that. Before building the editor, hard-code the YouTuber's three script lines as clips. Put them in Resolve under a voiceover and ask three YouTubers: "Would you use this?"

**4. Editor, 1440 × 900**
- **Top bar:** 1440 × 48.
- **Map:** 1080 × 608, square corners, at x 16, y 60.
- **Right column:** 328 × 632, from x 1112, y 48. Padding 20.
- **Bottom:** 1440 × 220. Controls row 44: Play, Length, "+ 2s spare". Cards 164 tall below, 12 apart, scrolling sideways; 12 bottom margin.

**Shot card, 176 × 164:** picture 176 × 68 (cropped); title row 24 ("Egypt", "4s" right); three lines, 24 each (the one exception to 36px controls). With over three, the third reads "2 more".
- **Normal:** panel fill, 1px navy border at 20%, 6px corners.
- **Selected:** 2px magenta border. A selected line gets a pale magenta fill and 3px magenta left edge; its card keeps the border.
- **Playing:** no selection border. A 3px magenta bar fills along the picture's bottom edge; each line turns bold as it starts. No magenta on the map.

**+ Next shot:** same size, dashed navy border.

**Right column, "Highlight Egypt" selected**, top to bottom:
1. Title **Highlight Egypt**, 20px bold
2. **Places:** "Egypt" with **Change**; **+ Add a country**
3. **Colour:** five 36px swatches
4. **Starts:** On the way here / **Once we arrive** (two-part switch)
5. **Stays until:** menu, **The end**
6. Bottom: **Remove**, plain navy text

Below 1440 wide, only the map shrinks.
