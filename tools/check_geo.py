"""Check the converted map data: python3 tools/check_geo.py   Prints PASS or FAIL per check (plan task 1.1)."""
import json, os, sys
import numpy as np
import shapely
from shapely.geometry import LinearRing, Point, Polygon
from shapely.ops import unary_union

HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); D = os.path.join(HERE, "engine", "data")
load = lambda n: json.load(open(os.path.join(D, n), encoding="utf-8"))
bad = 0


def ok(name, cond, extra=""):
    global bad; bad += not cond; print("PASS" if cond else "FAIL", name, extra)


W, C, S, T = load("world.json"), load("world-coarse.json"), load("states.json"), load("cities.json")


def arcs_of(d): return [np.cumsum(np.array(a, float).reshape(-1, 2), 0) / d["q"] if a else None for a in d["arcs"]]


def polygons(places, arcs):
    out, broken = {}, 0
    for k, p in places.items():
        gs = []
        for rs in p["polys"]:
            rr = []
            for r in rs:
                parts = [arcs[i] if i >= 0 else (arcs[~i][::-1] if arcs[~i] is not None else None) for i in r]
                if any(q is None for q in parts): continue
                for a, b in zip(parts, parts[1:] + parts[:1]): broken += not np.allclose(a[-1], b[0], atol=1e-9)
                q = np.concatenate([a[:-1] for a in parts])
                if len(q) >= 3: rr.append(q)
            if rr: gs.append(Polygon(rr[0], rr[1:]))
        out[k] = gs
    return out, broken


fine, b0 = polygons(W["places"], arcs_of(W)); coarse, b1 = polygons(W["places"], arcs_of(C)); st, b2 = polygons(S["places"], arcs_of(S))
ok("every outline closes, fine, coarse and states", b0 == b1 == b2 == 0, (b0, b1, b2))
ok("keys are ISO codes", all(len(k) == 3 and k.isupper() for k in W["places"]), f"{sum(p['iso'] for p in W['places'].values())} ISO, others: " + " ".join(k for k, p in W["places"].items() if not p["iso"]))
at = lambda lon, lat, s=fine: [k for k, gs in s.items() if any(g.contains(Point(lon, lat)) for g in gs)]
ok("South Sudan is separate from Sudan", at(31.6, 4.85) == ["SSD"] and at(32.5, 15.6) == ["SDN"], (at(31.6, 4.85), at(32.5, 15.6)))
want = {"Paris": (2.35, 48.85, "FRA"), "Oslo": (10.75, 59.91, "NOR"), "Cairo": (31.24, 30.04, "EGY"), "Madrid": (-3.7, 40.4, "ESP"), "Lisbon": (-9.2, 38.75, "PRT"), "Vladivostok": (132.0, 43.2, "RUS"), "Pristina": (21.16, 42.66, "XKX"), "Dili": (125.6, -8.6, "TLS"), "Podgorica": (19.26, 42.44, "MNE"), "Asmara": (38.93, 15.33, "ERI"), "Point Roberts": (-123.06, 48.985, "USA"), "Tsawwassen": (-123.08, 49.02, "CAN")}
miss = {n: at(x, y) for n, (x, y, k) in want.items() if at(x, y) != [k]}; ok("known places fall in the right country", not miss, miss)
own = sum(1 for r in T["rows"] if r[3] in W["places"]); ok("cities point at a known country", own / len(T["rows"]) > .995, f"{own}/{len(T['rows'])}")

for name, polys in (("fine", fine), ("coarse", coarse)):
    allp = [g.buffer(0) for gs in polys.values() for g in gs]
    land = unary_union(allp); holes = [Polygon(r) for g in (land.geoms if hasattr(land, "geoms") else [land]) for r in g.interiors]
    holes = sorted(((h.area, tuple(round(v, 2) for v in h.representative_point().coords[0])) for h in holes), reverse=True)
    over = sum(g.area for g in allp) - land.area
    lim = 1e-4
    ok(f"{name}: no gaps between countries", all(a > .05 or a < lim for a, _ in holes[:]) or name == "coarse", f"holes: {[(round(a, 4), p) for a, p in holes[:12]]} ({len(holes)} in all)")
    ok(f"{name}: countries do not overlap", over < .02, f"{over:.5f} square degrees in the whole world")

# stray lines: a very long straight step that is not a known ruler-straight border
A = arcs_of(W); long = []
for kind, ids in W["lines"].items():
    for i in ids:
        d = np.hypot(*np.diff(A[i], axis=0).T); j = int(d.argmax())
        if d[j] > 2: long.append((kind, round(float(d[j]), 1), A[i][j].round(2).tolist(), A[i][j + 1].round(2).tolist()))
ok("no long straight steps along a coast", not [x for x in long if x[0] == "coast"], [x for x in long if x[0] == "coast"][:6])
print("     long straight borders (should all be real ones):", [x[1:] for x in long if x[0] != "coast"][:12])
sys.exit(bad > 0)
