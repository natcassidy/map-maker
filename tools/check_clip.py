"""Check finished videos: python3 tools/check_clip.py clips/4-red-sea.json out/4-red-sea-1080p24.mp4

1. The file has the size, frame rate and length it should, in a form DaVinci Resolve reads (H.264, 4:2:0, Rec.709).
2. Nothing jumps. For every pair of frames the engine says exactly how the map should have moved. This lines the two frames
   up by that amount and measures what is left. A wobble of the map is a leftover shift in most of six patches across the frame;
   marks that pop up or draw themselves only touch some. A jump or a flash is a difference that lasts a frame or two; a fade lasts many.
Needs: pip install opencv-python-headless numpy"""
import json, os, re, subprocess, sys
import cv2, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from export import SPARE, SIZES, open_page, serve, ffmpeg

PTS = """([shots, look, times, w, h]) => { const c = { width: w, height: h }; const at = t => MapCore.frame(shots, t, look, { exact: true }).cam;
  return times.map(([a, b]) => { const A = at(a), B = at(b); return [[.2, .2], [.8, .2], [.8, .8], [.2, .8]].map(([x, y]) => { const q = MapCore.back(c, A, x * w, y * h); return [x * w, y * h, ...MapCore.project(c, B, q[0], q[1]).slice(0, 2)]; }); }); }"""


def main(clip_file, video):
    clip = json.load(open(clip_file, encoding="utf-8")); bad = 0
    def ok(n, c, x=""):
        nonlocal bad; bad += not c; print("PASS" if c else "FAIL", n, x)
    i = json.loads(subprocess.run([ffmpeg().replace("ffmpeg", "ffprobe"), "-v", "error", "-count_packets", "-select_streams", "v", "-show_entries", "stream=codec_name,profile,pix_fmt,width,height,avg_frame_rate,nb_read_packets,duration,color_space", "-of", "json", video], capture_output=True, text=True, check=True).stdout)["streams"][0]
    m = re.search(r"-(\w+?p|4k)(\d\d)\.mp4$", video); size, fps = SIZES[m[1]], int(m[2]); want = sum(s["secs"] for s in clip["shots"]) + SPARE; n = int(i["nb_read_packets"])
    ok("size", (i["width"], i["height"]) == size, f'{i["width"]} x {i["height"]}'); ok("frame rate", i["avg_frame_rate"] == f"{fps}/1", i["avg_frame_rate"])
    ok("length", n == round(want * fps) and abs(float(i["duration"]) - want) < 1 / fps, f'{i["duration"]} s, {n} frames, wanted {want} s'); ok("plain MP4 for editing", (i["codec_name"], i["pix_fmt"], i.get("color_space")) == ("h264", "yuv420p", "bt709"), i["profile"])

    W, H = min(size, (1920, 1080)); P = W // 4  # compared at the video's own size, 4K at half of it. Enlarging a small video first would add a wobble of its own
    from playwright.sync_api import sync_playwright
    s = serve()
    with sync_playwright() as p: b, pg = open_page(p, s.server_address[1]); moves = pg.evaluate(PTS, [clip["shots"], clip["look"], [[j / fps, (j + 1) / fps] for j in range(n - 1)], W, H]); b.close()
    pipe = subprocess.Popen([ffmpeg(), "-v", "error", "-i", video, "-vf", f"scale={W}:{H}:flags=area,format=gray", "-f", "rawvideo", "-"], stdout=subprocess.PIPE); old = None; left, shift, speed = [], [], []
    win = cv2.createHanningWindow((P, P), cv2.CV_32F); spots = [(x * W // 32, y * H // 27) for y in (1, 14) for x in (1, 12, 23)]
    for j in range(n):
        f = np.frombuffer(pipe.stdout.read(W * H), np.uint8).reshape(H, W)
        if old is not None:
            q = np.array(moves[j - 1], np.float32); warped = cv2.warpPerspective(old, cv2.getPerspectiveTransform(q[:, :2].copy(), q[:, 2:].copy()), (W, H), flags=cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE)
            step = np.hypot(*(q[:, 2:] - q[:, :2]).T).max(); d, m = [], []
            for x, y in spots:
                a, c = warped[y:y + P, x:x + P], f[y:y + P, x:x + P]; d.append(cv2.absdiff(a, c).mean())
                (sx, sy), sure = cv2.phaseCorrelate(a.astype(np.float32), c.astype(np.float32), win); m.append(np.hypot(sx, sy) if sure > .3 and step < 40 else 0)
            left.append(np.mean(d)); shift.append(np.median(m)); speed.append(step)
        old = f
    left, shift = np.array(left), np.array(shift); jump = np.r_[0, 0, left[2:-2] - np.maximum(left[:-4], left[4:]), 0, 0]
    speed = np.array(speed); limit = np.where(speed < 8, .25, .5); over = shift / limit; worst = int(over.argmax())  # in a fast zoom, lines keep their width while the map grows, which reads as a small shift
    ok("no wobble: the map is where the camera says", over.max() < 1, f"worst {shift[worst]:.2f} px of {W} at {worst / fps:.2f} s while moving {speed[worst]:.1f} px a frame, usual {np.median(shift):.3f} px")
    k = np.argsort(-jump)[:4]; ok("no sudden changes", jump.max() < 1.2, "largest: " + ", ".join(f"{jump[q]:.2f} at {(q + 1) / fps:.2f} s" for q in k) + " (levels of 255)")
    return bad


if __name__ == "__main__": sys.exit(main(*sys.argv[1:3]) > 0)
