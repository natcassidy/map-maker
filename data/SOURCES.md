# Where the map data comes from

The finished map data is in `engine/data/`. You only need the originals to rebuild it:

```bash
pip install numpy scipy shapely pyshp tifffile imagecodecs pillow
python3 tools/fetch_data.py      # 1.2 GB into data/source/, not kept in git. Add --from ~/Downloads to reuse files you have
python3 tools/build_geo.py       # borders, water, states, cities: under a minute
python3 tools/check_geo.py       # must print no FAIL
python3 tools/build_relief.py    # mountains: about ten minutes, and 1 GB more of working space
```

| What | Source | Licence |
|---|---|---|
| Countries, states, cities, rivers, lakes | Natural Earth 5.1.1, 1:10m | Public domain |
| Mountains, whole world | NOAA ETOPO 2022, 60 arc-seconds (about 1.8 km) | CC0 |
| Mountains, sharp areas | NOAA ETOPO 2022, 15 arc-seconds (about 450 m) | CC0 |
| Coast around Vancouver only | GSHHG 2.3.7, full resolution | LGPL 3 or later. Notice in `engine/data/GSHHG-LICENSE.txt` |
| Lettering | Montserrat and Barlow | SIL Open Font License, in `engine/fonts/` |

**Sharp areas** run from 30 W to 60 E and 15 N to 60 N (plus the Horn of Africa and southern Red Sea), and across western North America from
150 W to 105 W and 30 N to 60 N, with a few gaps. They are the places the test clips zoom into. Everywhere else has mountains four times coarser,
which look soft once the frame is under about 20 degrees wide. Round the edge of the sharp areas the two melt together over 2.5 degrees, so no line shows.
To sharpen another place, add its square and its neighbours to `SHARP` in `tools/fetch_data.py`, then rebuild the mountains.

## What was changed

- **Keys are ISO codes** (`EGY`, `ESP`). France, Norway and others that Natural Earth leaves blank are filled in. Places with no ISO code keep
  Natural Earth's own (`SOL` Somaliland, `CYN` Northern Cyprus, `BRT` Bir Tawil and a few reefs). Kosovo is `XKX`.
- **Four slivers are folded into the country around them**, so a highlight has no hole: Baikonur into Kazakhstan, Guantanamo Bay into Cuba,
  the UN buffer zone into Cyprus, Brazilian Island into Brazil.
- **Names are the everyday English ones:** Russia, South Korea, Laos. Cities also carry their other spellings (Bombay, Kiev), so that searching for those works.
- **Hairline gaps** in the original, such as one along the Halaib Triangle, are closed.
- **The US and Canada border on the 49th parallel** is moved to exactly 49 degrees. Natural Earth draws it about 800 m too far south.
- **The Fraser River is carried on for its last 4 km,** to its mouth near Vancouver, by hand. Natural Earth's stops short of the detailed coast.
- **The GSHHG coast is smoothed** by up to 35 m to remove stair-steps. To build without it, leave its zip out of `data/source/`.

## Disputed borders

Natural Earth shows who controls the land, not who should. Disputed borders are drawn dashed. Tell the owner about any that a clip shows, among them:

- Crimea is drawn as part of Russia.
- The Halaib Triangle is drawn as part of Egypt. Sudan claims it. Bir Tawil, beside it, belongs to neither.
- Western Sahara: the larger part, which Morocco controls, is drawn as Morocco. Only the strip it does not control is shown as Western Sahara.
- Somaliland, Northern Cyprus, Kosovo and Palestine are separate places. The Golan Heights are drawn as Israel, the Kurils as Russia, and Kashmir is split along the lines of control.
