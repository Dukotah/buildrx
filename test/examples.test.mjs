import { test } from 'node:test';
import assert from 'node:assert/strict';

import { EXAMPLES, getExample } from '../src/examples.js';
import { compileRules } from '../src/rules.js';
import { analyze } from '../src/analyze.js';
import { loadDataset } from './helpers.mjs';

const RULES = compileRules(loadDataset());

test('there are 4+ built-in examples (spec bar)', () => {
  assert.ok(EXAMPLES.length >= 4, `expected >= 4 examples, got ${EXAMPLES.length}`);
});

test('every example has the required fields and a non-trivial log', () => {
  for (const ex of EXAMPLES) {
    assert.equal(typeof ex.id, 'string');
    assert.ok(ex.name.length > 0);
    assert.ok(ex.note.length > 0);
    assert.ok(ex.log.length > 40, `${ex.id} log too short`);
  }
});

test('example ids are unique', () => {
  const ids = EXAMPLES.map((e) => e.id);
  assert.equal(new Set(ids).size, ids.length);
});

test('getExample retrieves by id and returns undefined for misses', () => {
  assert.equal(getExample(EXAMPLES[0].id).id, EXAMPLES[0].id);
  assert.equal(getExample('does-not-exist'), undefined);
});

test('every example log produces a real diagnosis (no dead examples)', () => {
  for (const ex of EXAMPLES) {
    const r = analyze(ex.log, RULES);
    assert.equal(r.ok, true, `${ex.id} produced no diagnosis`);
  }
});

test('example primary diagnoses match their stated intent id where given', () => {
  // Each example.id is chosen to correspond to (or lead with) a rule family.
  const expected = {
    'npm-eresolve': 'npm-eresolve',
    oom: 'js-heap-oom',
    'docker-copy': 'docker-copy-missing',
    'jest-fail': 'jest-test-failed',
    tsc: 'tsc-type-error',
    'circle-timeout': 'no-output-timeout',
  };
  for (const ex of EXAMPLES) {
    if (expected[ex.id]) {
      const r = analyze(ex.log, RULES);
      assert.equal(r.primary.id, expected[ex.id], `${ex.id} -> ${r.primary.id}`);
    }
  }
});
