/* Makes the finished app in release/. `npm run package` makes the Mac one; `npm run package -- linux` one for testing here.
   On a Mac it is also signed for this computer only (no Apple account needed) and put in a disk image. */
import { packager } from '@electron/packager';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const APP = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), OUT = path.join(APP, 'release'), platform = process.argv[2] || 'darwin', arch = platform === 'darwin' ? 'arm64' : process.arch, mac = platform === 'darwin';
const run = (cmd, ...args) => execFileSync(cmd, args, { stdio: 'inherit' }), pkg = JSON.parse(fs.readFileSync(path.join(APP, 'package.json'), 'utf8'));

/* things that sit beside the app's own files: the map engine, ffmpeg for the right kind of computer, and the licences */
const extra = path.join(OUT, 'extra-' + platform); fs.rmSync(extra, { recursive: true, force: true }); fs.mkdirSync(extra, { recursive: true });
const ffmpeg = path.join(extra, 'ffmpeg'), own = path.join(APP, 'node_modules', 'ffmpeg-static');
if (platform === process.platform && arch === process.arch) fs.copyFileSync(path.join(own, 'ffmpeg'), ffmpeg);
else execFileSync(process.execPath, [path.join(own, 'install.js')], { stdio: 'inherit', env: { ...process.env, FFMPEG_BIN: ffmpeg, npm_config_platform: platform, npm_config_arch: arch } });
fs.chmodSync(ffmpeg, 0o755); fs.cpSync(path.join(APP, '..', 'engine'), path.join(extra, 'engine'), { recursive: true });
fs.cpSync(path.join(APP, 'licences'), path.join(extra, 'licences'), { recursive: true }); fs.copyFileSync(path.join(own, 'LICENSE'), path.join(extra, 'licences', 'ffmpeg-licence.txt'));
const electron = path.join(APP, 'node_modules', 'electron', 'dist'); for (const [a, b] of [['LICENSE', 'electron-licence.txt'], ['LICENSES.chromium.html', 'chromium-licences.html']]) fs.copyFileSync(path.join(electron, a), path.join(extra, 'licences', b));

const keep = /^\/(package\.json|main|dist|assets|video)(\/|$)/; /* everything the app needs is in these: the libraries are already inside dist */
const [dir] = await packager({
  dir: APP, out: OUT, platform, arch, overwrite: true, quiet: true, asar: true, prune: false, ignore: (f) => f !== '' && !keep.test(f), name: 'Meridian', executableName: 'Meridian', appVersion: pkg.version, icon: path.join(APP, 'assets', 'icon.icns'),
  extraResource: ['engine', 'ffmpeg', 'licences'].map((f) => path.join(extra, f)), appBundleId: 'app.meridian.maps', appCategoryType: 'public.app-category.video', darwinDarkModeSupport: false,
});
fs.rmSync(extra, { recursive: true, force: true });

if (mac && process.platform === 'darwin') {
  const it = path.join(dir, 'Meridian.app'), image = path.join(OUT, 'Meridian.dmg');
  run('codesign', '--force', '--sign', '-', path.join(it, 'Contents', 'Resources', 'ffmpeg')); run('codesign', '--force', '--deep', '--sign', '-', it); run('codesign', '--verify', '--deep', '--strict', it);
  const stage = fs.mkdtempSync(path.join(OUT, 'image-')); run('ditto', it, path.join(stage, 'Meridian.app')); fs.symlinkSync('/Applications', path.join(stage, 'Applications')); fs.copyFileSync(path.join(APP, 'tools', 'How to open Meridian.txt'), path.join(stage, 'How to open Meridian.txt'));
  run('hdiutil', 'create', '-volname', 'Meridian', '-srcfolder', stage, '-ov', '-format', 'ULFO', image); fs.rmSync(stage, { recursive: true, force: true }); console.log('Disk image: ' + image);
}
console.log('App: ' + dir);
