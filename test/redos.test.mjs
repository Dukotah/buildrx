import { test } from 'node:test';
import assert from 'node:assert/strict';

import { compileRules } from '../src/rules.js';
import { loadDataset } from './helpers.mjs';

const RULES = compileRules(loadDataset());

/**
 * Adversarial inputs designed to trigger catastrophic backtracking in a
 * poorly-written regex. Every matcher must survive each of these quickly.
 */
const PATHOLOGICAL = [
  'a'.repeat(50000),
  'x '.repeat(25000),
  '='.repeat(50000),
  ' '.repeat(50000),
  '\t'.repeat(50000),
  'error: '.repeat(8000),
  'npm error '.repeat(5000),
  '/'.repeat(50000),
  'FAILED tests/'.repeat(4000),
  'ABCDEFGHIJ'.repeat(5000),
  'FAIL\tpkg '.repeat(5000),
  '  x_test.go:1: '.repeat(4000),
  'error x @typescript-eslint/'.repeat(3000),
];

test('no matcher exhibits catastrophic backtracking on hostile input', () => {
  for (const rule of RULES) {
    for (const re of rule.regexes) {
      const g = new RegExp(re.source, 'img');
      for (const input of PATHOLOGICAL) {
        const t0 = Date.now();
        let count = 0;
        let m;
        while ((m = g.exec(input)) !== null) {
          count++;
          if (m.index === g.lastIndex) g.lastIndex++;
          if (count > 5000) break;
        }
        const dt = Date.now() - t0;
        assert.ok(dt < 100, `rule ${rule.id} regex ${re.source} took ${dt}ms on hostile input`);
        g.lastIndex = 0;
      }
    }
  }
});
