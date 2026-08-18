import { test } from 'node:test';
import assert from 'node:assert/strict';

import { compileRules, CATEGORIES, SEVERITY_RANK } from '../src/rules.js';
import { loadDataset } from './helpers.mjs';

const dataset = loadDataset();

test('dataset has 50+ failure signatures (spec bar)', () => {
  assert.ok(dataset.rules.length >= 50, `expected >= 50 rules, got ${dataset.rules.length}`);
});

test('every rule id is unique', () => {
  const ids = dataset.rules.map((r) => r.id);
  assert.equal(new Set(ids).size, ids.length);
});

test('every rule has all required fields with sane values', () => {
  for (const r of dataset.rules) {
    assert.equal(typeof r.id, 'string', `${r.id} id`);
    assert.ok(r.id.length > 0);
    assert.equal(typeof r.title, 'string');
    assert.ok(r.title.length > 0, `${r.id} title`);
    assert.ok(CATEGORIES.includes(r.category), `${r.id} category ${r.category}`);
    assert.ok(r.severity in SEVERITY_RANK, `${r.id} severity ${r.severity}`);
    assert.ok(typeof r.confidence === 'number' && r.confidence >= 0 && r.confidence <= 1, `${r.id} confidence`);
    assert.ok(Array.isArray(r.ciSystems) && r.ciSystems.length > 0, `${r.id} ciSystems`);
    assert.ok(Array.isArray(r.matchers) && r.matchers.length > 0, `${r.id} matchers`);
    assert.ok(typeof r.plainEnglish === 'string' && r.plainEnglish.length > 20, `${r.id} plainEnglish`);
    assert.ok(Array.isArray(r.fix) && r.fix.length > 0, `${r.id} fix`);
    assert.ok(typeof r.docsUrl === 'string' && r.docsUrl.startsWith('https://'), `${r.id} docsUrl`);
  }
});

test('every matcher is a valid regex', () => {
  for (const r of dataset.rules) {
    for (const m of r.matchers) {
      assert.doesNotThrow(() => new RegExp(m, 'im'), `${r.id}: ${m}`);
    }
  }
});

test('ciSystems only reference known CI platforms', () => {
  const known = new Set(['github-actions', 'circleci', 'jenkins', 'gitlab']);
  for (const r of dataset.rules) {
    for (const ci of r.ciSystems) {
      assert.ok(known.has(ci), `${r.id} unknown ci ${ci}`);
    }
  }
});

test('compileRules produces one compiled rule per raw rule', () => {
  const compiled = compileRules(dataset);
  assert.equal(compiled.length, dataset.rules.length);
  for (const r of compiled) {
    assert.ok(Array.isArray(r.regexes));
    assert.equal(r.regexes.length, r.matchers.length);
    for (const re of r.regexes) assert.ok(re instanceof RegExp);
    assert.equal(typeof r.noise, 'boolean');
  }
});

test('compileRules rejects a dataset with a duplicate id', () => {
  const bad = { rules: [dataset.rules[0], { ...dataset.rules[0] }] };
  assert.throws(() => compileRules(bad), /duplicate rule id/);
});

test('compileRules rejects an unknown category', () => {
  const bad = { rules: [{ ...dataset.rules[0], category: 'nonsense' }] };
  assert.throws(() => compileRules(bad), /unknown category/);
});

test('compileRules rejects an invalid regex matcher', () => {
  const bad = { rules: [{ ...dataset.rules[0], matchers: ['(unterminated'] }] };
  assert.throws(() => compileRules(bad), /invalid regex/);
});

test('compileRules rejects a missing required field', () => {
  const stripped = { ...dataset.rules[0] };
  delete stripped.fix;
  assert.throws(() => compileRules({ rules: [stripped] }), /missing "fix"/);
});

test('compileRules rejects a non-object dataset', () => {
  assert.throws(() => compileRules(null), /must be an object/);
  assert.throws(() => compileRules({}), /must be an object/);
});

test('compileRules rejects an out-of-range confidence', () => {
  const bad = { rules: [{ ...dataset.rules[0], confidence: 1.5 }] };
  assert.throws(() => compileRules(bad), /confidence must be/);
});

test('noise rules exist and carry low confidence', () => {
  const noiseRules = dataset.rules.filter((r) => r.noise);
  assert.ok(noiseRules.length >= 2, 'expected at least two noise rules');
  for (const r of noiseRules) {
    assert.ok(r.confidence <= 0.4, `${r.id} noise rule should be low confidence`);
  }
});

test('at least one rule exists per major category the spec names', () => {
  const cats = new Set(dataset.rules.map((r) => r.category));
  for (const need of ['dependencies', 'memory', 'docker', 'tests', 'typecheck', 'timeout', 'git']) {
    assert.ok(cats.has(need), `missing category ${need}`);
  }
});
