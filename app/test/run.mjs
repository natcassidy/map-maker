/* Runs the test suites side by side. `npm test`, or `npm test -- saving video` for some of them. `npm test -- big` makes a whole 4K video: several minutes without a graphics chip. */
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url)), all = fs.readdirSync(here).filter((f) => f.endsWith('.mjs') && !['open.mjs', 'run.mjs', 'big.mjs'].includes(f)).map((f) => f.slice(0, -4)), want = process.argv.slice(2).length ? process.argv.slice(2) : all;
if (process.platform === 'linux' && !process.env.DISPLAY) process.exit(spawnSync('xvfb-run', ['-a', '-s', '-screen 0 1600x1000x24', process.execPath, ...process.argv.slice(1)], { stdio: 'inherit' }).status ?? 1); /* no screen here: use a pretend one */
const t0 = Date.now(), order = ['video', 'trouble', 'replace', 'interface', 'tools', 'times', 'borders', 'camera', 'change', 'saving', 'places'], line = want.slice().sort((a, b) => order.indexOf(a) - order.indexOf(b)), codes = [], hands = Math.max(2, os.cpus().length - 1); /* the longest first, and never more at once than the computer can take */
const one = (n) => new Promise((done) => {
  let out = ''; const p = spawn(process.execPath, [path.join(here, n + '.mjs')], { stdio: ['ignore', 'pipe', 'pipe'] }), late = setTimeout(() => { out += 'FAIL ' + n + ': took too long\n'; p.kill('SIGKILL'); }, (n === 'big' ? 24 : 12) * 60000);
  p.stdout.on('data', (b) => process.stdout.write(b)); p.stderr.on('data', (b) => { out += b; }); p.on('close', (c) => { clearTimeout(late); process.stdout.write(out + (c ? 'FAIL ' : 'ok ') + `${n} (${Math.round((Date.now() - t0) / 1000)} s)\n`); codes.push(c); done(); });
});
await Promise.all(Array.from({ length: hands }, async () => { while (line.length) await one(line.shift()); }));
console.log(codes.every((c) => c === 0) ? 'All suites passed.' : 'SOMETHING FAILED.'); process.exit(codes.every((c) => c === 0) ? 0 : 1);
