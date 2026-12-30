# Where the map data comes from

The finished map data is in `engine/data/`. You only need the originals to rebuild it:

```bash
pip install numpy scipy shapely pyshp tifffile imagecodecs pillow
python3 tools/fetch_data.py      # 1.7 GB into data/source/, not kept in git. Add --from ~/Downloads to reuse files you have
python3 tools/build_geo.py       # borders, water, states, cities: under a minute
python3 tools/check_geo.py       # must print no FAIL
python3 tools/build_relief.py    # mountains and sea floor: about 15 minutes, and 1 GB more of working space. Add `floor` for only the sea floor
```

| What | Source | Licence |
|---|---|---|
| Countries, disputed areas, states, cities, rivers, lakes, and names of seas and regions | Natural Earth 5.1.1, 1:10m | Public domain |
| Mountains and sea floor, whole world | NOAA ETOPO 2022, 60 arc-seconds (about 1.8 km) | CC0 |
| Mountains, sharp areas | NOAA ETOPO 2022, 15 arc-seconds (about 450 m) | CC0 |
| Coast around Vancouver only | GSHHG 2.3.7, full resolution | LGPL 3 or later. Notice in `engine/data/GSHHG-LICENSE.txt` |
| Lettering | Montserrat and Barlow | SIL Open Font License, in `engine/fonts/` |

**Flags of countries** (`app/assets/flags/`): flag-icons 7.10.0 by Panayiotis Lipiridis, the square set, MIT licence. Its text is in the same folder and goes into the app. `app/ui/flags.js` says which flag belongs to which country. Today's flags only: for a historical one, use your own image.

**Sharp areas** run from 30 W to 60 E and 15 N to 60 N (plus the Horn of Africa and southern Red Sea), and across western North America from
150 W to 105 W and 30 N to 60 N, with a few gaps, and since 30 December 2026 all of East and South-East Asia, from 90 to 150 E and 15 S to 60 N.
They are the places the test clips zoom into. Everywhere else has mountains four times coarser,
which look soft once the frame is under about 20 degrees wide. Round the edge of the sharp areas the two melt together over 2.5 degrees, so no line shows.
To sharpen another place, add its square and its neighbours to `SHARP` in `tools/fetch_data.py`, then rebuild the mountains. A square is named after its top left corner, and the row from the equator down to 15 S is `N00`.

**The sea floor** (`engine/data/floor/`) is a set of pictures of its own, for the whole world and never sharper than about 1.8 km. Only looks with a `floor` value
show it, and that is Documentary. It is drawn much quieter than the mountains, and shallow water is a little lighter, so that names on the sea stay easy to read.
What looks like straight scratches here and there is in the original: depths are known best along the paths of ships.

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

## Names of seas and places

`engine/data/nature.json` has about 1,850 names: a spot to write each one, and a box to frame it. The shapes themselves are not kept. Most come from Natural Earth's
seas, regions, rivers, lakes and mountain tops. Written by hand in `tools/build_geo.py`:

- `BY_HAND`: what Natural Earth has no shape for, such as the Suez Canal, the Strait of Hormuz and the Middle East. The Spratly Islands were missing too, and are added in `nature()`. Boxes of regions such as the Middle East are a matter of opinion.
- `PUT`: better spots and boxes for very big places, such as Europe.
- `MORE_SPOTS`: more places to write the name of a big sea, for frames that show only a part of it.
- `SAY` and `ALSO`: corrected spellings, and other names people type. The map says "Persian Gulf", and "Arabian Gulf" finds it.

## Disputed borders

Natural Earth shows who controls the land, not who should. So does the app, until the maker of a map chooses otherwise. Disputed borders are drawn dashed.

These can be chosen in the app. They are cut out of the countries as pieces of their own (`AREAS` and `DISPUTES` in `tools/build_geo.py`):

| Area | Without a choice | Can also be |
|---|---|---|
| Crimea | Russia | Ukraine |
| Western Sahara | Split: most of it Morocco, a strip Western Sahara | All of it separate, or all of it Morocco |
| Golan Heights | Israel | Syria |
| Southern Kuril Islands | Russia | Japan |
| Halaib Triangle | Egypt | Sudan |
| Arunachal Pradesh | India | China |
| Kashmir | Split along the lines of control | As India claims it, or as Pakistan claims it |
| Kosovo | Separate | Serbia |
| Northern Cyprus | Separate | Cyprus |
| Somaliland | Separate | Somalia |
| Taiwan | Separate | China |

These cannot be chosen, and the app only mentions them: the parts of eastern Ukraine under Russian occupation (drawn as Ukraine), the West Bank and Gaza (drawn as Palestine, but with East Jerusalem as Israel),
Abkhazia and South Ossetia (Georgia), Transnistria (Moldova), Essequibo (Guyana), Abu Musa and the Tunb islands (Iran) and the Falkland Islands (separate).

Not mentioned anywhere in the app: Bir Tawil, which neither Egypt nor Sudan wants, islands and reefs in the South China Sea, and many smaller quarrels.
