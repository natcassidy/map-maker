/* Builds the screens from ui/ into dist/. */
import { build } from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const app = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), out = path.join(app, 'dist');
fs.rmSync(out, { recursive: true, force: true });
await build({ entryPoints: [path.join(app, 'ui/main.jsx')], outdir: out, bundle: true, minify: true, jsx: 'automatic', target: 'chrome140', define: { 'process.env.NODE_ENV': '"production"' }, legalComments: 'linked', logLevel: 'warning' });
fs.copyFileSync(path.join(app, 'ui/index.html'), path.join(out, 'index.html'));
