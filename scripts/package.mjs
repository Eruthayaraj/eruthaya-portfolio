/** Builds release/eruthayaraj-portfolio.zip: the guide and the code to put on GitHub. */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { assertSafe, secretValues } from './rules.mjs';
import { createZip } from './zip.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const release = join(root, 'release');

// An allow-list: anything new in the project stays out until it is added here.
const SOURCE_FOLDERS = ['admin', 'functions', 'handover', 'public', 'scripts', 'server', 'shared', 'src', 'tests'];
const SOURCE_FILES = [
  '.dev.vars.example',
  '.gitignore',
  '.node-version',
  'README.md',
  'index.html',
  'package-lock.json',
  'package.json',
  'tsconfig.json',
  'tsconfig.server.json',
  'vite.config.ts',
  'wrangler.jsonc',
];

// GitHub accepts at most 100 files in one browser upload.
const MAX_FILES = 99;

const read = (path, name) => ({ name, data: readFileSync(path) });

function walk(folder, prefix) {
  return readdirSync(folder, { withFileTypes: true })
    .sort((a, b) => a.name.localeCompare(b.name))
    .flatMap((item) => {
      const path = join(folder, item.name);
      const name = `${prefix}${item.name}`;
      return item.isDirectory() ? walk(path, `${name}/`) : [read(path, name)];
    });
}

const build = spawnSync('npm run build', { cwd: root, stdio: 'inherit', shell: true });
if (build.status !== 0) {
  throw new Error('The build failed, so nothing was packaged.');
}

const devVars = join(root, '.dev.vars');
const secrets = existsSync(devVars) ? secretValues(readFileSync(devVars, 'utf8')) : [];

const source = [
  ...SOURCE_FILES.map((file) => read(join(root, file), `website-code/${file}`)),
  ...SOURCE_FOLDERS.flatMap((folder) => walk(join(root, folder), `website-code/${folder}/`)),
];
const handover = [read(join(root, 'handover', 'start-here.html'), 'START-HERE.html'), ...source];
assertSafe(handover, secrets);
if (handover.length > MAX_FILES) {
  throw new Error(`${handover.length} files is too many to upload to GitHub in a browser.`);
}

mkdirSync(release, { recursive: true });
writeFileSync(join(release, 'eruthayaraj-portfolio.zip'), createZip(handover));
console.log(`release/eruthayaraj-portfolio.zip: ${handover.length} files`);
