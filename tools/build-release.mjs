// Builds a shareable Windows package: dist/GSM-R/ + dist/GSM-R-<version>.zip
// with a bundled node.exe (friends need nothing installed), a start file and a Danish guide.
//
//   node tools/build-release.mjs
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
const DIST = path.join(ROOT, 'dist');
const OUT = path.join(DIST, 'GSM-R');
const ZIP = path.join(DIST, `GSM-R-${pkg.version}.zip`);

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });
for (const rel of ['src', 'public', 'package.json']) fs.cpSync(path.join(ROOT, rel), path.join(OUT, rel), { recursive: true });

// Bundled Node.js runtime (MIT licence).
fs.mkdirSync(path.join(OUT, 'node'));
fs.copyFileSync(process.execPath, path.join(OUT, 'node', 'node.exe'));
fs.writeFileSync(path.join(OUT, 'node', 'LICENSE.txt'),
  `Node.js ${process.version} – https://nodejs.org/ – MIT licence, full text incl. third-party parts: https://github.com/nodejs/node/blob/main/LICENSE\r\n`);

fs.writeFileSync(path.join(OUT, 'Start GSM-R.bat'), [
  '@echo off',
  'rem Starter GSM-R og åbner det i browseren.',
  'chcp 65001 >nul',
  'cd /d "%~dp0"',
  'title GSM-R',
  '"%~dp0node\\node.exe" src\\server.js',
  'pause',
].join('\r\n') + '\r\n');

fs.writeFileSync(path.join(OUT, 'LÆS MIG.txt'), [
  'GSM-R – opkald mellem lokomotivfører (LKF) og DFL over internettet',
  '',
  '1. Pak hele mappen ud (ikke kun åbne zip-filen).',
  '2. Dobbeltklik "Start GSM-R.bat". Browseren åbner http://localhost:8090/',
  '3. Skriv den gruppekode I har aftalt og dit navn, og vælg LKF eller DFL (DFL vælger også zone).',
  '4. Tryk Start og tillad mikrofonen.',
  '',
  'LKF: Vælg zone under Menu (softkey 0) > 1 Zone. ]2[-knappen ringer til DFL i samme zone.',
  '     Tilmeld toget under TD (softkey 9):',
  '     1 = tognummer, E, 5 = Tilmeld. Ved opkald: 6 = svar, 9 = afvis, 0 = læg på.',
  'DFL: tryk "Ring" ud for et tog, eller tast 2 + tognummer + 01 (fx 20037301).',
  '',
  'Lukker du det sorte vindue, stopper programmet.',
  'Mere i README.md.',
  '',
].join('\r\n'));
fs.copyFileSync(path.join(ROOT, 'README.md'), path.join(OUT, 'README.md'));

fs.rmSync(ZIP, { force: true });
execFileSync('powershell.exe', ['-NoProfile', '-Command', `Compress-Archive -Path '${OUT}' -DestinationPath '${ZIP}' -CompressionLevel Optimal`], { stdio: 'inherit' });
console.log(`Færdig: ${ZIP} (${(fs.statSync(ZIP).size / 1e6).toFixed(1)} MB)`);
