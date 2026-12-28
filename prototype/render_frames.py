"""Render a sample clip to numbered PNG frames, one frame at a time.
This is the starting point for the stage 1 exporter.

  pip install playwright && playwright install chromium
  python3 render_frames.py suez out --fps 24 --width 1920 --seconds 2 --start 6

Clips: suez, train, line1494, nile (defined at the end of engine.js)."""
import argparse, base64, os, threading
from playwright.sync_api import sync_playwright
from run import serve

a = argparse.ArgumentParser()
a.add_argument("clip"); a.add_argument("out")
a.add_argument("--fps", type=int, default=24); a.add_argument("--width", type=int, default=1920)
a.add_argument("--start", type=float, default=0); a.add_argument("--seconds", type=float, default=None)
a.add_argument("--chrome", default=None, help="path to an installed Chrome, if not using Playwright's")
o = a.parse_args()
os.makedirs(o.out, exist_ok=True)
srv = serve(8131); threading.Thread(target=srv.serve_forever, daemon=True).start()

with sync_playwright() as p:
    b = p.chromium.launch(executable_path=o.chrome) if o.chrome else p.chromium.launch()
    pg = b.new_page(); pg.goto("http://127.0.0.1:8131/"); pg.wait_for_function("window.MapCore && window.MAPS")
    total = pg.evaluate("""async ([clip, w]) => {
      await new Promise(done => { let n = 0; MapCore.whenReady(() => { if (++n === 3) done(); });
        for (const k of ['world', 'near', 'euro']) { const i = new Image(); i.onload = () => { if (++n === 3) done(); }; i.src = '/assets/relief-' + k + '.webp'; } });
      await MapCore.fonts(); await new Promise(r => setTimeout(r, 500));
      const c = document.createElement('canvas'); c.width = w; c.height = Math.round(w * 9 / 16); window.cv = c;
      return MapCore.total(MAPS[clip].shots) + 2; }""", [o.clip, o.width])
    n = round((o.seconds if o.seconds else total - o.start) * o.fps)
    for i in range(n):
        t = o.start + i / o.fps
        # cv.__b is the base-map cache used for live preview. Clear it so every exported frame is drawn fresh.
        url = pg.evaluate("""([clip, t]) => { cv.__b = null; const m = MAPS[clip];
          MapCore.render(cv, MapCore.frame(m.shots, t, m.look)); return cv.toDataURL('image/png'); }""", [o.clip, t])
        open(os.path.join(o.out, f"{i:05d}.png"), "wb").write(base64.b64decode(url.split(",")[1]))
    b.close()
print(f"{n} frames in {o.out}. To make a video:")
print(f"  ffmpeg -framerate {o.fps} -i {o.out}/%05d.png -c:v libx264 -crf 14 -pix_fmt yuv420p {o.clip}.mp4")
