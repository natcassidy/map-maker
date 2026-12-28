"""Check that a see-through video lines up with the whole map: python3 tools/check_see_through.py out/1-egypt-1080p24.mp4 out/1-egypt-1080p24.mov

Lays the see-through video over the whole map, as an editor would, and compares the result with the whole map itself. Then again with the
see-through one pushed one and two pixels each way. If the two line up, no push is better than any push, in every frame looked at.
Also: same size, same frame rate, same number of frames, a see-through background, and edges that are not darkened.
Needs: pip install opencv-python-headless numpy"""
import json, os, subprocess, sys
import cv2, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from export import ffmpeg

LOOK = 24  # frames compared, spread over the clip
BOX = np.ones((5, 5), np.uint8)


def facts(f):
    r = subprocess.run([ffmpeg().replace("ffmpeg", "ffprobe"), "-v", "error", "-count_packets", "-select_streams", "v", "-show_entries", "stream=codec_name,profile,pix_fmt,width,height,avg_frame_rate,nb_read_packets,color_space", "-of", "json", f], capture_output=True, text=True, check=True)
    return json.loads(r.stdout)["streams"][0]


def frames(f, w, h, kind, step):
    """every `step`th frame, as numbers from 0 to 255"""
    n = 4 if kind == "rgba64le" else 3; p = subprocess.Popen([ffmpeg(), "-v", "error", "-i", f, "-vf", f"select=not(mod(n\\,{step})),scale=in_color_matrix=bt709:in_range=tv:flags=accurate_rnd+full_chroma_int,format={kind}", "-fps_mode", "passthrough", "-f", "rawvideo", "-"], stdout=subprocess.PIPE)
    deep = kind.endswith("64le"); size = w * h * n * (2 if deep else 1)
    while len(b := p.stdout.read(size)) == size: yield np.frombuffer(b, np.uint16 if deep else np.uint8).reshape(h, w, n).astype(np.float32) / (257 if deep else 1)


def main(whole, clear):
    bad = 0
    def ok(n, c, x=""):
        nonlocal bad; bad += not c; print("PASS" if c else "FAIL", n, x)
    a, b = facts(whole), facts(clear); w, h = a["width"], a["height"]; same = ("width", "height", "avg_frame_rate", "nb_read_packets")
    ok("same size, frame rate and length", [a[k] for k in same] == [b[k] for k in same], " ".join(str(b[k]) for k in same))
    ok("ProRes 4444 with a see-through layer", b["codec_name"] == "prores" and b["profile"] == "4444" and b["pix_fmt"].startswith("yuva444p") and b.get("color_space") == "bt709", f'{b["profile"]} {b["pix_fmt"]}')
    step = max(1, int(a["nb_read_packets"]) // LOOK); empty, off, dark, seen = [], [], [], 0
    for F, C in zip(frames(whole, w, h, "rgb24", step), frames(clear, w, h, "rgba64le", step)):
        A = C[..., 3:] / 255; empty.append(float((A < .004).mean())); solid = A[..., 0] > .97
        if solid.sum() < 400: continue
        seen += 1; L = np.array([.2126, .7152, .0722], np.float32); f, c, al = F @ L, C[..., :3] @ L, A[..., 0]; cost = {}
        near = al > .02; near[:4] = near[-4:] = False; near[:, :4] = near[:, -4:] = False; ys, xs = np.nonzero(near)
        for dy in range(-2, 3):
            for dx in range(-2, 3): q = (ys - dy, xs - dx); cost[dx, dy] = float((al[q] * np.abs(c[q] - f[ys, xs])).mean())
        for way in ((1, 0), (0, 1)):  # a straight piece of border can slide along itself unseen, so each way counts only where a push makes a clear difference
            row = [cost[way[0] * k, way[1] * k] for k in range(-2, 3)]
            if min(row[0], row[4]) > 1.08 * min(row): off.append((int(np.argmin(row)) - 2, .5 * (row[1] - row[3]) / max(1e-6, row[1] + row[3] - 2 * row[2])))
        # a real edge has solid colour on one side and nothing on the other; the inside of a country that is fading in, or shows the footage through, is no edge
        s = solid.astype(np.uint8); edge = (al > .1) & (al < .9) & (cv2.dilate(s, BOX) > 0) & (cv2.dilate((al < .03).astype(np.uint8), BOX) > 0)
        beside = cv2.boxFilter((c * s).astype(np.float32), -1, (5, 5), normalize=False) / np.maximum(cv2.boxFilter(s.astype(np.float32), -1, (5, 5), normalize=False), 1)
        if edge.sum() > 200: dark.append((float(np.abs(c[edge] - beside[edge]).mean()), float(np.abs(c[edge] - al[edge] * beside[edge]).mean())))
    off = np.array(off); ok("something to compare", len(off) >= 6, f"{seen} frames, {len(off)} measurements"); ok("the background is see-through", min(empty) > .2, f"{min(empty):.0%} of the picture or more is empty")
    # shading beside a line that is still being drawn pulls a single frame by up to .17; a slip of half a pixel gave .59 at worst and .19 usually, so it is caught
    if len(off): ok("lines up exactly", (off[:, 0] == 0).all() and np.abs(off[:, 1]).max() < .25 and np.median(np.abs(off[:, 1])) < .05, f"worst {np.abs(off[:, 1]).max():.2f} of a pixel, usual {np.median(np.abs(off[:, 1])):.2f}")
    d = np.array(dark).mean(0) if dark else (0, 0); ok("edges are not darkened", d[0] < d[1] / 4, f"{d[0]:.1f} levels away from the solid colour beside them; darkened ones would be {d[1]:.1f}" if d[0] < d[1] else "they are mixed with black")
    return bad


if __name__ == "__main__": sys.exit(main(*sys.argv[1:3]) > 0)
