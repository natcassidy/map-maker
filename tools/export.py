"""Make a video file from a clip (plan task 1.3).

  python3 tools/export.py clips/1-egypt.json                       1080p, 24 frames a second, to out/1-egypt-1080p24.mp4
  python3 tools/export.py clips/1-egypt.json --size 4k --fps 25
  python3 tools/export.py clips/1-egypt.json --clear               everything except the map, see-through, to out/1-egypt-1080p24.mov
  python3 tools/export.py clips/1-egypt.json --stills 0,3.5        just these moments, as PNG pictures
  python3 tools/export.py --serve                                  watch clips live at http://127.0.0.1:8140/engine/?clip=1-egypt

Draws every frame to a PNG, then joins them with ffmpeg. The same clip always gives the same frames.
Needs: pip install playwright && playwright install chromium, and ffmpeg."""
import argparse, functools, http.server, json, multiprocessing, os, re, shutil, subprocess, sys, tempfile, threading, time

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SIZES = {"720p": (1280, 720), "1080p": (1920, 1080), "4k": (3840, 2160)}
SPARE = 2  # seconds added at the end, outside the clip's own length
CHROMES = [None, "/opt/pw-browsers/chromium", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"]


class Handler(http.server.SimpleHTTPRequestHandler):
    frames = None

    def log_message(self, *a): pass

    def do_POST(self):  # the page hands over a finished frame
        m = re.fullmatch(r"/frame/(\d+)", self.path); data = self.rfile.read(int(self.headers["Content-Length"]))
        if not m or not self.frames: self.send_error(404); return
        f = os.path.join(self.frames, f"{int(m[1]):05d}.png"); open(f + ".part", "wb").write(data); os.replace(f + ".part", f)
        self.send_response(204); self.end_headers()


def serve(port=0, frames=None):
    h = type("H", (Handler,), {"frames": frames}); s = http.server.ThreadingHTTPServer(("127.0.0.1", port), functools.partial(h, directory=ROOT))
    threading.Thread(target=s.serve_forever, daemon=True).start(); return s


def open_page(p, port):
    args = ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] if sys.platform.startswith("linux") else []
    for c in CHROMES:
        if c and not os.path.exists(c): continue
        try: b = p.chromium.launch(executable_path=c, args=args); break
        except Exception as e: err = e
    else: raise SystemExit(f"Could not start Chrome. Run: playwright install chromium\n{err}")
    pg = b.new_page(); pg.on("pageerror", lambda e: print("page error:", e, file=sys.stderr))
    pg.goto(f"http://127.0.0.1:{port}/engine/?export"); pg.evaluate("loaded"); pg.evaluate("MapCore.loadStates('data')"); return b, pg


SETUP = """async ([clip, w, h, clear]) => { window.shots = clip.shots; window.look = clip.look; window.borders = clip.borders; window.clear = clear; await MapCore.fonts(clip.shots);
  window.cv = document.createElement('canvas'); cv.width = w; cv.height = h; }"""
DRAW = """async ([i, t]) => { const f = MapCore.frame(shots, t, look, { exact: true, clear, borders });
  await MapCore.ready(cv, f); if (!MapCore.render(cv, f)) throw new Error('nothing drawn');
  const b = await new Promise(r => cv.toBlob(r, 'image/png')); const a = await fetch('/frame/' + i, { method: 'POST', body: b }); if (!a.ok) throw new Error('frame not saved'); }"""


def work(port, clip, size, clear, jobs, n):
    from playwright.sync_api import sync_playwright
    with sync_playwright() as p:
        b, pg = open_page(p, port); pg.evaluate(SETUP, [clip, *size, clear])
        while True:
            with n.get_lock(): j = n.value; n.value += 1
            if j >= len(jobs): break
            pg.evaluate(DRAW, list(jobs[j]))
        b.close()


def draw(clip, size, jobs, folder, clear=False, workers=None, quiet=False):
    """jobs: [(number, seconds)]. Several browsers share the frames; each frame depends only on its own time."""
    srv = serve(0, folder); n = multiprocessing.Value("i", 0); workers = min(len(jobs), workers or max(1, min(4 if size[0] > 2000 else 6, os.cpu_count() or 1)))
    ps = [multiprocessing.Process(target=work, args=(srv.server_address[1], clip, size, clear, jobs, n)) for _ in range(workers)]; t0 = time.time()
    [p.start() for p in ps]
    while any(p.is_alive() for p in ps):
        time.sleep(1)
        if not quiet and sys.stdout.isatty(): print(f"\r{min(n.value, len(jobs))} of {len(jobs)} frames", end="", flush=True)
        if any(p.exitcode for p in ps): [p.terminate() for p in ps]; raise SystemExit("Drawing failed; no video was made.")
    if any(p.exitcode for p in ps): raise SystemExit("Drawing failed; no video was made.")
    srv.shutdown(); return time.time() - t0


def ffmpeg():
    if shutil.which("ffmpeg"): return shutil.which("ffmpeg")
    try: import imageio_ffmpeg; return imageio_ffmpeg.get_ffmpeg_exe()
    except ImportError: raise SystemExit("ffmpeg is missing. On a Mac: brew install ffmpeg, or pip install imageio-ffmpeg")


MP4 = lambda fps: ["-vf", "scale=out_color_matrix=bt709:out_range=tv:flags=accurate_rnd+full_chroma_int,format=yuv420p", "-c:v", "libx264", "-preset", "medium", "-crf", "15", "-profile:v", "high", "-g", str(fps), "-bf", "2", "-movflags", "+faststart"]
MOV = ["-vf", "scale=out_color_matrix=bt709:out_range=tv:flags=accurate_rnd+full_chroma_int,format=yuva444p10le", "-c:v", "prores_ks", "-profile:v", "4444", "-vendor", "apl0", "-alpha_bits", "16"]


def join(folder, fps, out, clear=False):
    """The map: H.264, 8 bit 4:2:0, tagged Rec.709, the plainest kind of MP4, which every editor reads.
    See-through: ProRes 4444, with "straight" alpha: colours are not mixed with black at the edges. Same settings as app/video/draw.js."""
    part = out + (".part.mov" if clear else ".part.mp4")
    subprocess.run([ffmpeg(), "-v", "error", "-y", "-framerate", str(fps), "-i", os.path.join(folder, "%05d.png"), *(MOV if clear else MP4(fps)),
                    "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-color_range", "tv", "-video_track_timescale", str(fps * 1000), part], check=True)
    os.replace(part, out)


def main():
    a = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    a.add_argument("clip", nargs="?"); a.add_argument("--size", choices=SIZES, default="1080p"); a.add_argument("--fps", type=int, choices=[24, 25, 30], default=24)
    a.add_argument("-o", "--out"); a.add_argument("--stills", help="moments in seconds, with commas between"); a.add_argument("--from", dest="start", type=float, default=0); a.add_argument("--to", type=float)
    a.add_argument("--clear", action="store_true", help="everything except the map, on a see-through background"); a.add_argument("--keep-frames", action="store_true"); a.add_argument("--workers", type=int); a.add_argument("--serve", action="store_true")
    o = a.parse_args()
    if o.serve: s = serve(8140); print("Watch a clip: http://127.0.0.1:8140/engine/?clip=1-egypt  (Ctrl+C to stop)"); threading.Event().wait()
    if not o.clip: a.error("which clip?")
    clip = json.load(open(o.clip, encoding="utf-8")); name = os.path.splitext(os.path.basename(o.clip))[0]; size = SIZES[o.size]; outdir = os.path.join(ROOT, "out"); os.makedirs(outdir, exist_ok=True)
    if o.stills:
        ts = [float(t) for t in o.stills.split(",")]
        with tempfile.TemporaryDirectory(dir=outdir) as tmp:
            draw(clip, size, list(enumerate(ts)), tmp, o.clear, o.workers, True)
            for i, t in enumerate(ts): f = os.path.join(outdir, f"{name}-{o.size}-{t:05.2f}s.png"); os.replace(os.path.join(tmp, f"{i:05d}.png"), f); print(f)
        return
    length = sum(s["secs"] for s in clip["shots"]) + SPARE; first, last = round(o.start * o.fps), round((min(o.to, length) if o.to else length) * o.fps)
    out = o.out or os.path.join(outdir, f"{name}-{o.size}{o.fps}.{'mov' if o.clear else 'mp4'}"); frames = out + ".frames"; shutil.rmtree(frames, ignore_errors=True); os.makedirs(frames)
    took = draw(clip, size, [(i - first, i / o.fps) for i in range(first, last)], frames, o.clear, o.workers); join(frames, o.fps, out, o.clear)
    if not o.keep_frames: shutil.rmtree(frames)
    print(f"{out}: {last - first} frames, {(last - first) / o.fps:.2f} seconds, {os.path.getsize(out) / 1e6:.1f} MB, drawn in {took:.0f} s")


if __name__ == "__main__": main()
