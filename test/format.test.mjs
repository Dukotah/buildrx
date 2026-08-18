import { test } from 'node:test';
import assert from 'node:assert/strict';

import { escapeHtml, severityLabel, ciLabel, confidencePct, toMarkdown } from '../src/format.js';
import { compileRules } from '../src/rules.js';
import { analyze } from '../src/analyze.js';
import { loadDataset } from './helpers.mjs';

const RULES = compileRules(loadDataset());

test('escapeHtml neutralizes all five dangerous characters', () => {
  assert.equal(escapeHtml('<script>'), '&lt;script&gt;');
  assert.equal(escapeHtml('a & b'), 'a &amp; b');
  assert.equal(escapeHtml('"quoted"'), '&quot;quoted&quot;');
  assert.equal(escapeHtml("it's"), 'it&#39;s');
});

test('escapeHtml round-trips a full XSS payload safely', () => {
  const payload = `<img src=x onerror="alert('xss')">`;
  const out = escapeHtml(payload);
  assert.ok(!out.includes('<'));
  assert.ok(!out.includes('>'));
  assert.ok(!out.includes('"'));
});

test('escapeHtml handles null/undefined/numbers', () => {
  assert.equal(escapeHtml(null), '');
  assert.equal(escapeHtml(undefined), '');
  assert.equal(escapeHtml(42), '42');
});

test('severityLabel maps every level', () => {
  assert.equal(severityLabel('critical'), 'Critical');
  assert.equal(severityLabel('high'), 'High');
  assert.equal(severityLabel('medium'), 'Medium');
  assert.equal(severityLabel('low'), 'Low');
  assert.equal(severityLabel('???'), 'Unknown');
});

test('ciLabel maps known systems and passes through unknown', () => {
  assert.equal(ciLabel('github-actions'), 'GitHub Actions');
  assert.equal(ciLabel('circleci'), 'CircleCI');
  assert.equal(ciLabel('jenkins'), 'Jenkins');
  assert.equal(ciLabel('gitlab'), 'GitLab CI');
  assert.equal(ciLabel('weird'), 'weird');
});

test('confidencePct rounds to a whole percent', () => {
  assert.equal(confidencePct(0.9), '90%');
  assert.equal(confidencePct(0.855), '86%');
  assert.equal(confidencePct(0), '0%');
  assert.equal(confidencePct(1), '100%');
});

test('toMarkdown of a no-match result is a stable placeholder', () => {
  const md = toMarkdown({ ok: false, primary: null, secondaries: [] });
  assert.match(md, /No known failure signature/);
});

test('toMarkdown of a real diagnosis contains title, cause, and fix checklist', () => {
  const log = 'npm error code ERESOLVE\nnpm error Could not resolve dependency:\n';
  const r = analyze(log, RULES);
  const md = toMarkdown(r);
  assert.match(md, /# BuildRx diagnosis/);
  assert.match(md, /How to fix it/);
  assert.match(md, /- \[ \] /); // at least one checklist item
  assert.match(md, /dukotah\.github\.io\/buildrx/);
});

test('toMarkdown lists secondaries when present', () => {
  const log = [
    'error TS2322: bad',
    'Found 1 error in 1 file.',
    'FAIL src/x.test.ts',
    'Tests:       1 failed, 3 passed, 4 total',
  ].join('\n');
  const r = analyze(log, RULES);
  const md = toMarkdown(r);
  assert.match(md, /Also detected/);
});
