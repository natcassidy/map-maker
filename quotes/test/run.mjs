/* `npm run test:quotes` in app/: tries the everyday things and makes two short videos, side by side. About two minutes without a graphics chip. */
import { spawn, spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url)); if (process.platform === 'linux' && !process.env.DISPLAY) process.exit(spawnSync('xvfb-run', ['-a', '-s', '-screen 0 1600x1000x24', process.execPath, ...process.argv.slice(1)], { stdio: 'inherit' }).status ?? 1); /* no screen here: use a pretend one */
const codes = await Promise.all((process.argv.slice(2).length ? process.argv.slice(2) : ['everyday', 'video']).map((n) => new Promise((done) => spawn(process.execPath, [path.join(here, n + '.mjs')], { stdio: 'inherit' }).on('close', done))));
console.log(codes.every((c) => c === 0) ? 'All fine.' : 'SOMETHING FAILED.'); process.exit(codes.every((c) => c === 0) ? 0 : 1);
