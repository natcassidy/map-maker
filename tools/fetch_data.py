"""Collect the original map files into data/source/ (about 1.6 GB, not kept in git).

  python3 tools/fetch_data.py                     download whatever is missing
  python3 tools/fetch_data.py --from ~/Downloads  copy files you already have first (they are only read, never changed)
  python3 tools/fetch_data.py --core              skip the extra sharp-elevation squares

You only need this to rebuild engine/data. The finished map data is already in the repo."""
import argparse, concurrent.futures, os, shutil, urllib.request

DEST = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "data", "source")
NE = "https://naturalearth.s3.amazonaws.com/"  # Natural Earth's own Amazon copy; naciscdn.org/naturalearth/... is the other one
NOAA = "https://www.ngdc.noaa.gov/mgg/global/relief/ETOPO2022/data/"
FILES = {
    "ne_10m_admin_0_countries.zip": NE + "10m_cultural/ne_10m_admin_0_countries.zip",
    "ne_10m_admin_0_boundary_lines_land.zip": NE + "10m_cultural/ne_10m_admin_0_boundary_lines_land.zip",  # says which borders are disputed
    "ne_10m_admin_0_disputed_areas.zip": NE + "10m_cultural/ne_10m_admin_0_disputed_areas.zip",  # the shapes of land that more than one country claims
    "ne_10m_admin_1_states_provinces.zip": NE + "10m_cultural/ne_10m_admin_1_states_provinces.zip",
    "ne_10m_populated_places.zip": NE + "10m_cultural/ne_10m_populated_places.zip",
    "10m_physical.zip": NE + "10m_physical/10m_physical.zip",
    "ETOPO_2022_v1_60s_N90W180_surface.tif": NOAA + "60s/60s_surface_elev_gtif/ETOPO_2022_v1_60s_N90W180_surface.tif",
    "ETOPO_2022_v1_15s_N60W135_surface.tif": NOAA + "15s/15s_surface_elev_gtif/ETOPO_2022_v1_15s_N60W135_surface.tif",
    "gshhg-shp-2.3.7.zip": "https://www.soest.hawaii.edu/pwessel/gshhg/gshhg-shp-2.3.7.zip",
}
# Sharp elevation for the places the test clips zoom into. The name is the top left corner of a 15 x 15 degree square.
SHARP = ["N45E015", "N45E030", "N45E045", "N30E015", "N30E030", "N30E045", "N15E030", "N15E045", "N60W015", "N60E000", "N45W015", "N45E000", "N60W030", "N45W030", "N30E000", "N15E015", "N60W150", "N60W120", "N45W135", "N45W120"] + [n + e for n in ("N60", "N45", "N30", "N15", "N00") for e in ("E090", "E105", "E120", "E135")]  # the last twenty: East and South-East Asia. NOAA calls the row from the equator down to 15 south N00


def get(name, url):
    f = os.path.join(DEST, name)
    if os.path.exists(f): return f"have  {name}"
    done = os.path.getsize(f + ".part") if os.path.exists(f + ".part") else 0  # carry on where an earlier try stopped
    with urllib.request.urlopen(urllib.request.Request(url, headers={"Range": f"bytes={done}-"} if done else {}), timeout=120) as r:
        if r.status != 206: done = 0
        size = done + int(r.headers.get("Content-Length") or 0)
        with open(f + ".part", "ab" if done else "wb") as o: shutil.copyfileobj(r, o, 1 << 20)
    if size and os.path.getsize(f + ".part") != size: raise SystemExit(f"{name} did not finish downloading. Run this again.")
    os.replace(f + ".part", f); return f"got   {name}  {os.path.getsize(f) / 1e6:.0f} MB"


if __name__ == "__main__":
    a = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter); a.add_argument("--from", dest="src"); a.add_argument("--core", action="store_true"); o = a.parse_args()
    os.makedirs(DEST, exist_ok=True); want = dict(FILES)
    if not o.core: want.update({f"ETOPO_2022_v1_15s_{q}_surface.tif": NOAA + f"15s/15s_surface_elev_gtif/ETOPO_2022_v1_15s_{q}_surface.tif" for q in SHARP})
    if o.src:
        for n in want:
            s = os.path.join(os.path.expanduser(o.src), n)
            if os.path.exists(s) and not os.path.exists(os.path.join(DEST, n)): shutil.copy(s, os.path.join(DEST, n)); print("copied", n)
    with concurrent.futures.ThreadPoolExecutor(6) as ex:
        for r in ex.map(lambda kv: get(*kv), want.items()): print(r, flush=True)
