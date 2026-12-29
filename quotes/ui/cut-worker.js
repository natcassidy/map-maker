/* Looks at photos, away from the screen so that nothing stutters. Two models, both on this computer: BiRefNet finds the main thing in a photo by itself, and a small Segment Anything finds the thing under a click. */
import * as ort from 'onnxruntime-web/wasm';

ort.env.wasm.wasmPaths = new URL('./', self.location.href).href; ort.env.wasm.numThreads = typeof SharedArrayBuffer === 'undefined' ? 1 : Math.max(1, Math.min(8, (navigator.hardwareConcurrency || 2) - 1)); ort.env.logLevel = 'error';
const models = {}, open = (name, parts) => models[name] || (models[name] = (async () => { const all = await Promise.all(parts.map(async (p) => { const r = await fetch(new URL(p, self.location.href)); if (!r.ok) throw new Error('missing ' + p); return new Uint8Array(await r.arrayBuffer()); })), data = new Uint8Array(all.reduce((a, b) => a + b.length, 0)); let at = 0; all.forEach((b) => { data.set(b, at); at += b.length; }); return ort.InferenceSession.create(data, { executionProviders: ['wasm'], graphOptimizationLevel: 'all', logSeverityLevel: 3 }); })().catch((e) => { delete models[name]; throw e; }));
const finder = () => open('find', Array.from({ length: 12 }, (_, i) => `find.${String(i).padStart(3, '0')}`)), eye = () => open('eye', ['eye.onnx']), hand = () => open('hand', ['hand.onnx']);
const tensor = (d, dims) => new ort.Tensor('float32', d, dims);
function planes(px, w, h, size, mean, dev) { /* from red, green, blue side by side to three pictures of their own. What is missing on the right and below stays empty */
  const o = new Float32Array(3 * size * size); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * 4, j = y * size + x; for (let c = 0; c < 3; c++) o[c * size * size + j] = (px[i + c] - mean[c]) / dev[c]; } return tensor(o, [1, 3, size, size]);
}
let seen = null;
const DO = {
  async warm() { await finder(); return null; },
  async find({ px }) { const s = await finder(), o = (await s.run({ input_image: planes(px, 512, 512, 512, [123.675, 116.28, 103.53], [58.395, 57.12, 57.375]) })).output_image.data, out = new Float32Array(o.length); let odd = false; for (const v of o) if (v < -.01 || v > 1.01) { odd = true; break; } for (let i = 0; i < o.length; i++) out[i] = odd ? 1 / (1 + Math.exp(-o[i])) : o[i]; return out; }, /* how sure it is that each dot belongs to the thing, 0 to 1 */
  async look({ px, w, h }) { seen = null; const s = await eye(), r = await s.run({ input: planes(px, w, h, 1024, [123.675, 116.28, 103.53], [58.395, 57.12, 57.375]) }); await hand(); seen = { e: r.output, z: Math.max(w, h) }; return null; },
  async point({ points, w, h }) { /* points: [[x, y, 1 or 0]] in dots of a picture of w x h */
    if (!seen) throw new Error('not looked at yet'); const s = await hand(), k = 1024 / Math.max(w, h), n = points.length + 1, at = new Float32Array(n * 2), as = new Float32Array(n).fill(-1); points.forEach((p, i) => { at[i * 2] = p[0] * k; at[i * 2 + 1] = p[1] * k; as[i] = p[2]; });
    const r = await s.run({ image_embeddings: seen.e, point_coords: tensor(at, [1, n, 2]), point_labels: tensor(as, [1, n]), mask_input: tensor(new Float32Array(65536), [1, 1, 256, 256]), has_mask_input: tensor(new Float32Array(1), [1]), orig_im_size: tensor(new Float32Array([h, w]), [2]) }), m = r.masks.data, out = new Float32Array(w * h); for (let i = 0; i < out.length; i++) out[i] = 1 / (1 + Math.exp(-m[i])); return out;
  },
};
let line = Promise.resolve();
self.onmessage = ({ data: { id, what, ...o } }) => { line = line.then(async () => { const t = performance.now(); try { const r = await DO[what](o); self.postMessage({ id, r, ms: performance.now() - t }, r ? [r.buffer] : []); } catch (e) { self.postMessage({ id, wrong: String((e && e.message) || e) }); } }); };
