#!/usr/bin/env node
/**
 * Generate the rule-index table in README.md from data/rules.json.
 *
 * The block between the two marker comments is regenerated in place:
 *   <!-- RULES:START -->  ...  <!-- RULES:END -->
 *
 * Run with `--check` in CI to fail if the committed README is stale.
 *
 * Usage:
 *   node scripts/gen-readme-index.mjs          # rewrite README.md
 *   node scripts/gen-readme-index.mjs --check   # exit 1 if out of date
 */

import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');

const START = '<!-- RULES:START -->';
const END = '<!-- RULES:END -->';

function buildTable() {
  const data = JSON.parse(readFileSync(join(root, 'data', 'rules.json'), 'utf8'));
  const byCat = new Map();
  for (const r of data.rules) {
    if (!byCat.has(r.category)) byCat.set(r.category, []);
    byCat.get(r.category).push(r);
  }

  const lines = [];
  lines.push(`_${data.rules.length} failure signatures, grouped by category. Generated from [\`data/rules.json\`](data/rules.json) — do not edit by hand._`);
  lines.push('');

  for (const cat of [...byCat.keys()].sort()) {
    const rules = byCat.get(cat);
    lines.push(`### ${cat} (${rules.length})`);
    lines.push('');
    lines.push('| Signature | Severity | Detects |');
    lines.push('| --- | --- | --- |');
    for (const r of rules.sort((a, b) => a.title.localeCompare(b.title))) {
      const detects = firstSentence(r.plainEnglish);
      lines.push(`| ${escapeCell(r.title)} | ${r.severity} | ${escapeCell(detects)} |`);
    }
    lines.push('');
  }
  return lines.join('\n').trimEnd();
}

function firstSentence(text) {
  const m = text.match(/^.*?[.](?:\s|$)/);
  return (m ? m[0] : text).trim();
}

function escapeCell(text) {
  return String(text).replace(/\|/g, '\\|').replace(/\n/g, ' ');
}

function main() {
  const check = process.argv.includes('--check');
  const readmePath = join(root, 'README.md');
  const readme = readFileSync(readmePath, 'utf8');

  const startIdx = readme.indexOf(START);
  const endIdx = readme.indexOf(END);
  if (startIdx === -1 || endIdx === -1 || endIdx < startIdx) {
    console.error(`gen-readme-index: could not find ${START} / ${END} markers in README.md`);
    process.exit(2);
  }

  const table = buildTable();
  const before = readme.slice(0, startIdx + START.length);
  const after = readme.slice(endIdx);
  const next = `${before}\n\n${table}\n\n${after}`;

  if (check) {
    if (next !== readme) {
      console.error('gen-readme-index: README.md rule index is out of date. Run `npm run gen:readme`.');
      process.exit(1);
    }
    console.log('gen-readme-index: README.md rule index is up to date.');
    return;
  }

  if (next !== readme) {
    writeFileSync(readmePath, next);
    console.log('gen-readme-index: README.md rule index rewritten.');
  } else {
    console.log('gen-readme-index: README.md rule index already current.');
  }
}

main();
