import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');

test('README rule-index markers are present', () => {
  const readme = readFileSync(join(root, 'README.md'), 'utf8');
  assert.ok(readme.includes('<!-- RULES:START -->'));
  assert.ok(readme.includes('<!-- RULES:END -->'));
});

test('README rule index is current (gen-readme-index --check passes)', () => {
  // Throws (non-zero exit) if the committed README is stale.
  assert.doesNotThrow(() => {
    execFileSync(process.execPath, [join(root, 'scripts', 'gen-readme-index.mjs'), '--check'], {
      cwd: root,
      stdio: 'pipe',
    });
  });
});
