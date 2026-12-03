// Bygger den færdige hjemmeside i dist/site (bruges af GitHub Actions).
// Samme princip som publish.mjs: scripts og stil lægges i v/<version>/, og version.json
// fortæller åbne sider at der er en ny version.
//
//   node tools/build-site.mjs
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PUB = path.join(ROOT, 'public');
const OUT = path.join(ROOT, 'dist', 'site');
const v = (process.env.GITHUB_SHA || execSync('git rev-parse HEAD', { cwd: ROOT }).toString().trim()).slice(0, 7);

fs.rmSync(OUT, { recursive: true, force: true });
const vdir = path.join(OUT, 'v', v);
fs.mkdirSync(vdir, { recursive: true });
fs.cpSync(path.join(PUB, 'js'), path.join(vdir, 'js'), { recursive: true });
fs.copyFileSync(path.join(PUB, 'style.css'), path.join(vdir, 'style.css'));
for (const f of fs.readdirSync(PUB)) {
  if (f !== 'index.html') fs.cpSync(path.join(PUB, f), path.join(OUT, f), { recursive: true });
}
const html = fs.readFileSync(path.join(PUB, 'index.html'), 'utf8')
  .replace('href="style.css"', `href="v/${v}/style.css"`)
  .replace('src="js/app.js"', `src="v/${v}/js/app.js"`);
if (!html.includes(`v/${v}/js/app.js`)) throw new Error('index.html: fandt ikke js/app.js');
fs.writeFileSync(path.join(OUT, 'index.html'), html);
fs.writeFileSync(path.join(OUT, 'version.json'), JSON.stringify({ v }));
fs.writeFileSync(path.join(OUT, '.nojekyll'), '');
console.log(`Bygget version ${v} i ${OUT}`);
