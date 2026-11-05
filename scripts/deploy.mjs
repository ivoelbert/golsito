// npm run deploy — builds the game and force-pushes dist/ to the gh-pages branch, which GitHub Pages serves at
// https://ivoelbert.github.io/golsito/ (the source repo stays private). dist/ keeps its own little git repo between
// deploys (Vite leaves dist/.git alone when it empties the folder); gh-pages always holds a single commit.
import { execSync } from 'node:child_process';
import { writeFileSync, existsSync } from 'node:fs';

const sh = (cmd, cwd = '.') => execSync(cmd, { cwd, stdio: 'inherit' });
const out = (cmd) => execSync(cmd, { encoding: 'utf8' }).trim();
const remote = out('git remote get-url origin'), rev = out('git rev-parse --short HEAD');

sh('npx vite build');
writeFileSync('dist/.nojekyll', ''); // serve files as-is
if (!existsSync('dist/.git')) sh('git init -q', 'dist');
sh('git checkout -q --orphan next && git add -A', 'dist'); // a fresh single-commit branch every time
sh(`git -c user.name="$(git -C .. config user.name)" -c user.email="$(git -C .. config user.email)" commit -q -m "Deploy ${rev}"`, 'dist');
sh('git branch -q -M next gh-pages', 'dist');
sh(`git push -q -f ${remote} gh-pages`, 'dist');
console.log(`\nDeployed ${rev} → https://ivoelbert.github.io/golsito/ (Pages takes a minute to update)`);
