"""Draws the pictures the app itself shows, with the real map engine: the five look buttons and the app icon.
  python3 app/tools/pictures.py      (needs Playwright and Pillow, like tools/export.py)"""
import json, os, struct, subprocess, sys, tempfile
from io import BytesIO
from PIL import Image, ImageDraw, ImageFilter
ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..")); OUT = os.path.join(ROOT, "app", "assets")


def still(shots, look, t=9):
    with tempfile.TemporaryDirectory() as d:
        clip = os.path.join(d, "picture.json"); json.dump({"name": "p", "look": look, "shots": shots}, open(clip, "w"))
        f = subprocess.run([sys.executable, os.path.join(ROOT, "tools", "export.py"), clip, "--size", "1080p", "--stills", str(t)], check=True, capture_output=True, text=True).stdout.strip().split("\n")[-1]
        im = Image.open(f).convert("RGB"); im.load(); os.remove(f); return im


HL = {"doc": "#7A2E27", "field": "#DA942B", "night": "#EE9E33", "news": "#C8412F", "clean": "#3B74D6"}
egypt = [{"id": 1, "name": "", "secs": 6, "still": True, "names": [], "cam": {"lon": 32, "lat": 27.2, "deg": 21}, "marks": [{"id": 2, "kind": "hl", "keys": ["EGY"], "when": "after"}, {"id": 3, "kind": "point", "style": "circle", "text": "", "lon": 32.5, "lat": 30.4, "rx": 95, "ry": 115, "when": "after"}]}]
for look in HL:
    im = still(egypt, look); w, h = im.size; c = int(h * 1.6); im.crop(((w - c) // 2, 0, (w + c) // 2, h)).resize((480, 300), Image.LANCZOS).save(os.path.join(OUT, f"look-{look}.jpg"), quality=88)

# the icon: a piece of the map, with a route across it
sea = [{"id": 1, "name": "", "secs": 6, "still": True, "names": [], "cam": {"lon": 19, "lat": 38.6, "deg": 46}, "marks": []}]
im = still(sea, "field"); w, h = im.size; im = im.crop(((w - h) // 2, 0, (w + h) // 2, h)).resize((1648, 1648), Image.LANCZOS)
d = ImageDraw.Draw(im); P = [(250, 1260), (560, 960), (960, 1130), (1330, 560)]
def curve(n=400):
    for i in range(n + 1):
        t = i / n; a, b, c, e = P; yield tuple((1 - t) ** 3 * a[k] + 3 * t * (1 - t) ** 2 * b[k] + 3 * t * t * (1 - t) * c[k] + t ** 3 * e[k] for k in (0, 1))
def dot(p, r, col): d.ellipse([p[0] - r, p[1] - r, p[0] + r, p[1] + r], fill=col)
for r, col in ((66, "#FFFAEE"), (42, "#B02A1B")): [dot(p, r, col) for p in curve()]
for p, k in ((P[0], 1), (P[3], 1.45)): dot(p, 118 * k, "#B02A1B"); dot(p, 82 * k, "#FFFDF6")
dot(P[3], 62, "#B02A1B")
mask = Image.new("L", (2048, 2048)); ImageDraw.Draw(mask).rounded_rectangle([200, 200, 1847, 1847], 370, fill=255)
icon = Image.new("RGBA", (2048, 2048)); shadow = Image.new("RGBA", (2048, 2048), (0, 0, 0, 0)); shadow.paste((0, 0, 0, 90), (0, 24), mask); icon = Image.alpha_composite(icon, shadow.filter(ImageFilter.GaussianBlur(24)))
face = Image.new("RGBA", (2048, 2048)); face.paste(im, (200, 200)); face.putalpha(mask); icon = Image.alpha_composite(icon, face).resize((1024, 1024), Image.LANCZOS); icon.resize((512, 512), Image.LANCZOS).save(os.path.join(OUT, "icon.png"))
parts = b""
for kind, size in ((b"ic11", 32), (b"ic12", 64), (b"ic07", 128), (b"ic13", 256), (b"ic08", 256), (b"ic14", 512), (b"ic09", 512), (b"ic10", 1024)):
    b = BytesIO(); icon.resize((size, size), Image.LANCZOS).save(b, "PNG"); parts += kind + struct.pack(">I", len(b.getvalue()) + 8) + b.getvalue()
open(os.path.join(OUT, "icon.icns"), "wb").write(b"icns" + struct.pack(">I", len(parts) + 8) + parts)
print("Pictures drawn in", OUT)
