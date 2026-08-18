/**
 * BuildRx analysis engine. Pure module, no DOM, no I/O.
 *
 * Given a compiled rule set and a raw CI log string, scan the log, score every
 * matching rule, and return a structured diagnosis: a primary cause, secondary
 * findings, and a focused excerpt around the primary match.
 *
 * Scoring model (the product's whole thesis):
 *   - The real failure is usually near the END of a CI log (the thing that
 *     actually stopped the build), so match position is weighted toward the end.
 *   - Rules carry an intrinsic `confidence` (how specific the signature is).
 *   - `noise` rules (npm WARN, deprecations, generic exit-1) are heavily
 *     downweighted so they never mask a real, specific cause.
 *   - Severity breaks near-ties.
 */

import { SEVERITY_RANK } from './rules.js';

/** Hard cap on how much of a giant log we deep-scan, to stay well under 2s. */
const MAX_SCAN_CHARS = 12 * 1024 * 1024; // 12 MB

/**
 * Split a log into lines, tracking the character offset of each line start so
 * we can map a regex match index back to a line number cheaply.
 * @param {string} text
 * @returns {{lines: string[], starts: number[]}}
 */
function indexLines(text) {
  const lines = [];
  const starts = [];
  let start = 0;
  for (let i = 0; i < text.length; i++) {
    if (text.charCodeAt(i) === 10 /* \n */) {
      let end = i;
      if (end > start && text.charCodeAt(end - 1) === 13 /* \r */) end -= 1;
      lines.push(text.slice(start, end));
      starts.push(start);
      start = i + 1;
    }
  }
  // trailing line (no final newline)
  lines.push(text.slice(start));
  starts.push(start);
  return { lines, starts };
}

/**
 * Binary-search the line index containing character offset `pos`.
 * @param {number[]} starts sorted line-start offsets
 * @param {number} pos
 * @returns {number} zero-based line index
 */
function lineAt(starts, pos) {
  let lo = 0;
  let hi = starts.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (starts[mid] <= pos) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

/**
 * Position weight: a match at the very start scores ~0.4x, a match at the very
 * end scores ~1.3x. Linear ramp — cheap and predictable, and it encodes the
 * "the real failure is the last thing that broke" heuristic.
 * @param {number} pos match char offset
 * @param {number} total log length
 */
function positionWeight(pos, total) {
  if (total <= 1) return 1;
  const frac = pos / total; // 0..1
  return 0.4 + 0.9 * frac;
}

/**
 * Analyze a log against compiled rules.
 *
 * @param {string} log raw CI log text
 * @param {Array<object>} rules compiled rules (from compileRules)
 * @param {object} [opts]
 * @param {number} [opts.maxSecondaries=6] cap on secondary findings
 * @param {number} [opts.contextLines=6] context lines each side of the excerpt
 * @returns {{
 *   ok: boolean,
 *   primary: object|null,
 *   secondaries: Array<object>,
 *   findings: Array<object>,
 *   totalLines: number,
 *   scannedChars: number,
 *   truncated: boolean
 * }}
 */
export function analyze(log, rules, opts = {}) {
  const maxSecondaries = opts.maxSecondaries ?? 6;
  const contextLines = opts.contextLines ?? 6;

  const source = typeof log === 'string' ? log : String(log ?? '');
  const truncated = source.length > MAX_SCAN_CHARS;
  const text = truncated ? source.slice(0, MAX_SCAN_CHARS) : source;

  const { lines, starts } = indexLines(text);
  const totalLen = text.length || 1;

  const findings = [];

  for (const rule of rules) {
    let best = null; // best match for this rule
    let matchCount = 0;

    for (const regex of rule.regexes) {
      // fresh lastIndex each pass; regex is not global so exec finds first,
      // but we want the LAST (position-weighted), so scan with a global clone.
      const g = new RegExp(regex.source, regex.flags.includes('g') ? regex.flags : regex.flags + 'g');
      let m;
      let guard = 0;
      while ((m = g.exec(text)) !== null) {
        matchCount++;
        const pos = m.index;
        const w = positionWeight(pos, totalLen);
        if (!best || w >= best.weight) {
          best = { pos, weight: w, matchText: m[0] };
        }
        // avoid zero-width infinite loops
        if (m.index === g.lastIndex) g.lastIndex++;
        if (++guard > 100000) break; // pathological safety
      }
    }

    if (!best) continue;

    const noisePenalty = rule.noise ? 0.15 : 1;
    // Score blends match position, intrinsic confidence, a small severity nudge,
    // and the noise penalty. Kept in a sane 0..~5 range.
    const severityNudge = 1 + SEVERITY_RANK[rule.severity] * 0.08;
    const score = best.weight * rule.confidence * severityNudge * noisePenalty;

    const lineIndex = lineAt(starts, best.pos);

    findings.push({
      id: rule.id,
      title: rule.title,
      category: rule.category,
      severity: rule.severity,
      confidence: rule.confidence,
      ciSystems: rule.ciSystems,
      plainEnglish: rule.plainEnglish,
      fix: rule.fix,
      docsUrl: rule.docsUrl,
      noise: rule.noise,
      score,
      matchCount,
      matchText: best.matchText,
      line: lineIndex + 1, // 1-based
      charPos: best.pos,
    });
  }

  findings.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (SEVERITY_RANK[b.severity] !== SEVERITY_RANK[a.severity]) {
      return SEVERITY_RANK[b.severity] - SEVERITY_RANK[a.severity];
    }
    // later line wins the last remaining tie
    return b.line - a.line;
  });

  const primary = findings.length > 0 ? findings[0] : null;

  // Secondaries: distinct rule ids, skip pure-noise unless nothing else exists.
  const secondaries = [];
  for (const f of findings) {
    if (primary && f.id === primary.id) continue;
    if (f.noise && findings.some((o) => !o.noise && o.id !== f.id)) continue;
    secondaries.push(f);
    if (secondaries.length >= maxSecondaries) break;
  }

  const excerpt = primary
    ? extractExcerpt(lines, primary.line - 1, contextLines)
    : null;

  return {
    ok: Boolean(primary),
    primary: primary ? { ...primary, excerpt } : null,
    secondaries,
    findings,
    totalLines: lines.length,
    scannedChars: text.length,
    truncated,
  };
}

/**
 * Extract a focused excerpt of the log around a matched line.
 * @param {string[]} lines
 * @param {number} matchLineIndex zero-based
 * @param {number} context lines each side
 * @returns {{startLine: number, lines: Array<{n: number, text: string, hit: boolean}>}}
 */
export function extractExcerpt(lines, matchLineIndex, context = 6) {
  const start = Math.max(0, matchLineIndex - context);
  const end = Math.min(lines.length - 1, matchLineIndex + context);
  const out = [];
  for (let i = start; i <= end; i++) {
    // clamp absurdly long lines so the UI/excerpt stays sane
    const raw = lines[i] ?? '';
    const text = raw.length > 2000 ? raw.slice(0, 2000) + ' …[truncated]' : raw;
    out.push({ n: i + 1, text, hit: i === matchLineIndex });
  }
  return { startLine: start + 1, lines: out };
}

/** Generic triage tips shown when nothing matched. */
export const NO_MATCH_TIPS = [
  'Scroll to the very bottom — the failing command usually prints its error just before the runner reports a non-zero exit code.',
  'Search the log for "error", "Error", "failed", "FAIL", or "exit code" (case-insensitively).',
  'Find the first RED/non-zero step; everything after it is often just cleanup noise.',
  'Re-run the failing command locally with the same versions to see the full error.',
  'If a step hung, look for the last line it printed before the job was cancelled.',
];
