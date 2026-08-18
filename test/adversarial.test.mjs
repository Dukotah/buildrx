import { test } from 'node:test';
import assert from 'node:assert/strict';

import { compileRules } from '../src/rules.js';
import { analyze } from '../src/analyze.js';
import { loadDataset } from './helpers.mjs';

const RULES = compileRules(loadDataset());

test('null / undefined / number inputs do not crash', () => {
  assert.doesNotThrow(() => analyze(null, RULES));
  assert.doesNotThrow(() => analyze(undefined, RULES));
  assert.doesNotThrow(() => analyze(12345, RULES));
  const r = analyze(null, RULES);
  assert.equal(r.ok, false);
});

test('unicode and emoji do not crash and line numbers stay correct', () => {
  // multi-byte characters must not throw off the char-offset -> line mapping
  const log = '🚀 build start\n日本語のログ\nerror TS2322: 型が違います\nplain trailing line\n';
  const r = analyze(log, RULES);
  assert.equal(r.primary.id, 'tsc-type-error');
  assert.equal(r.primary.line, 3);
});

test('a log that is one enormous line without newlines does not hang', () => {
  const big = 'x'.repeat(2_000_000) + ' FATAL ERROR: Reached heap limit Allocation failed - JavaScript heap out of memory';
  const t0 = Date.now();
  const r = analyze(big, RULES);
  assert.ok(Date.now() - t0 < 2000, 'single huge line must scan under 2s');
  assert.equal(r.primary.id, 'js-heap-oom');
});

test('log full of regex-special characters is treated as literal text', () => {
  const log = '(((((]]]]] \\ ^$.*+?{}|  npm error code E404  (((';
  assert.doesNotThrow(() => analyze(log, RULES));
  const r = analyze(log, RULES);
  assert.equal(r.primary.id, 'npm-404-package');
});

test('HTML/script payload in the log is diagnosed as data, never executed here', () => {
  const log = '<script>alert(1)</script>\nerror TS2322: bad\nFound 1 error in 1 file.\n';
  const r = analyze(log, RULES);
  // the engine returns plain data; the matched text is a string, not markup
  assert.equal(typeof r.primary.matchText, 'string');
  assert.equal(r.primary.id, 'tsc-type-error');
  // the excerpt keeps the raw <script> text as a plain string (DOM layer escapes it)
  const scriptLine = r.primary.excerpt.lines.find((l) => l.text.includes('<script>'));
  assert.ok(scriptLine);
});

test('excerpt clamps absurdly long individual lines', () => {
  // Put a very long line AFTER the tsc summary so the long line is the match
  // (position-weighting picks the later one), forcing excerpt truncation.
  const long = 'error TS2322: ' + 'a'.repeat(5000);
  const log = 'Found 1 error in 1 file.\n' + long + '\n';
  const r = analyze(log, RULES);
  assert.equal(r.primary.id, 'tsc-type-error');
  const hit = r.primary.excerpt.lines.find((l) => l.hit);
  assert.ok(hit.text.length <= 2100, 'long line should be truncated in excerpt');
  assert.ok(hit.text.includes('truncated'));
});

test('performance: a 5 MB random-text log scans under 2 seconds', () => {
  // deterministic pseudo-random-ish content, ~5 MB
  const chunk = 'INFO some log line with numbers 12345 and words alpha beta gamma delta\n';
  const times = Math.ceil((5 * 1024 * 1024) / chunk.length);
  const log = chunk.repeat(times);
  assert.ok(log.length >= 5 * 1024 * 1024, `log is ${log.length} bytes`);
  const t0 = Date.now();
  const r = analyze(log, RULES);
  const ms = Date.now() - t0;
  assert.ok(ms < 2000, `5MB scan took ${ms}ms (must be < 2000ms)`);
  assert.equal(r.ok, false); // random INFO lines shouldn't match a failure
});

test('performance: a 5 MB log WITH a buried real error still under 2s and found', () => {
  const noise = 'INFO doing work step here and there\n';
  const times = Math.ceil((5 * 1024 * 1024) / noise.length);
  const log = noise.repeat(times) + '\nnpm error code ERESOLVE\nnpm error Could not resolve dependency:\n';
  const t0 = Date.now();
  const r = analyze(log, RULES);
  const ms = Date.now() - t0;
  assert.ok(ms < 2000, `buried-error 5MB scan took ${ms}ms`);
  assert.equal(r.primary.id, 'npm-eresolve');
});

test('a log larger than the 12MB scan cap is truncated but still analyzed', () => {
  const filler = 'INFO nothing to see here on this line at all\n';
  const times = Math.ceil((13 * 1024 * 1024) / filler.length);
  const log = filler.repeat(times);
  const r = analyze(log, RULES);
  assert.equal(r.truncated, true);
  assert.ok(r.scannedChars <= 12 * 1024 * 1024 + 1);
});

test('whitespace-only log produces no diagnosis', () => {
  const r = analyze('   \n\n\t  \n', RULES);
  assert.equal(r.ok, false);
});
