"""Turn the elevation files into mountain shading (plan task 1.2).

  python3 tools/build_relief.py          mountains and sea floor
  python3 tools/build_relief.py floor    only the sea floor

Reads   data/source/ETOPO_2022_*.tif and ne_10m_admin_0_countries.zip (to know land from sea)
Writes  engine/data/relief/{level}/{x}/{y}.webp and index.json, and the sea floor as a set of its own in engine/data/floor

Each picture is grey: 128 is flat ground, darker is a slope facing away from the light, lighter faces it. Light comes from the top left.
Level z has 3.75 * 2^z pixels per degree: levels 0 to 4 cover the world, 5 and 6 only the places with sharp elevation.
Every level is shaded afresh from smoothed ground, so wide views show whole mountain ranges as bold shapes and close views show ridges."""
import concurrent.futures, glob, json, math, multiprocessing, os, re, shutil, sys
import numpy as np, tifffile
from PIL import Image, ImageDraw
from scipy import ndimage as ndi

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from build_geo import read, SRC, OUT

N, PAD = 450, 48          # picture size, and extra ground worked out around it so that neighbours match
DEST = os.path.join(OUT, "relief")
WORLD = 4                 # the finest level the one-minute world file supports
merc = lambda lat: np.degrees(np.log(np.tan(np.pi / 4 + np.radians(lat) / 2)))
ilat = lambda m: np.degrees(2 * np.arctan(np.exp(np.radians(m))) - np.pi / 2)


def steep(z):
    """How much to exaggerate height. Wide views need far more, or everything but the Himalaya looks flat."""
    return 105 * 2 ** (-.78 * z)


class Ground:
    """Elevation that can be read at any scale: the source, then repeated halvings of it."""
    def __init__(self, a, lon, lat, per, wrap=False):
        self.lon, self.lat, self.per, self.wrap, self.steps = lon, lat, per, wrap, [a.astype(np.float32)]
        while min(self.steps[-1].shape) > 200: b = self.steps[-1]; b = b[:b.shape[0] // 2 * 2, :b.shape[1] // 2 * 2]; self.steps.append((b[::2, ::2] + b[1::2, ::2] + b[::2, 1::2] + b[1::2, 1::2]) / 4)

    def at(self, lons, lats, per):
        s = max(0, min(len(self.steps) - 1, int(math.floor(math.log2(self.per / per) + .01)))); a = self.steps[s]; p = self.per / 2 ** s
        x, y = (lons - self.lon) * p - .5, (self.lat - lats) * p - .5
        if self.wrap: x = x % a.shape[1]
        yy, xx = np.meshgrid(y, x, indexing="ij")
        return ndi.map_coordinates(np.pad(a, ((0, 0), (0, 1)), mode="wrap") if self.wrap and s < 2 else a, [yy, xx], order=1, mode="nearest")


def shade(h, z, ppd, lats):
    """h: heights in metres on a Mercator grid. Returns -1 (deep shadow) to 1 (full light)."""
    out = 0
    g = ndi.gaussian_filter(h, 1.1); gy, gx = np.gradient(g); m = 111320 * np.cos(np.radians(lats))[:, None] / ppd
    calm = 1 / (1 + .6 * ndi.gaussian_filter(np.hypot(gx, gy) / m * steep(z), 11))  # gentler where everything is steep, so names stay readable
    for blur, weight in ((1.1, .62), (3.2, .38)):  # crisp ridges, plus the broad shape beneath them
        g = ndi.gaussian_filter(h, blur); gy, gx = np.gradient(g)
        k = steep(z) * (1 if blur < 2 else 1.5) * calm; gx, gy = gx / m * k, gy / m * k
        lit = (gx * .62 + gy * .62 + 1.15) / np.sqrt(1 + gx * gx + gy * gy) / 1.15 - 1  # 0 on the flat; top left light
        out = out + weight * lit
    return np.where(out < 0, np.tanh(out * 1.55), np.tanh(out * 1.25))


def grid(z, x, y):
    n = 3 * 2 ** z; ppd = N * n / 360; i = np.arange(-PAD, N + PAD) + .5
    return -180 + (x * N + i) / ppd, ilat(180 - (y * N + i) / ppd), ppd


LAND = None


def land(lons, lats, ppd):
    """1 on land, 0 at sea, soft over a pixel or so."""
    w, h, up = len(lons), len(lats), 2; im = Image.new("L", (w * up, h * up)); d = ImageDraw.Draw(im); m0 = merc(lats[0]) + .5 / ppd; l0 = lons[0] - .5 / ppd
    for b, ring, hole in LAND:
        if b[2] < lons[0] or b[0] > lons[-1] or b[3] < lats[-1] or b[1] > lats[0]: continue
        d.polygon(np.c_[(ring[:, 0] - l0) * ppd * up, (m0 - ring[:, 1]) * ppd * up].ravel().tolist(), fill=0 if hole else 255)
    return np.asarray(im.resize((w, h), Image.BOX), np.float32) / 255


def load_land():
    global LAND; LAND = []
    for rec, s in read("ne_10m_admin_0_countries"):
        parts = list(s.parts) + [len(s.points)]; p = np.array(s.points)
        for a, b in zip(parts, parts[1:]):
            r = p[a:b]; area = np.dot(r[:-1, 0], r[1:, 1]) - np.dot(r[1:, 0], r[:-1, 1])
            if area < 0: LAND.append(((*r.min(0), *r.max(0)), np.c_[r[:, 0], merc(np.clip(r[:, 1], -85, 85))], False))  # outlines run clockwise; holes are filled by whoever is inside them


GROUND, SHARP = None, []


def tile(job):
    z, x, y = job; lons, lats, ppd = grid(z, x, y); m = land(lons, lats, ppd)
    if m.max() == 0: return None
    def heights(g): return np.where(m > .5, g.at(lons, lats, ppd), 0) * m
    if z <= WORLD: v = shade(heights(GROUND), z, ppd, lats)
    else:  # sharp squares, melting into the world shading at their outer edge
        h = GROUND.at(lons, lats, ppd); near = np.zeros_like(h); yy = merc(lats)
        for g, box in SHARP:
            e = np.minimum.reduce(np.broadcast_arrays((lons - box[0])[None], (box[2] - lons)[None], (yy - merc(box[1]))[:, None], (merc(box[3]) - yy)[:, None]))
            inside = e > 0
            if inside.any(): h = np.where(inside, g.at(lons, lats, ppd), h); near = np.maximum(near, inside)
        if not near.any(): return None
        blend = np.clip(edge(lons, yy) / .6, 0, 1); blend = blend * blend * (3 - 2 * blend)
        if not blend.any(): return None
        hm = np.where(m > .5, h, 0) * m; v = shade(hm, z, ppd, lats)
        px, py = x >> (z - WORLD), y >> (z - WORLD)  # the world picture this one sits in
        lo, la, pp = grid(WORLD, px, py); w = shade(np.where(land(lo, la, pp) > .5, GROUND.at(lo, la, pp), 0), WORLD, pp, la)
        gx = (lons + 180) * pp - px * N + PAD - .5; gy = (180 - yy) * pp - py * N + PAD - .5
        w = ndi.map_coordinates(w, np.meshgrid(gy, gx, indexing="ij"), order=1, mode="nearest"); v = v * blend + w * (1 - blend)
    v = v[PAD - 1:N + PAD + 1, PAD - 1:N + PAD + 1]  # keep one pixel of the neighbours, so joins never show
    g = np.where(v < 0, 128 + v * 92, 128 + v * 44)
    if np.abs(g - 128).max() < 2.5: return None
    f = os.path.join(DEST, str(z), str(x)); os.makedirs(f, exist_ok=True)
    Image.fromarray(np.clip(np.round(g), 0, 255).astype(np.uint8)).save(os.path.join(f, f"{y}.webp"), quality=72, method=5); return job


# How dark or light the water is at each depth, in grey steps: shallow water a little lighter, trenches a little darker
DEEP, TONE = (0, 150, 1200, 3500, 5500, 7000, 10000), (17, 15, 7, 0, -4, -11, -20)
FLOOR = os.path.join(OUT, "floor")


def floor(job):
    """The sea floor, kept apart from the mountains because only some looks show it. Much quieter than they are."""
    z, x, y = job; lons, lats, ppd = grid(z, x, y); m = land(lons, lats, ppd)
    if m.min() > .98: return None
    h = np.minimum(GROUND.at(lons, lats, ppd), 0) * (1 - m); mid = 111320 * np.cos(np.radians(lats))[:, None] / ppd; v = 0
    for blur, weight in ((1.8, .5), (5, .5)):  # softer than land: what looks like fine detail down there is mostly the paths of the ships that measured it
        gy, gx = np.gradient(ndi.gaussian_filter(h, blur)); k = steep(z) * .62; gx, gy = gx / mid * k, gy / mid * k
        v = v + weight * ((gx * .62 + gy * .62 + 1.15) / np.sqrt(1 + gx * gx + gy * gy) / 1.15 - 1)
    g = 128 + np.tanh(v * 1.3) * np.where(v < 0, 46, 30) + np.interp(-ndi.gaussian_filter(h, 2), DEEP, TONE)
    g = g[PAD - 1:N + PAD + 1, PAD - 1:N + PAD + 1]; f = os.path.join(FLOOR, str(z), str(x)); os.makedirs(f, exist_ok=True)
    Image.fromarray(np.clip(np.round(g), 0, 255).astype(np.uint8)).save(os.path.join(f, f"{y}.webp"), quality=86, method=5); return job


EDGE = None


def edge(lons, yy):
    """Distance in degrees to the outside of the sharp area (which may be several squares joined together)."""
    global EDGE
    if EDGE is None:
        g = np.zeros((1440, 1440), bool); c = -180 + (np.arange(1440) + .5) / 4
        for _, b in SHARP: g |= ((c > b[0]) & (c < b[2]))[None] & ((c > merc(b[1])) & (c < merc(b[3])))[:, None]
        EDGE = ndi.distance_transform_edt(g) / 4
    return ndi.map_coordinates(EDGE, np.meshgrid((yy + 180) * 4 - .5, (lons + 180) * 4 - .5, indexing="ij"), order=1) - .12


def setup():
    global GROUND
    GROUND = Ground(tifffile.memmap(CACHE) if os.path.exists(CACHE) else None, -180, 90, 60, True); load_land()
    for f in sorted(glob.glob(os.path.join(SRC, "ETOPO_2022_v1_15s_*.tif"))):
        ns, la, ew, lo = re.search(r"_([NS])(\d+)([EW])(\d+)_", f).groups(); la, lo = int(la) * (1 if ns == "N" else -1), int(lo) * (1 if ew == "E" else -1)
        SHARP.append((Ground(tifffile.imread(f), lo, la, 240), (lo, la - 15, lo + 15, la)))


def rows(got):
    """Which pictures there are: [level, y, first x, last x, first x, last x ...]"""
    by, out = {}, []
    for z, x, y in sorted(got): by.setdefault((z, y), []).append(x)
    for (z, y), xs in sorted(by.items()):
        r = [z, y]
        for x in xs:
            if len(r) > 2 and r[-1] == x - 1: r[-1] = x
            else: r += [x, x]
        out.append(r)
    return out


def finish(where, got, top, more):
    json.dump({"size": N, "world": WORLD, **more, "tiles": rows(got)}, open(os.path.join(where, "index.json"), "w"), separators=(",", ":"))
    size = sum(os.path.getsize(f) for f in glob.glob(where + "/*/*/*.webp")); print(f"{os.path.basename(where)}: {len(got)} pictures, {size / 1e6:.1f} MB; per level", [sum(t[0] == z for t in got) for z in range(top + 1)], flush=True)


CACHE = os.path.join(SRC, "world60s.plain.tif")
if __name__ == "__main__":
    top, only = 6, "floor" in sys.argv
    if not os.path.exists(CACHE): tifffile.imwrite(CACHE, tifffile.imread(os.path.join(SRC, "ETOPO_2022_v1_60s_N90W180_surface.tif")).astype(np.float32))
    setup(); jobs = []
    pool = lambda: concurrent.futures.ProcessPoolExecutor(os.cpu_count(), mp_context=multiprocessing.get_context("fork"))  # workers share the loaded elevation
    shutil.rmtree(FLOOR, ignore_errors=True)
    with pool() as ex: finish(FLOOR, [t for t in ex.map(floor, [(z, x, y) for z in range(WORLD + 1) for x in range(3 * 2 ** z) for y in range(3 * 2 ** z)], chunksize=16) if t], WORLD, {"dull": []})
    if only: sys.exit()
    shutil.rmtree(DEST, ignore_errors=True)
    for z in range(0, top + 1):
        n = 3 * 2 ** z; w = 360 / n
        for x in range(n):
            for y in range(n):
                b = (-180 + x * w, 180 - (y + 1) * w, -180 + (x + 1) * w, 180 - y * w)
                if z <= WORLD or any(b[0] < s[2] and b[2] > s[0] and b[1] < merc(s[3]) and b[3] > merc(s[1]) for _, s in SHARP): jobs.append((z, x, y))
    with pool() as ex: got = [t for t in ex.map(tile, jobs, chunksize=16) if t]
    have = {(s[0], s[1]) for _, s in SHARP}; dull = set()  # 15 degree squares with hills but no sharp file: the engine keeps sharp levels out of any frame that shows one
    for z, x, y in got:
        if z != WORLD: continue
        w = 360 / (3 * 2 ** z)
        for px in (.02, .98):
            for py in (.02, .98):
                c = (int(math.floor((-180 + (x + px) * w) / 15) * 15), int(math.floor(float(ilat(180 - (y + py) * w)) / 15) * 15))
                if c not in have: dull.add(c)
    finish(DEST, got, top, {"dull": sorted(dull)})
