/** What must never end up in an archive handed to someone else. */
const FORBIDDEN_SEGMENTS = new Set(['.dev.vars', 'node_modules', 'dist', '.wrangler', '.claude', '.ai', 'release']);
const MIN_SECRET_LENGTH = 8;

export function isForbiddenEntry(name) {
  return name.includes('\\') || name.split('/').some((part) => FORBIDDEN_SEGMENTS.has(part) || part === '..');
}

/** Values of a `.dev.vars` file, so they can be searched for. */
export function secretValues(devVars) {
  return devVars
    .split(/\r?\n/)
    .map((line) => line.slice(line.indexOf('=') + 1).trim().replace(/^["']|["']$/g, ''))
    .filter((value) => value.length >= MIN_SECRET_LENGTH && !value.startsWith('#'));
}

/** Throws when any entry has a forbidden name or contains one of the secret values. */
export function assertSafe(files, secrets) {
  for (const { name, data } of files) {
    if (isForbiddenEntry(name)) {
      throw new Error(`Refusing to package ${name}`);
    }
    if (secrets.some((secret) => data.includes(secret))) {
      throw new Error(`A local password or secret appears inside ${name}`);
    }
  }
}
