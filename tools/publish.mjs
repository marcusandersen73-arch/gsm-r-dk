// Publishes public/ to GitHub Pages (branch gh-pages) and pushes main.
// Everyone who opens the link gets the new version (after ~1 minute, reload the page).
//
//   node tools/publish.mjs
import { execSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const run = (cmd) => execSync(cmd, { cwd: ROOT, stdio: 'inherit' });

if (execSync('git status --porcelain', { cwd: ROOT }).toString().trim()) {
  console.error('Der er ændringer der ikke er committet – commit først.');
  process.exit(1);
}
run('git push origin main');
run('git subtree split --prefix public -b gh-pages-new');
run('git push -f origin gh-pages-new:gh-pages');
run('git branch -D gh-pages-new');
console.log('Udgivet: https://marcusandersen73-arch.github.io/gsm-r/ (klar om ca. 1 minut)');
