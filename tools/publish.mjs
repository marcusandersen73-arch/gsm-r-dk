// Publishes public/ to GitHub Pages (branch gh-pages) and pushes main.
//
// Browsers and GitHub's CDN cache files for ~10 minutes. To make sure everyone gets the new
// version, the scripts and stylesheet are put in a folder named after the commit
// (v/<commit>/...), and version.json tells open pages that a new version exists –
// they then reload themselves (see js/update.js).
//
//   node tools/publish.mjs
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const git = (cmd, cwd = ROOT) => execSync(`git ${cmd}`, { cwd, stdio: ['ignore', 'pipe', 'inherit'] }).toString().trim();

if (git('status --porcelain')) {
  console.error('Der er ændringer der ikke er committet – commit først.');
  process.exit(1);
}
const v = git('rev-parse --short HEAD');
const remote = git('remote get-url origin');

const out = fs.mkdtempSync(path.join(os.tmpdir(), 'gsmr-pages-'));
const vdir = path.join(out, 'v', v);
fs.mkdirSync(vdir, { recursive: true });
fs.cpSync(path.join(ROOT, 'public', 'js'), path.join(vdir, 'js'), { recursive: true });
fs.copyFileSync(path.join(ROOT, 'public', 'style.css'), path.join(vdir, 'style.css'));
// Everything also at the old place (js/, style.css): browsers may still have an old cached
// index.html that loads js/app.js – it must keep working and then switch to the new version.
for (const f of fs.readdirSync(path.join(ROOT, 'public'))) {
  if (f === 'index.html') continue;
  fs.cpSync(path.join(ROOT, 'public', f), path.join(out, f), { recursive: true });
}
const html = fs.readFileSync(path.join(ROOT, 'public', 'index.html'), 'utf8')
  .replace('href="style.css"', `href="v/${v}/style.css"`)
  .replace('src="js/app.js"', `src="v/${v}/js/app.js"`);
if (!html.includes(`v/${v}/js/app.js`)) throw new Error('index.html: fandt ikke js/app.js');
fs.writeFileSync(path.join(out, 'index.html'), html);
fs.writeFileSync(path.join(out, 'version.json'), JSON.stringify({ v }));
fs.writeFileSync(path.join(out, '.nojekyll'), '');

execSync('git push origin main', { cwd: ROOT, stdio: 'inherit' });
git('init -q -b gh-pages', out);
git('add -A', out);
execSync(`git -c user.name=publish -c user.email=publish@localhost commit -q -m "Udgivelse ${v}"`, { cwd: out });
execSync(`git push -f "${remote}" gh-pages`, { cwd: out, stdio: 'inherit' });
fs.rmSync(out, { recursive: true, force: true });
console.log(`Udgivet version ${v}: https://marcusandersen73-arch.github.io/gsm-r/ (klar om ca. 1 minut; åbne sider opdaterer sig selv)`);
