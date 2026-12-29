/** Compiles functions/ into dist/_worker.js, the form a dashboard drag-and-drop upload understands. */
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const dist = join(root, 'dist');
const COMPATIBILITY_DATE = '2026-12-01';
const ROUTES = { version: 1, include: ['/', '/api/*'], exclude: [] };

const work = mkdtempSync(join(tmpdir(), 'portfolio-worker-'));
try {
  const result = spawnSync(
    process.execPath,
    [
      join(root, 'node_modules', 'wrangler', 'bin', 'wrangler.js'),
      'pages',
      'functions',
      'build',
      'functions',
      '--outdir',
      work,
      '--minify',
      '--compatibility-date',
      COMPATIBILITY_DATE,
    ],
    { cwd: root, stdio: 'inherit' },
  );
  if (result.status !== 0) {
    throw new Error('Compiling the functions failed.');
  }
  const built = readdirSync(work).filter((name) => !name.endsWith('.map') && name !== 'README.md');
  if (built.length !== 1 || !built[0].endsWith('.js')) {
    throw new Error(`Expected one worker file, got: ${built.join(', ')}`);
  }
  copyFileSync(join(work, built[0]), join(dist, '_worker.js'));
  writeFileSync(join(dist, '_routes.json'), `${JSON.stringify(ROUTES)}\n`);
} finally {
  rmSync(work, { recursive: true, force: true });
}
