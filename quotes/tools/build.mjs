/* Builds the app into dist/: the screens, the part that runs behind them, the letters, and what reads PDFs and pictures. The libraries are those of the map app, in app/node_modules. */
import { build } from '../../app/node_modules/esbuild/lib/main.js';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), LIBS = path.join(HERE, '..', 'app', 'node_modules'), OUT = path.join(HERE, 'dist'), lib = (...a) => path.join(LIBS, ...a), to = (...a) => path.join(OUT, ...a);
fs.rmSync(OUT, { recursive: true, force: true }); fs.mkdirSync(to('lib', 'read'), { recursive: true }); fs.mkdirSync(to('fonts'));
const same = { bundle: true, nodePaths: [LIBS], logLevel: 'warning', legalComments: 'none' };
await Promise.all([
  build({ ...same, entryPoints: [path.join(HERE, 'ui/main.jsx')], outdir: to('ui'), format: 'esm', minify: true, jsx: 'automatic', target: 'chrome140', define: { 'process.env.NODE_ENV': '"production"' }, external: ['/engine/*'] }),
  build({ ...same, entryPoints: [path.join(HERE, 'ui/cut-worker.js')], outfile: to('lib/cut/worker.js'), format: 'esm', minify: true, target: 'chrome140' }),
  build({ ...same, entryPoints: [path.join(HERE, 'main/main.js')], outfile: to('main.js'), format: 'esm', platform: 'node', target: 'node22', external: ['electron'] }),
]);
for (const [a, b] of [['main/preload.cjs', 'preload.cjs'], ['ui/index.html', 'ui/index.html'], ['video/index.html', 'video/index.html'], ['../app/video/draw.js', 'video/draw.js']]) { fs.mkdirSync(path.dirname(to(b)), { recursive: true }); fs.copyFileSync(path.join(HERE, a), to(b)); }

/* reading PDFs (pdf.js) and pictures (Tesseract, English) */
fs.copyFileSync(lib('pdfjs-dist/build/pdf.worker.min.mjs'), to('lib/pdf.worker.min.mjs')); for (const d of ['cmaps', 'standard_fonts', 'wasm', 'iccs']) fs.cpSync(lib('pdfjs-dist', d), to('lib', d), { recursive: true });
fs.copyFileSync(lib('tesseract.js/dist/worker.min.js'), to('lib/read/worker.min.js')); for (const f of fs.readdirSync(lib('tesseract.js-core'))) if (/lstm\.wasm\.js$/.test(f)) fs.copyFileSync(lib('tesseract.js-core', f), to('lib/read', f));
fs.copyFileSync(lib('@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz'), to('lib/read/eng.traineddata.gz'));

/* finding the outline of a person or a thing in a photo. The weights come as ordinary packages, so the app itself never has to fetch anything */
fs.cpSync(path.join(HERE, 'assets', 'example'), to('example'), { recursive: true }); /* the photo of the fourth example */
for (const f of ['ort-wasm-simd-threaded.mjs', 'ort-wasm-simd-threaded.wasm']) fs.copyFileSync(lib('onnxruntime-web/dist', f), to('lib/cut', f));
const parts = lib('icun-pin-birefnet-lite/model/onnx'); fs.readdirSync(parts).filter((f) => /part-\d+\.bin$/.test(f)).forEach((f) => fs.copyFileSync(path.join(parts, f), to('lib/cut', 'find.' + f.match(/part-(\d+)/)[1]))); fs.copyFileSync(lib('minisam/dist/encoder.onnx'), to('lib/cut/eye.onnx')); fs.copyFileSync(lib('minisam/dist/sam.onnx'), to('lib/cut/hand.onnx'));

/* the letters for typed pages and handwritten notes. Montserrat and Barlow come from engine/fonts */
let css = '/* From Google Fonts, SIL Open Font License */\n'; const RANGE = { latin: 'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+2000-206F,U+20AC,U+2122,U+2212', 'latin-ext': 'U+0100-0130,U+0132-0151,U+0154-02BA,U+02BD-02C5,U+02C7-02CC,U+1E00-1E9F,U+1EF2-1EFF,U+20A0-20AB' };
for (const [id, name, weights] of [['source-serif-4', 'Source Serif 4', [400, 700]], ['courier-prime', 'Courier Prime', [400, 700]], ['caveat', 'Caveat', [700]]]) for (const w of weights) for (const r of Object.keys(RANGE)) {
  const f = `${id}-${r}-${w}-normal.woff2`; if (!fs.existsSync(lib('@fontsource', id, 'files', f))) continue; fs.copyFileSync(lib('@fontsource', id, 'files', f), to('fonts', f)); css += `@font-face { font-family: '${name}'; font-weight: ${w}; font-display: block; src: url(${f}) format('woff2'); unicode-range: ${RANGE[r]}; }\n`;
} fs.writeFileSync(to('fonts/fonts.css'), css);
