"""Draws the icon of the quotes app: python3 quotes/tools/icon.py (needs Pillow)"""
import os, struct
from io import BytesIO
from PIL import Image, ImageDraw, ImageFilter
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "assets"); S = 2048
def shadow(shape, off, blur, a): s = Image.new("RGBA", (S, S)); s.paste((0, 0, 0, a), (0, off), shape); return s.filter(ImageFilter.GaussianBlur(blur))
mask = Image.new("L", (S, S)); ImageDraw.Draw(mask).rounded_rectangle([200, 200, 1847, 1847], 370, fill=255); icon = shadow(mask, 24, 24, 90)
desk = Image.new("RGBA", (S, S), "#6A5A42"); glow = Image.new("L", (S, S)); ImageDraw.Draw(glow).ellipse([300, 200, 1750, 1650], fill=120); desk.paste("#8A785A", (0, 0), glow.filter(ImageFilter.GaussianBlur(260)))
page = Image.new("L", (S, S)); ImageDraw.Draw(page).rectangle([480, 330, 1570, 2100], fill=255); page = page.rotate(4, Image.BICUBIC, center=(1024, 1024)); desk = Image.alpha_composite(desk, shadow(page, 30, 40, 150)); sheet = Image.new("RGBA", (S, S), "#F1E4C8"); d = ImageDraw.Draw(sheet)
def words(y, *w): [d.rounded_rectangle([a, y, b, y + 62], 31, fill="#2A2118") for a, b in w]
words(560, (640, 1000), (1060, 1420)); words(760, (640, 820), (880, 1300)); d.polygon([(610, 925), (1452, 905), (1466, 1072), (600, 1090)], fill="#F7C531"); words(966, (640, 940), (1000, 1420)); d.polygon([(606, 1122), (1236, 1110), (1244, 1276), (612, 1290)], fill="#F7C531"); words(1166, (640, 1200)); words(1366, (640, 900), (960, 1420)); words(1566, (640, 1100), (1160, 1330))
sheet = sheet.rotate(4, Image.BICUBIC, center=(1024, 1024)); desk.paste(sheet, (0, 0), page); desk.putalpha(mask); icon = Image.alpha_composite(icon, desk).resize((1024, 1024), Image.LANCZOS); icon.resize((512, 512), Image.LANCZOS).save(os.path.join(OUT, "icon.png")); parts = b""
for kind, size in ((b"ic11", 32), (b"ic12", 64), (b"ic07", 128), (b"ic13", 256), (b"ic08", 256), (b"ic14", 512), (b"ic09", 512), (b"ic10", 1024)):
    b = BytesIO(); icon.resize((size, size), Image.LANCZOS).save(b, "PNG"); parts += kind + struct.pack(">I", len(b.getvalue()) + 8) + b.getvalue()
open(os.path.join(OUT, "icon.icns"), "wb").write(b"icns" + struct.pack(">I", len(parts) + 8) + parts)
