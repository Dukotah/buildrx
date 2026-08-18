/** Shared test helpers. Not a test file — the runner ignores non-*.test.mjs. */

import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');

export const RULES_PATH = join(root, 'data', 'rules.json');

/** Parse and return the raw rules dataset. */
export function loadDataset() {
  return JSON.parse(readFileSync(RULES_PATH, 'utf8'));
}

/** Read a fixture log by filename. */
export function loadFixture(name) {
  return readFileSync(join(here, 'fixtures', name), 'utf8');
}

/** List every fixture filename. */
export function fixtureNames() {
  return readdirSync(join(here, 'fixtures')).filter((f) => f.endsWith('.txt'));
}
