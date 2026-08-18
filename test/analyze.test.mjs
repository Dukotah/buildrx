import { test } from 'node:test';
import assert from 'node:assert/strict';

import { compileRules } from '../src/rules.js';
import { analyze, extractExcerpt, NO_MATCH_TIPS } from '../src/analyze.js';
import { loadDataset } from './helpers.mjs';

const RULES = compileRules(loadDataset());

test('empty log yields no diagnosis', () => {
  const r = analyze('', RULES);
  assert.equal(r.ok, false);
  assert.equal(r.primary, null);
  assert.deepEqual(r.secondaries, []);
});

test('plain non-matching text yields no diagnosis with tips available', () => {
  const r = analyze('the quick brown fox jumped over the lazy dog\n'.repeat(50), RULES);
  assert.equal(r.ok, false);
  assert.ok(NO_MATCH_TIPS.length >= 3);
});

test('a clear ERESOLVE log diagnoses the peer-dep rule', () => {
  const log = [
    'Run npm ci',
    'npm error code ERESOLVE',
    'npm error ERESOLVE unable to resolve dependency tree',
    'npm error Could not resolve dependency:',
    'Error: Process completed with exit code 1.',
  ].join('\n');
  const r = analyze(log, RULES);
  assert.equal(r.ok, true);
  assert.equal(r.primary.id, 'npm-eresolve');
  assert.equal(r.primary.category, 'dependencies');
});

test('primary carries a line number and an excerpt', () => {
  const log = 'line one\nline two\nFATAL ERROR: Reached heap limit Allocation failed - JavaScript heap out of memory\nline four';
  const r = analyze(log, RULES);
  assert.equal(r.primary.id, 'js-heap-oom');
  assert.equal(r.primary.line, 3);
  assert.ok(r.primary.excerpt);
  assert.ok(r.primary.excerpt.lines.some((l) => l.hit));
});

test('position weighting: a real error late beats a noise warning early', () => {
  // npm WARN (noise) appears first; a real ERESOLVE appears much later.
  const log = [
    'npm warn deprecated foo@1.0.0: old',
    ...Array(200).fill('installing packages...'),
    'npm error code ERESOLVE',
    'npm error Could not resolve dependency:',
  ].join('\n');
  const r = analyze(log, RULES);
  assert.equal(r.primary.id, 'npm-eresolve');
  // the noise rule should be demoted below the real one
  const noiseFinding = r.findings.find((f) => f.id === 'npm-warn-noise');
  assert.ok(noiseFinding);
  assert.ok(r.primary.score > noiseFinding.score);
});

test('a bare exit-code-1 loses to a specific signature later in the log', () => {
  const log = [
    'Process completed with exit code 1.',
    ...Array(50).fill('...'),
    'error TS2322: Type is not assignable',
    'Found 1 error in 1 file.',
  ].join('\n');
  const r = analyze(log, RULES);
  assert.equal(r.primary.id, 'tsc-type-error');
});

test('when only noise matches, it still surfaces something rather than nothing', () => {
  const log = 'npm warn deprecated something@1.0.0: please upgrade\n';
  const r = analyze(log, RULES);
  assert.equal(r.ok, true);
  assert.equal(r.primary.id, 'npm-warn-noise');
});

test('two distinct real failures both surface (primary + secondary)', () => {
  const log = [
    'error TS2322: Type is not assignable',
    'Found 1 error in 1 file.',
    ...Array(20).fill('...'),
    'FAIL src/x.test.ts',
    'Tests:       1 failed, 3 passed, 4 total',
  ].join('\n');
  const r = analyze(log, RULES);
  const ids = [r.primary.id, ...r.secondaries.map((s) => s.id)];
  assert.ok(ids.includes('tsc-type-error'));
  assert.ok(ids.includes('jest-test-failed'));
});

test('secondaries are capped by maxSecondaries', () => {
  const log = [
    'npm error code ERESOLVE',
    'error TS2322: bad',
    'FAIL src/x.test.ts',
    'Tests:       1 failed',
    '=================== FAILURES ===================',
    'FAILED tests/a.py::test_a - assert 1 == 2',
    'error[E0308]: mismatched types',
    'error: could not compile `x` due to 1 previous error',
  ].join('\n');
  const r = analyze(log, RULES, { maxSecondaries: 2 });
  assert.ok(r.secondaries.length <= 2);
});

test('extractExcerpt clamps to array bounds', () => {
  const lines = ['a', 'b', 'c'];
  const ex = extractExcerpt(lines, 0, 6);
  assert.equal(ex.startLine, 1);
  assert.equal(ex.lines.length, 3);
  assert.equal(ex.lines[0].hit, true);
});

test('extractExcerpt marks exactly the hit line', () => {
  const lines = Array.from({ length: 30 }, (_, i) => `line ${i}`);
  const ex = extractExcerpt(lines, 15, 3);
  const hits = ex.lines.filter((l) => l.hit);
  assert.equal(hits.length, 1);
  assert.equal(hits[0].n, 16);
});

test('CRLF line endings do not break line numbering', () => {
  // Single tsc match on a CRLF log resolves to the exact line (3), no off-by-one.
  const log = 'a\r\nb\r\nerror TS2322: bad\r\nplain trailing line\r\n';
  const r = analyze(log, RULES);
  assert.equal(r.primary.id, 'tsc-type-error');
  assert.equal(r.primary.line, 3);
});

test('analyze reports totalLines and scannedChars', () => {
  const log = 'a\nb\nc\n';
  const r = analyze(log, RULES);
  assert.ok(r.totalLines >= 3);
  assert.equal(r.scannedChars, log.length);
  assert.equal(r.truncated, false);
});

test('confidence and severity are carried through to the finding', () => {
  const log = 'FATAL ERROR: Reached heap limit Allocation failed - JavaScript heap out of memory';
  const r = analyze(log, RULES);
  assert.equal(r.primary.severity, 'critical');
  assert.ok(r.primary.confidence > 0.5);
});
