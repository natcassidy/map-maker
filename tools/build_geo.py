"""Turn the downloaded map files into what the engine reads (plan task 1.1).

  python3 tools/build_geo.py

Reads   data/source/*.zip          (see tools/fetch_data.py)
Writes  engine/data/world.json         countries, finest detail
        engine/data/world-coarse.json  the same arcs, thinned for wide views
        engine/data/water.json         rivers and lakes
        engine/data/states.json        states and provinces
        engine/data/cities.json        cities and towns
        engine/data/nature.json        seas, straits, deserts, mountains, rivers and regions: names to search for and to write on the sea

How shapes are stored. Neighbouring countries share a border, so the border is stored once, as an "arc", and both
countries point at it. That is why no gap or double line can appear between them, at any detail level.
  arcs[i]            [lon, lat, dlon, dlat, ...] in units of 1/100000 degree, each step relative to the last
  places[k].polys    [[ring, ...], ...]; a ring is a list of arc numbers, ~n meaning arc n walked backwards
  coast / borders / disputed   the arc numbers to draw as each kind of line
  areas[a].polys     land that more than one country claims, cut out of the country that holds it (areas[a].own)
  disputes[d][c]     what changes hands when the maker of a map picks choice c in dispute d: give {piece: country}, and new boxes to frame
  sides[i]           the pieces on both sides of arc i, where one of them can change hands. No line is drawn between two pieces of one country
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


# Land that is held by one country and claimed by another. Natural Earth draws the holder; the app lets the maker of a map choose.
# area: (code in the disputed areas file, the country that holds it)
AREAS = {"crimea": ("B89", "RUS"), "sahara": ("B19", "MAR"), "golan": ("B16", "ISR"), "kurils": ("B29", "RUS"), "halaib": ("B93", "EGY"), "arunachal": ("B00", "IND"),
         "jammu": ("B05", "IND"), "azad": ("B09", "PAK"), "gilgit": ("B08", "PAK"), "aksai": ("B07", "CHN"), "shaksam": ("B06", "CHN")}
# dispute: {choice: {area or whole country: who gets it}}. Leaving a dispute out means: whoever holds it today.
DISPUTES = {"crimea": {"UKR": {"crimea": "UKR"}}, "sahara": {"ESH": {"sahara": "ESH"}, "MAR": {"ESH": "MAR"}}, "golan": {"SYR": {"golan": "SYR"}}, "kurils": {"JPN": {"kurils": "JPN"}},
            "halaib": {"SDN": {"halaib": "SDN"}}, "arunachal": {"CHN": {"arunachal": "CHN"}}, "kosovo": {"SRB": {"XKX": "SRB"}}, "cyprus": {"CYP": {"CYN": "CYP"}}, "somaliland": {"SOM": {"SOL": "SOM"}}, "taiwan": {"CHN": {"TWN": "CHN"}},
            "kashmir": {"IND": {"azad": "IND", "gilgit": "IND", "aksai": "IND", "shaksam": "IND", "KAS": "IND"}, "PAK": {"jammu": "PAK", "KAS": "PAK"}}}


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


def cut_out(raw):
    """Take the disputed areas out of the countries that hold them. They keep sharing one border, so no gap or line can show between them."""
    snap = lambda g: shapely.set_precision(g, 1 / Q); shapes = {r["BRK_A3"]: shape(s.__geo_interface__) for r, s in read("ne_10m_admin_0_disputed_areas")}; out = {}
    for a, (code, own) in AREAS.items():
        g, d = snap(raw[own][1]), snap(shapes[code])
        if a == "kurils": isles = [(p, p.intersection(d).area > .5 * p.area) for p in g.geoms]; piece, rest = (MultiPolygon([p for p, y in isles if y is t]) for t in (True, False))  # whole islands
        else: piece, rest = snap(g.intersection(d)), snap(g.difference(d))
        assert abs(piece.area - d.area) < .006 and abs(piece.area + rest.area - g.area) < 1e-6, a
        out[a], raw[own][1] = piece, rest
    return out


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
    whole = {ne: r[1] for ne, r in raw.items()}; areas = cut_out(raw); key_of = {}
    seen = {r[2] for ne, r in raw.items() if r[2] == ne}
    for ne, (rec, g, iso) in raw.items():
        key = KEY_FIX.get(ne) or (iso if iso not in ("-99", "") and (iso == ne or iso not in seen) else ne)
        assert key not in feats, key
        feats[key] = rings_of(g); key_of[key] = ne
        info[key] = {"name": NAMES.get(key) or rec["NAME_LONG"] or rec["NAME"], "iso": key == iso or key == "XKX", "sov": rec["SOVEREIGNT"],
                     "at": CENTRE.get(key) or [round(rec["LABEL_X"], 3), round(rec["LABEL_Y"], 3)], "box": MAIN.get(key) or main_box(rings_of(whole[ne])), "rank": rec["LABELRANK"]}
        if rec["TYPE"] in ("Disputed", "Indeterminate") or rec["NOTE_ADM0"] == "Disputed": info[key]["disputed"] = True
    for a, g in areas.items(): feats[a] = rings_of(g)
    arcs, refs, parts = topology(feats); holds = {a: own for a, (_, own) in AREAS.items()}; used = {i: {holds.get(k, k) for k in ks} for i, ks in parts.items()}
    moves = {p for c in DISPUTES.values() for give in c.values() for p in give}; sides = {i: sorted(ks) for i, ks in parts.items() if len(ks) > 1 and ks & moves}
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
        elif len(parts[i]) > 1: disputed.append(i)  # inside one country today: a line only if the area goes to another
        elif not all(seam(p, q) for p, q in zip(a, a[1:])): coast.append(i)
    t = tints(info, used)
    for k in info: info[k]["tint"] = t[k]; info[k]["polys"] = refs[k]
    lines = {"coast": coast, "borders": borders, "disputed": disputed}

    def box_with(k, give):  # the frame that suits a country once the choice is made
        gone = unary_union([areas[p] if p in areas else whole[key_of[p]] for p, to in give.items() if to != k]); more = [areas[p] if p in areas else whole[key_of[p]] for p, to in give.items() if to == k]
        return main_box(rings_of(shapely.set_precision(unary_union([shapely.set_precision(whole[key_of[k]].difference(gone), 1 / Q), *more]), 1 / Q)))
    choices = {d: {c: {"give": give, "box": {k: box_with(k, give) for k in {*give.values(), *(holds[p] for p in give if p in holds)} if k not in MAIN}} for c, give in cs.items()} for d, cs in DISPUTES.items()}
    print(f"countries: {len(feats)} places, {len(arcs)} arcs, {sum(map(len, arcs))} points; {len(disputed)} disputed border pieces")
    save("world.json", {"q": Q, "places": info, "lines": lines, "areas": {a: {"own": holds[a], "polys": refs[a]} for a in areas}, "disputes": choices, "sides": sides, "arcs": [pack(a) for a in arcs]})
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


# Names that are wrong, shortened or odd in the source.
SAY = {"Nullabor Plain": "Nullarbor Plain", "Ahag": "Ahaggar Mountains", "horn of Africa": "Horn of Africa", "Appennino Ligure": "Apennines", "Enugu Nigeria": "Niger Delta", "Mainland Tasmania": "Tasmania", "Kola": "Kola Peninsula", "Pamir mountains": "Pamir Mountains",
       "Crystal Mountain": "Crystal Mountains", "Southern Alps/Kā Tiritiri o te Moana": "Southern Alps", "Mac. Robertson Land": "Mac. Robertson Land", "Knud Ramussen Land": "Knud Rasmussen Land", "Hangzhouwan": "Hangzhou Bay", "Atlantic coastal plain": "Atlantic Coastal Plain", "Balkans": "The Balkans",
       "Pontic-Caspian steppe": "Pontic-Caspian Steppe", "Amazon basin": "Amazon Basin", "Congo basin": "Congo Basin", "Murray–Darling basin": "Murray–Darling Basin", "Mississippi River Delta": "Mississippi Delta", "Indus River Delta": "Indus Delta", "Shelikhov Gulf": "Shelikhov Gulf", "Tikahtnu Inlet": "Cook Inlet",
       "Turan Depression": "Turan Lowland", "Hokkaidō": "Hokkaido", "Absheron peninsula": "Absheron Peninsula", "Mainland Southeast Asia": "Indochina", "Great Rift Valley": "Great Rift Valley", "Garabogazköl": "Garabogazköl", "Uummannaq fjord": "Uummannaq Fjord", "Tuamotus": "Tuamotu Islands"}
ALSO = {"Persian Gulf": "Arabian Gulf", "Sea of Japan": "East Sea", "English Channel": "La Manche", "Rub' al Khali": "Empty Quarter", "Bab-el-Mandeb": "Bab al-Mandab|Gate of Tears", "Bosporus": "Bosphorus", "Dardanelles": "Gallipoli Strait", "Gobi Desert": "Gobi", "Sahara": "Sahara Desert", "Ural Mountains": "Urals",
        "Himalayas": "Himalaya", "Rocky Mountains": "Rockies", "The Balkans": "Balkan Peninsula", "Crimean Peninsula": "Crimea", "Black Sea": "Euxine", "Falkland Islands": "Malvinas", "South China Sea": "West Philippine Sea", "Tibetan Plateau": "Tibet", "Appalachian Mountains": "Appalachia", "Gulf of Mexico": "Gulf of America",
        "Southern Ocean": "Antarctic Ocean", "Ahaggar Mountains": "Hoggar", "Lake Victoria": "Victoria Nyanza", "North Atlantic Ocean": "Atlantic Ocean", "South Atlantic Ocean": "Atlantic Ocean", "North Pacific Ocean": "Pacific Ocean", "South Pacific Ocean": "Pacific Ocean", "Aral Sea": "", "Kamchatka Peninsula": "Kamchatka", "Greater Khingan": "Khingan"}
# Places people look for that the source does not have as such: name, kind, lon, lat, width and height in degrees, rank, other names.
BY_HAND = [
    ("Strait of Hormuz", "Strait", 56.45, 26.55, 2.6, 1.5, 1, "Hormuz"), ("Suez Canal", "Canal", 32.34, 30.62, .8, 1.5, 1, "Suez"), ("Panama Canal", "Canal", -79.72, 9.13, .7, .6, 1, ""), ("Kiel Canal", "Canal", 9.6, 54.2, 1.1, .6, 6, "Nord-Ostsee-Kanal"), ("Corinth Canal", "Canal", 22.985, 37.935, .2, .1, 6, ""),
    ("Strait of Dover", "Strait", 1.45, 51.0, 1.2, .7, 4, "Pas de Calais"), ("Kerch Strait", "Strait", 36.6, 45.25, .6, .8, 5, ""), ("Strait of Messina", "Strait", 15.6, 38.1, .5, .6, 6, ""), ("Strait of Otranto", "Strait", 18.9, 40.2, 1.4, .8, 6, ""), ("Bering Strait", "Strait", -168.9, 65.9, 6, 2.4, 3, ""), ("Sunda Strait", "Strait", 105.4, -6.0, 1.4, 1, 5, ""), ("Lombok Strait", "Strait", 115.8, -8.7, .7, .9, 6, ""),
    ("Middle East", "Region", 45, 29, 32, 24, 1, "Near East"), ("Central Asia", "Region", 66, 43.5, 38, 20, 2, ""), ("Southeast Asia", "Region", 113, 6, 46, 36, 1, "South East Asia"), ("South Asia", "Region", 80, 22, 36, 30, 2, ""), ("East Asia", "Region", 118, 36, 56, 32, 2, "Far East"), ("North Africa", "Region", 11, 27, 52, 20, 2, "Maghreb"), ("West Africa", "Region", -3, 12.5, 34, 20, 2, ""),
    ("East Africa", "Region", 37, 1, 22, 28, 2, ""), ("Southern Africa", "Region", 24, -23, 26, 24, 2, ""), ("Sub-Saharan Africa", "Region", 20, -3, 66, 50, 3, ""), ("Western Europe", "Region", 3, 48, 24, 20, 2, ""), ("Eastern Europe", "Region", 31, 51, 30, 18, 2, ""), ("Central Europe", "Region", 15, 49.5, 20, 11, 2, ""), ("Southern Europe", "Region", 12, 41, 42, 13, 3, ""), ("Baltic states", "Region", 25, 57, 8, 6, 3, "Baltics"),
    ("Benelux", "Region", 5.2, 51.3, 5, 4.2, 4, "Low Countries"), ("Latin America", "Region", -70, -10, 82, 84, 2, ""), ("Caucasus", "Region", 44, 42.2, 11, 6, 2, "Caucasia"), ("Nordic countries", "Region", 16, 63, 30, 17, 3, "Scandinavia and Finland"), ("Kashmir", "Region", 76.2, 34.6, 8, 5, 3, "Jammu and Kashmir"), ("Golan Heights", "Region", 35.79, 33.02, .4, .75, 4, "Golan"), ("Donbas", "Region", 38.4, 48.3, 4, 3, 4, "Donbass"), ("Kurdistan", "Region", 43.2, 37, 10, 5, 5, ""),
    ("Transylvania", "Region", 24.2, 46.4, 4.5, 2.6, 5, ""), ("Bavarian Alps", "Mountains", 11.3, 47.5, 3, .8, 7, ""), ("Silicon Valley", "Region", -122.0, 37.4, .8, .6, 6, ""), ("Sinai Peninsula", "Peninsula", 33.8, 29.4, 2.8, 3.6, 3, "Sinai"), ("Gaza Strip", "Region", 34.4, 31.42, .4, .4, 4, "Gaza"), ("West Bank", "Region", 35.27, 31.95, .8, 1.3, 4, ""),
    ("Cape of Good Hope", "Cape", 18.47, -34.36, .6, .5, 4, ""), ("Cape Horn", "Cape", -67.27, -55.98, 2, 1.2, 4, ""), ("Aral Sea", "Lake", 59.6, 45.1, 3.4, 3.2, 3, ""), ("Bermuda Triangle", "Region", -71, 26, 17, 15, 5, ""), ("Polynesia", "Island group", -155, -10, 60, 60, 4, ""), ("Spratly Islands", "Island group", 114, 9.5, 5, 5, 5, ""), ("Paracel Islands", "Island group", 112, 16.4, 2, 1.5, 5, ""), ("Mount Fuji", "Mountain", 138.73, 35.363, .5, .3, 3, "Fujiyama"), ("Matterhorn", "Mountain", 7.658, 45.976, .4, .25, 6, ""), ("Mount Vesuvius", "Mountain", 14.426, 40.821, .3, .2, 5, "Vesuvius"), ("Mount Etna", "Mountain", 14.993, 37.751, .5, .4, 5, "Etna"),
]
# Where to write and how to frame the big ones, whose own shapes give an odd middle: kind, lon, lat, box
PUT = {"Europe": ("Continent", 15, 50, [-11, 35, 41, 66]), "Asia": ("Continent", 88, 46, [26, -8, 148, 70]), "Africa": ("Continent", 20, 8, [-17.5, -34.8, 51.4, 37.3]), "North America": ("Continent", -100, 45, [-165, 12, -52, 72]), "South America": ("Continent", -59, -12, [-81.3, -55.7, -34.9, 12.2]),
       "Scandinavia": ("Peninsula", 15.5, 63, [4.8, 55.3, 31, 71.1]), "Sahara": ("Desert", 6, 24, [-17, 14, 38, 34.6]), "Siberia": ("Region", 100, 62, [68, 49.4, 153.1, 73.7]), "Himalayas": ("Mountains", 84, 28.6, [73.5, 26.5, 96, 36]), "Arctic Ocean": ("Ocean", 0, 81, [-70, 68, 70, 84]), "Southern Ocean": ("Ocean", 20, -62, [-50, -70, 90, -50]),
       "North European Plain": ("Plain", 25, 53, [-4.7, 45, 60, 65]), "Iberian Peninsula": ("Peninsula", -4.4, 40.2, [-9.5, 36, 3.3, 43.8]), "Indochina": ("Peninsula", 103, 17, [93.3, 8.6, 109.4, 27]), "Alaska": ("Region", -152, 65, [-170, 53, -129, 72]), "Central America": ("Region", -86, 14, [-95.2, 7.2, -77.7, 21.6])}
# More spots to write the name of a big sea, for frames that show only a part of it: name, lon, lat, width, height.
MORE_SPOTS = [("Mediterranean Sea", 5.5, 38.4, 13, 5), ("Mediterranean Sea", 18.5, 34.3, 15, 4), ("Red Sea", 36.9, 23.6, 4.5, 8), ("Red Sea", 38.6, 20.3, 4.5, 6), ("North Atlantic Ocean", -20, 44, 22, 24), ("North Atlantic Ocean", -48, 24, 40, 24), ("North Atlantic Ocean", -26, 22, 16, 20), ("South Atlantic Ocean", -4, -14, 30, 24), ("Indian Ocean", 60, -8, 26, 20),
              ("Indian Ocean", 100, -20, 24, 20), ("North Pacific Ocean", 150, 32, 24, 20), ("North Pacific Ocean", -132, 34, 22, 22), ("North Pacific Ocean", -108, 12, 26, 14), ("South Pacific Ocean", -86, -18, 20, 24), ("Black Sea", 37, 43, 7, 3), ("Arabian Sea", 59.5, 15.5, 12, 8), ("Caspian Sea", 50.5, 42.3, 4, 5), ("Baltic Sea", 19.5, 57.2, 5, 6), ("South China Sea", 111, 8.5, 9, 8), ("Caribbean Sea", -68, 14.7, 12, 5), ("Gulf of Mexico", -87, 26, 9, 6)]
SEA = {"sea": "Sea", "gulf": "Gulf", "bay": "Bay", "strait": "Strait", "sound": "Sound", "channel": "Channel", "lagoon": "Lagoon", "fjord": "Fjord", "ocean": "Ocean", "inlet": "Inlet"}
LAND = {"Island": "Island", "Island group": "Island group", "Range/mtn": "Mountains", "Pen/cape": "Peninsula", "Peninsula": "Peninsula", "Desert": "Desert", "Plateau": "Plateau", "Geoarea": "Region", "Plain": "Plain", "Depression": "Region", "Valley": "Valley", "Wetlands": "Wetland", "Delta": "River delta", "Basin": "Basin", "Lowland": "Plain", "Gorge": "Canyon", "Tundra": "Tundra", "Isthmus": "Isthmus", "Foothills": "Region", "Continent": "Continent", "Coast": "Coast", "Lake": "Lakes"}


def nature():
    """Names of seas, straits, deserts, mountains, rivers and regions. Only a spot to write the name and a box to frame it: their shapes are not kept."""
    up = lambda lat: math.degrees(math.log(math.tan(math.pi / 4 + math.radians(max(-84, min(84, lat))) / 2))); down = lambda y: math.degrees(2 * math.atan(math.exp(math.radians(y))) - math.pi / 2)
    lands = {i["name"].lower() for i in json.load(open(os.path.join(OUT, "world.json"), encoding="utf-8"))["places"].values()}; rows, seen = [], set()

    def spot(g):  # the middle of its roomiest part, and a box round all of it. Parts on both sides of the date line belong together
        ps = [p for p in (g.geoms if hasattr(g, "geoms") else [g]) if p.geom_type == "Polygon" and p.area > 1e-9]
        if any(p.bounds[0] < -179.9 for p in ps) and any(p.bounds[2] > 179.9 for p in ps): ps = [shapely.transform(p, lambda a: a + [360, 0]) if p.centroid.x < 0 else p for p in ps]; ps = [p.buffer(1e-6) for p in ps]
        flat = unary_union([shapely.transform(p, lambda a: np.c_[a[:, 0], [up(v) for v in a[:, 1]]]).buffer(0) for p in ps])
        if flat.is_empty: g = unary_union(ps); return g.centroid.x, g.centroid.y, g.bounds  # right by the pole
        big = max(flat.geoms, key=lambda p: p.area) if hasattr(flat, "geoms") else flat
        b = big.bounds; c = shapely.maximum_inscribed_circle(big, tolerance=max(.002, min(b[2] - b[0], b[3] - b[1]) / 60)).coords[0]; b = flat.bounds
        return c[0], down(c[1]), (b[0], down(b[1]), b[2], down(b[3]))

    def add(name, kind, group, lon, lat, box, rank, also="", twice=False):
        name = " ".join(SAY.get(name, name).split()); name = name[:1].upper() + name[1:]; near = (name.lower(), round(lon / 6), round(lat / 6))
        if not name or name.lower() in lands or (near in seen and not twice): return
        seen.add(near); other = [t for t in dict.fromkeys(" ".join(t.split()) for t in (ALSO.get(name, "") + "|" + also).split("|")) if t and t.lower() != name.lower()]
        rows.append([name, kind, group, round(lon, 3), round(lat, 3), [round(v, 2) for v in box], rank, "|".join(other)])

    for name, kind, lon, lat, w, h, rank, also in BY_HAND: add(name, kind, "sea" if kind in ("Strait", "Canal") else "lake" if kind == "Lake" else "peak" if kind in ("Mountain", "Cape") else "land", lon, lat, (lon - w / 2, lat - h / 2, lon + w / 2, lat + h / 2), rank, also)
    for r, s in read("10m_physical", "ne_10m_geography_marine_polys"):
        kind = SEA.get(r["featurecla"]); name = r["name"].title() if kind == "Ocean" else r["name_en"] or r["name"] or ""
        if kind and name: add(name, kind, "sea", *spot(shape(s.__geo_interface__)), r["scalerank"])
    for r, s in read("10m_physical", "ne_10m_geography_regions_polys"):
        kind, name = LAND.get(r["FEATURECLA"]), r["NAME_EN"] or r["NAME"] or ""
        if r["NAME"] == "CORD. CENTRAL": name = "Cordillera Central"
        if not kind or not name or r["SCALERANK"] > (4 if r["REGION"] == "Antarctica" else 6) or name in ("Big Bend", "Grande Sertão Veredas National Park", "Stanovoy Range") and kind != "Mountains": continue
        add(name, kind, "land", *spot(shape(s.__geo_interface__)), r["SCALERANK"], "" if "." in r["NAME"] else r["NAME"].title())
    rivers = collections.defaultdict(list)
    for r, s in read("10m_physical", "ne_10m_rivers_lake_centerlines"):
        name = r["name_en"] or r["name"]
        if not name or not s.points or r["scalerank"] > 6 or "Canal" in name: continue
        g = shape(s.__geo_interface__); name = re.sub(r" River$", "", name)
        for q in rivers[name]:  # the same river in several stretches, or another river of that name far away
            if g.distance(q["g"]) < 1.5: q["g"] = q["g"].union(g); q["rank"] = min(q["rank"], r["scalerank"]); q["also"].add(r["name"] or ""); break
        else: rivers[name].append({"g": g, "rank": r["scalerank"], "also": {r["name"] or ""}})
    for name, qs in rivers.items():
        for q in qs:
            long = max(q["g"].geoms, key=lambda l: l.length) if hasattr(q["g"], "geoms") else q["g"]; p = long.interpolate(.5, normalized=True); add(name, "River", "river", p.x, p.y, q["g"].bounds, q["rank"] + 1, "|".join(sorted(q["also"])) + "|" + name + " River|River " + name)
    for r, s in read("10m_physical", "ne_10m_lakes"):
        name = r["name"] or ""
        if not name or r["scalerank"] > 4: continue
        name = re.sub(r"^(Lago de|Lago|Lac|Ozero) ", "Lake ", name); name = re.sub(r"^(.*) (Hu|Nuur|Co)$", r"Lake \1", name); add(name, "Lake", "lake", *spot(shape(s.__geo_interface__)), r["scalerank"] + 2, "|".join([r["name"], r["name_en"] or ""]))
    for r, s in read("10m_physical", "ne_10m_geography_regions_elevation_points"):
        name = (r["name_en"] or r["name"] or "").strip()
        if name and r["scalerank"] <= 5 and r["featurecla"] in ("mountain", "pass", "volcano"): x, y = s.points[0]; add(name, "Pass" if r["featurecla"] == "pass" else "Mountain", "peak", x, y, (x - .4, y - .25, x + .4, y + .25), r["scalerank"] + 1, "|".join([r["name"] or "", re.sub(r"^(Mount|Cerro|Gora|Mt\.?) ", "", r["name"] or "")]))
    for r in rows:
        if r[0] in PUT: r[1], r[3], r[4], r[5] = PUT[r[0]]
    assert set(PUT) <= {r[0] for r in rows}
    for name, lon, lat, w, h in MORE_SPOTS: rows.append([name, "", "spot", lon, lat, [lon - w / 2, lat - h / 2, lon + w / 2, lat + h / 2], next(r[6] for r in rows if r[0] == name) + .5, ""])
    rows.append(["Spratly Islands", "Island group", "land", 114.2, 9.8, [111.4, 7.3, 116.6, 11.6], 4, "Nansha Islands"])  # missing from Natural Earth's list, though its reefs are on the map
    rows.sort(key=lambda r: (r[6], r[0])); print(f"nature: {len(rows)} names")
    save("nature.json", {"columns": ["name", "kind", "group", "lon", "lat", "box", "rank", "also"], "rows": rows})


if __name__ == "__main__":
    os.makedirs(OUT, exist_ok=True); only = sys.argv[1:] or ["world", "water", "states", "cities", "nature"]
    for n in only: globals()[n]()
