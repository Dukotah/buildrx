import { test } from 'node:test';
import assert from 'node:assert/strict';

import { compileRules } from '../src/rules.js';
import { analyze } from '../src/analyze.js';
import { loadDataset, loadFixture, fixtureNames } from './helpers.mjs';

const RULES = compileRules(loadDataset());

/** fixture filename -> expected PRIMARY rule id. */
const EXPECTED = {
  'npm-missing-lockfile.txt': 'npm-missing-lockfile',
  'oom-heap.txt': 'js-heap-oom',
  'oom-137.txt': 'oom-exit-137',
  'docker-copy-missing.txt': 'docker-copy-missing',
  'docker-rate-limit.txt': 'docker-rate-limit',
  'jest-fail.txt': 'jest-test-failed',
  'pytest-fail.txt': 'pytest-test-failed',
  'go-test-fail.txt': 'go-test-failed',
  'tsc-error.txt': 'tsc-type-error',
  'eslint-error.txt': 'eslint-error-wall',
  'eresolve.txt': 'npm-eresolve',
  'pip-no-dist.txt': 'pip-no-matching-distribution',
  'timeout-job.txt': 'job-timeout',
  'missing-secret.txt': 'missing-env-secret',
  'permission-denied.txt': 'permission-denied',
  'git-submodule.txt': 'git-submodule-fail',
  'setup-node-version.txt': 'setup-node-version',
  'cargo-error.txt': 'cargo-build-fail',
  'module-not-found.txt': 'module-not-found-node',
  'merge-conflict.txt': 'merge-conflict-markers',
  'disk-space.txt': 'disk-no-space',
  'network-reset.txt': 'network-connection-reset',
  'exit-1-generic.txt': 'exit-code-1-generic',
  'playwright-missing.txt': 'playwright-browser-missing',
};

for (const [file, expectedId] of Object.entries(EXPECTED)) {
  test(`fixture ${file} -> primary ${expectedId}`, () => {
    const log = loadFixture(file);
    const r = analyze(log, RULES);
    assert.equal(r.ok, true, `${file} should produce a diagnosis`);
    assert.equal(r.primary.id, expectedId, `${file} primary was ${r.primary.id}`);
  });
}

test('clean-log.txt produces NO diagnosis (no false positive on a green build)', () => {
  const r = analyze(loadFixture('clean-log.txt'), RULES);
  assert.equal(r.ok, false, `clean log should not diagnose a failure, got ${r.primary && r.primary.id}`);
});

test('every fixture file is covered by the expectation map or is clean-log', () => {
  const covered = new Set([...Object.keys(EXPECTED), 'clean-log.txt']);
  for (const name of fixtureNames()) {
    assert.ok(covered.has(name), `fixture ${name} has no expectation`);
  }
});

test('every diagnosed fixture excerpt actually contains the matched line', () => {
  for (const file of Object.keys(EXPECTED)) {
    const r = analyze(loadFixture(file), RULES);
    const hit = r.primary.excerpt.lines.find((l) => l.hit);
    assert.ok(hit, `${file} has no hit line`);
  }
});
