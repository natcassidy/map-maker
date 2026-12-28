"""Turn the downloaded map files into what the engine reads (plan task 1.1).

  python3 tools/build_geo.py

Reads   data/source/*.zip          (see tools/fetch_data.py)
Writes  engine/data/world.json         countries, finest detail
        engine/data/world-coarse.json  the same arcs, thinned for wide views
        engine/data/water.json         rivers and lakes
        engine/data/states.json        states and provinces
        engine/data/cities.json        cities and towns

How shapes are stored. Neighbouring countries share a border, so the border is stored once, as an "arc", and both
countries point at it. That is why no gap or double line can appear between them, at any detail level.
  arcs[i]            [lon, lat, dlon, dlat, ...] in units of 1/100000 degree, each step relative to the last
  places[k].polys    [[ring, ...], ...]; a ring is a list of arc numbers, ~n meaning arc n walked backwards
  coast / borders / disputed   the arc numbers to draw as each kind of line
"""
import collections, io, json, math, os, re, sys, unicodedata, zipfile
import numpy as np
import shapefile
import shapely
from shapely.geometry import LineString, MultiPolygon, Polygon, box, shape
from shapely.ops import unary_union

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC, OUT = os.path.join(ROOT, "data", "source"), os.path.join(ROOT, "engine", "data")
Q = 100000
COARSE = 0.01      # degrees: the most the thinned outline may stray from the fine one
MAXLAT = 85.0

# Small leased or administrative slivers that would leave a hole when a country is highlighted.
FOLD_INTO = {"KAB": "KAZ", "USG": "CUB", "CNM": "CYP", "BRI": "BRA"}
KEY_FIX = {"KOS": "XKX"}
# Plain names, matching what the prototype shows.
NAMES = {"USA": "United States", "COD": "DR Congo", "COG": "Congo", "CIV": "Ivory Coast", "CAF": "Central African Republic", "BIH": "Bosnia and Herzegovina",
         "TUR": "Turkey", "CZE": "Czechia", "SWZ": "Eswatini", "MKD": "North Macedonia", "ARE": "United Arab Emirates", "DOM": "Dominican Republic", "GNQ": "Equatorial Guinea",
         "SSD": "South Sudan", "ESH": "Western Sahara", "SLB": "Solomon Islands", "GBR": "United Kingdom", "PSE": "Palestine", "TLS": "East Timor", "FSM": "Micronesia",
         "MHL": "Marshall Islands", "ATG": "Antigua and Barbuda", "KNA": "Saint Kitts and Nevis", "VCT": "Saint Vincent and the Grenadines", "CPV": "Cape Verde",
         "CYN": "Northern Cyprus", "VAT": "Vatican City", "STP": "Sao Tome and Principe", "FLK": "Falkland Islands",
         "RUS": "Russia", "KOR": "South Korea", "PRK": "North Korea", "LAO": "Laos", "BRN": "Brunei", "FRO": "Faroe Islands", "MAC": "Macau"}
# Name position where Natural Earth's own is awkward, and the part of a scattered country that a "zoom to" should frame.
CENTRE = {"USA": [-98, 39.5], "RUS": [96, 63], "NOR": [9, 61.5], "CHL": [-70.5, -36], "HRV": [16.5, 45.4], "VNM": [106, 16]}
MAIN = {"USA": [-125, 24.4, -66.9, 49.4], "RUS": [27, 41, 180, 74], "NOR": [4.5, 57.9, 31.1, 71.2], "NZL": [166, -47.5, 179, -34], "FJI": [177, -19.3, 180, -16]}


def read(name, inner=None):
    z = zipfile.ZipFile(os.path.join(SRC, name + ".zip")); base = inner or name
    part = lambda e: io.BytesIO(z.read(next(n for n in z.namelist() if n.endswith("/" + base + e) or n == base + e)))
    r = shapefile.Reader(shp=part(".shp"), dbf=part(".dbf"), shx=part(".shx"), encoding="utf-8")
    return [(rec.record.as_dict(), rec.shape) for rec in r.iterShapeRecords()]


def rings_of(shp):
    """Polygons as [[outer, hole, ...], ...] of integer points."""
    out = []
    g = shp if hasattr(shp, "geom_type") else shape(shp.__geo_interface__)
    for p in (g.geoms if hasattr(g, "geoms") else [g]):
        if p.geom_type != "Polygon" or p.is_empty: continue
        rs = []
        for r in [p.exterior, *p.interiors]:
            a = np.round(np.asarray(r.coords)[:, :2] * Q).astype(np.int64)
            a[:, 0] = np.clip(a[:, 0], -180 * Q, 180 * Q); a[:, 1] = np.clip(a[:, 1], int(-MAXLAT * Q), int(MAXLAT * Q))
            keep = np.ones(len(a), bool); keep[1:] = (a[1:] != a[:-1]).any(1); a = a[keep][:-1]
            pts = [tuple(q) for q in a.tolist()]
            if len(pts) >= 3: rs.append(pts)
            elif not rs: break
        if rs: out.append(rs)
    return out


def topology(features):
    """features: {key: polygons}. Cuts every ring where the set of neighbours changes, and stores each piece once."""
    around = collections.defaultdict(set)
    for polys in features.values():
        for rs in polys:
            for r in rs:
                n = len(r)
                for i, p in enumerate(r): around[p].add(frozenset((r[i - 1], r[(i + 1) % n])))
    joint = {p for p, s in around.items() if len(s) > 1}
    arcs, index, used, refs = [], {}, collections.defaultdict(set), {}

    def add(pts, key):
        t = tuple(pts); i = index.get(t)
        if i is None:
            rev = t[::-1]; i = index.get(rev)
            if i is not None: used[i].add(key); return ~i
            i = index[t] = len(arcs); arcs.append(t)
        used[i].add(key); return i

    for key, polys in features.items():
        refs[key] = []
        for rs in polys:
            o = []
            for r in rs:
                cut = [i for i, p in enumerate(r) if p in joint]
                if not cut:  # an island, or a hole filled by exactly one neighbour: start it at a fixed point so both sides agree
                    s = r.index(min(r)); q = r[s:] + r[:s]
                    if q[1] > q[-1]: o.append([~add([q[0]] + q[:0:-1] + [q[0]], key)])
                    else: o.append([add(q + [q[0]], key)])
                    continue
                r = r[cut[0]:] + r[:cut[0]]; cut = [i - cut[0] for i in cut] + [len(r)]; r = r + [r[0]]
                o.append([add(r[a:b + 1], key) for a, b in zip(cut, cut[1:])])
            refs[key].append(o)
    return arcs, refs, used


def merc(a):
    a = np.asarray(a, float) / Q
    return np.c_[a[:, 0], np.degrees(np.log(np.tan(np.pi / 4 + np.radians(a[:, 1]) / 2)))]


def thin(arc, tol):
    """Fewer points, never moving the ends, so shared borders still meet."""
    if len(arc) < 4: return arc
    m = merc(arc)
    if arc[0] == arc[-1]:  # a closed island: split it at its far point first
        far = int(np.argmax(np.hypot(*(m - m[0]).T)))
        if max(np.ptp(m[:, 0]), np.ptp(m[:, 1])) < tol * 2: return None
        a, b = thin(arc[:far + 1], tol), thin(arc[far:], tol); o = a + b[1:]
        return o if len(o) >= 4 else arc[::max(1, len(arc) // 4)] + (arc[-1],) if len(arc) > 4 else arc
    s = np.asarray(LineString(m).simplify(tol, preserve_topology=False).coords)
    keep, j = [], 0
    for q in s:
        while not (m[j] == q).all(): j += 1
        keep.append(arc[j]); j += 1
    return tuple(keep)


def pack(arc):
    if arc is None: return []
    a = np.asarray(arc, np.int64); d = np.diff(a, axis=0)
    return [int(a[0, 0]), int(a[0, 1]), *d.ravel().tolist()]


def save(name, obj):
    f = os.path.join(OUT, name); s = json.dumps(obj, separators=(",", ":"), ensure_ascii=False)
    open(f, "w", encoding="utf-8").write(s); print(f"  {name:20} {len(s) / 1e6:6.2f} MB")


def seam(p, q):
    """An artificial edge, where the flat file cuts the world at the date line or the pole. Never drawn."""
    return (abs(p[0]) == 180 * Q and p[0] == q[0]) or (p[1] == q[1] and p[1] <= -MAXLAT * Q)


def area(r):
    a = merc(r); x, y = a[:, 0], a[:, 1]
    return abs(np.dot(x, np.roll(y, -1)) - np.dot(y, np.roll(x, -1))) / 2


def main_box(polys):
    """The part of a country to frame: its largest piece, plus sizeable pieces close to it (so Japan is not just Honshu)."""
    got = sorted(((area(p[0]), np.asarray(p[0]).min(0) / Q, np.asarray(p[0]).max(0) / Q) for p in polys), key=lambda t: -t[0])
    big, lo, hi = got[0]
    reach = max(3.0, .35 * max(*(hi - lo)))
    for _ in range(3):
        for a, l, h in got[1:]:
            gap = max(0, *(l - hi), *(lo - h))
            if a > .03 * big and gap < reach: lo, hi = np.minimum(lo, l), np.maximum(hi, h)
    return [round(float(v), 3) for v in (*lo, *hi)]


def tints(refs, used, n=4):
    """Give neighbours different paper tints, like a printed political map."""
    near = collections.defaultdict(set)
    for ks in used.values():
        for a in ks: near[a] |= ks - {a}
    out = {}
    for k in sorted(refs, key=lambda k: (-len(near[k]), k)):
        taken = collections.Counter(out[j] for j in near[k] if j in out); prefer = sum(map(ord, k)) % n
        out[k] = min(range(n), key=lambda c: (taken[c], (c - prefer) % n))
    return out


# Around Vancouver the world file is far too rough to zoom into, so use the very detailed GSHHG coast there. GSHHG is LGPL: see data/SOURCES.md.
CLOSE_UP = {"box": (-125.6, 47.9, -121.2, 50.2), "south": "USA", "north": "CAN", "split": 49.0, "from": -123.3}


def smooth(g):
    """GSHHG was traced from a grid, so close up its coast has stair-steps. Drop the steps (35 m or less) and round what is left."""
    def ring(r):
        a = np.asarray(r.coords)
        for _ in range(2):
            d = a[1:] - a[:-1]; a = np.stack([a[:-1] + d * .25, a[:-1] + d * .75], 1).reshape(-1, 2); a = np.vstack([a, a[:1]])
        return a
    out = []
    for p in (g.geoms if hasattr(g, "geoms") else [g]):
        if p.geom_type != "Polygon": continue
        q = p.simplify(.00035)
        if len(q.exterior.coords) > 4: q = Polygon(ring(q.exterior), [ring(h) for h in q.interiors if len(h.coords) > 4]).buffer(0)
        out.append(q)
    return unary_union(out)


def detailed_coast(raw):
    c = CLOSE_UP; f = os.path.join(SRC, "gshhg-shp-2.3.7.zip")
    if not os.path.exists(f): print("no GSHHG file: skipping the detailed coast around Vancouver"); return
    z = zipfile.ZipFile(f); r = shapefile.Reader(**{e: io.BytesIO(z.read(f"GSHHS_shp/f/GSHHS_f_L1.{e}")) for e in ("shp", "dbf", "shx")}); area = box(*c["box"])
    def level(p): p = np.array(p); p[(abs(p[:, 1] - 48.9925) < .003) & (p[:, 0] > -123.2) & (p[:, 0] < -95.1), 1] = c["split"]; return p  # Natural Earth draws the 49th parallel 800 m too far south
    for k in (c["south"], c["north"]): raw[k][1] = shapely.transform(raw[k][1], level)
    land = smooth(unary_union([shape(s.__geo_interface__).buffer(0).intersection(area.buffer(.2)) for s in r.shapes(bbox=c["box"])])).intersection(area)
    south = box(c["from"], c["box"][1], c["box"][2], c["split"]); pieces = []
    for g in (land.intersection(south), land.difference(south)): pieces += [q for q in (g.geoms if hasattr(g, "geoms") else [g]) if q.geom_type == "Polygon"]
    old = {k: raw[k][1] for k in (c["south"], c["north"])}; new = {k: [] for k in old}
    for q in pieces: new[max(old, key=lambda k: (old[k].intersection(q).area, -old[k].distance(q)))].append(q)
    for k in old: raw[k][1] = shapely.set_precision(unary_union([shapely.set_precision(old[k].difference(area), 1 / Q), *[shapely.set_precision(q, 1 / Q) for q in new[k]]]), 1 / Q)
    print(f"detailed coast around Vancouver: {len(pieces)} pieces")


def close_gaps(raw):
    """Natural Earth leaves a few hairline gaps (along the Halaib triangle, for one). Give each to the neighbour it touches most."""
    snap = {k: shapely.set_precision(v[1], 1 / Q) for k, v in raw.items()}
    land = unary_union(list(snap.values())); n = 0
    for part in land.geoms:
        for ring in part.interiors:
            gap = Polygon(ring)
            if gap.area > .05: continue  # a real inland sea
            touch = {k: g.boundary.intersection(gap.boundary).length for k, g in snap.items() if g.intersects(gap)}
            k = max(touch, key=touch.get); raw[k][1] = snap[k] = shapely.set_precision(unary_union([snap[k], gap]), 1 / Q); n += 1
    print(f"closed {n} hairline gaps")


def world():
    feats, info = {}, {}
    raw = {}
    for rec, shp in read("ne_10m_admin_0_countries"):
        ne = rec["ADM0_A3"]; iso = rec["ISO_A3_EH"]
        raw[ne] = [rec, shape(shp.__geo_interface__), iso]
    for a, b in FOLD_INTO.items():
        if a in raw: raw[b][1] = unary_union([raw[b][1], raw.pop(a)[1]])
    detailed_coast(raw)
    close_gaps(raw)
    seen = {r[2] for ne, r in raw.items() if r[2] == ne}
    for ne, (rec, g, iso) in raw.items():
        key = KEY_FIX.get(ne) or (iso if iso not in ("-99", "") and (iso == ne or iso not in seen) else ne)
        assert key not in feats, key
        feats[key] = rings_of(g)
        info[key] = {"name": NAMES.get(key) or rec["NAME_LONG"] or rec["NAME"], "iso": key == iso or key == "XKX", "sov": rec["SOVEREIGNT"],
                     "at": CENTRE.get(key) or [round(rec["LABEL_X"], 3), round(rec["LABEL_Y"], 3)], "box": MAIN.get(key) or main_box(feats[key]), "rank": rec["LABELRANK"]}
        if rec["TYPE"] in ("Disputed", "Indeterminate") or rec["NOTE_ADM0"] == "Disputed": info[key]["disputed"] = True
    arcs, refs, used = topology(feats)
    doubt = set()
    for rec, shp in read("ne_10m_admin_0_boundary_lines_land"):
        if rec["FEATURECLA"].startswith(("International", "Lease", "Overlay")): continue
        for part in shape(shp.__geo_interface__).geoms if shape(shp.__geo_interface__).geom_type == "MultiLineString" else [shape(shp.__geo_interface__)]:
            p = [tuple(q) for q in np.round(np.asarray(part.coords)[:, :2] * Q).astype(np.int64).tolist()]
            doubt |= {frozenset(e) for e in zip(p, p[1:])}
    coast, borders, disputed = [], [], []
    for i, a in enumerate(arcs):
        if len(used[i]) > 1:
            hit = sum(frozenset(e) in doubt for e in zip(a, a[1:])) / (len(a) - 1)
            (disputed if hit > .5 else borders).append(i)
        elif not all(seam(p, q) for p, q in zip(a, a[1:])): coast.append(i)
    t = tints(refs, used)
    for k in info: info[k]["tint"] = t[k]; info[k]["polys"] = refs[k]
    lines = {"coast": coast, "borders": borders, "disputed": disputed}
    print(f"countries: {len(feats)} places, {len(arcs)} arcs, {sum(map(len, arcs))} points; {len(disputed)} disputed border pieces")
    save("world.json", {"q": Q, "places": info, "lines": lines, "arcs": [pack(a) for a in arcs]})
    small = [thin(a, COARSE) for a in arcs]
    print(f"  thinned to {sum(len(a) for a in small if a)} points, never more than {COARSE} degrees off")
    save("world-coarse.json", {"q": Q, "arcs": [pack(a) for a in small]})
    return feats


def water():
    def line(shp):
        g = shape(shp.__geo_interface__); return [pack([tuple(q) for q in np.round(np.asarray(reach_sea(list(l.coords)))[:, :2] * Q).astype(np.int64).tolist()]) for l in (g.geoms if hasattr(g, "geoms") else [g])]
    def reach_sea(c):  # the Fraser River stops 4 km short of the detailed coast near Vancouver: carry it on past Deas Island to its mouth
        return c + [(-123.0635, 49.1345), (-123.0815, 49.1233)] if np.hypot(c[-1][0] + 123.0406, c[-1][1] - 49.151) < .002 else c
    rivers = [{"rank": r["scalerank"], "name": r["name_en"] or r["name"] or "", "lines": line(s)} for r, s in read("10m_physical", "ne_10m_rivers_lake_centerlines") if s.points]
    lakes = []
    for r, s in read("10m_physical", "ne_10m_lakes"):
        lakes.append({"rank": r["scalerank"], "name": r["name_en"] or r["name"] or "", "polys": [[pack(q + [q[0]]) for q in rs] for rs in rings_of(s)]})
    print(f"water: {len(rivers)} rivers, {len(lakes)} lakes"); save("water.json", {"q": Q, "rivers": rivers, "lakes": lakes})


def states():
    feats, info = {}, {}
    for rec, shp in read("ne_10m_admin_1_states_provinces"):
        key = rec["iso_3166_2"] if rec["iso_3166_2"] and "~" not in rec["iso_3166_2"] and not rec["iso_3166_2"].startswith("-99") else rec["adm1_code"]
        while key in feats: key += "'"
        p = rings_of(shp)
        if not p: continue
        feats[key] = p
        info[key] = {"name": rec["name_en"] or rec["name"] or "", "in": KEY_FIX.get(rec["adm0_a3"], rec["adm0_a3"]), "kind": rec["type_en"] or "", "at": [round(rec["longitude"], 3), round(rec["latitude"], 3)], "box": main_box(p)}
    arcs, refs, used = topology(feats)
    for k in info: info[k]["polys"] = refs[k]
    inner = [i for i in range(len(arcs)) if len(used[i]) > 1 and len({info[k]["in"] for k in used[i]}) == 1]
    print(f"states: {len(feats)} places, {len(arcs)} arcs, {sum(map(len, arcs))} points")
    # 0.002 degrees is about 200 m: a third of a pixel at 4K when 8 degrees fill the frame
    save("states.json", {"q": Q, "places": info, "lines": {"borders": inner}, "arcs": [pack(thin(a, .002) or a) for a in arcs]})


def cities():
    """English names, as a viewer would expect to read them. `also` holds other spellings, so that searching for them works."""
    plain = lambda t: re.sub(r"[^a-z0-9]", "", unicodedata.normalize("NFKD", t).encode("ascii", "ignore").decode().lower())
    usual = {"New York City": "New York", "Washington": "Washington, D.C."}; rows = []
    for r, s in read("ne_10m_populated_places"):
        first = " ".join((r["NAME"] or "").split()); name = " ".join((r["NAME_EN"] or first).split()); name = usual.get(name, name) if r["ADM0_A3"] == "USA" and r["POP_MAX"] > 3e6 else name
        also = []
        for t in [first, r["NAMEASCII"] or "", *re.split(r"[|,]", r["NAMEALT"] or "")]:
            t = " ".join(t.split())
            if plain(t) and plain(t) not in [plain(x) for x in [name, *also]]: also.append(t)
        rows.append([name, round(r["LONGITUDE"], 4), round(r["LATITUDE"], 4), KEY_FIX.get(r["ADM0_A3"], r["ADM0_A3"]), r["ADM1NAME"] or "", int(r["POP_MAX"]), r["SCALERANK"], 1 if r["ADM0CAP"] == 1 else 0, "|".join(also)])
    rows.sort(key=lambda r: -r[5]); print(f"cities: {len(rows)}")
    save("cities.json", {"columns": ["name", "lon", "lat", "country", "state", "people", "rank", "capital", "also"], "rows": rows})


if __name__ == "__main__":
    os.makedirs(OUT, exist_ok=True); only = sys.argv[1:] or ["world", "water", "states", "cities"]
    for n in only: globals()[n]()
