/**
 * Small pure formatting helpers. No DOM access — these return strings.
 */

/**
 * Escape a string for safe insertion as HTML text/attribute content.
 * Every piece of user-derived text rendered into the DOM must go through this
 * (or be assigned via textContent). Never interpolate raw log text into HTML.
 * @param {unknown} value
 * @returns {string}
 */
export function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** Human label for a severity value. */
export function severityLabel(sev) {
  switch (sev) {
    case 'critical':
      return 'Critical';
    case 'high':
      return 'High';
    case 'medium':
      return 'Medium';
    case 'low':
      return 'Low';
    default:
      return 'Unknown';
  }
}

/** Human label for a CI system id. */
export function ciLabel(id) {
  switch (id) {
    case 'github-actions':
      return 'GitHub Actions';
    case 'circleci':
      return 'CircleCI';
    case 'jenkins':
      return 'Jenkins';
    case 'gitlab':
      return 'GitLab CI';
    default:
      return id;
  }
}

/**
 * Render a confidence in [0,1] as a percentage string.
 * @param {number} c
 */
export function confidencePct(c) {
  return `${Math.round(c * 100)}%`;
}

/**
 * Build a shareable, copy-ready Markdown summary of a diagnosis.
 * @param {ReturnType<import('./analyze.js').analyze>} result
 * @returns {string}
 */
export function toMarkdown(result) {
  if (!result || !result.ok || !result.primary) {
    return '# BuildRx diagnosis\n\nNo known failure signature matched this log.\n';
  }
  const p = result.primary;
  const lines = [];
  lines.push(`# BuildRx diagnosis — ${p.title}`);
  lines.push('');
  lines.push(`**Category:** ${p.category}  `);
  lines.push(`**Severity:** ${severityLabel(p.severity)}  `);
  lines.push(`**Confidence:** ${confidencePct(p.confidence)}  `);
  lines.push(`**First seen at:** line ${p.line}`);
  lines.push('');
  lines.push('## What happened');
  lines.push('');
  lines.push(p.plainEnglish);
  lines.push('');
  lines.push('## How to fix it');
  lines.push('');
  for (const step of p.fix) lines.push(`- [ ] ${step}`);
  lines.push('');
  if (p.docsUrl) {
    lines.push(`Docs: ${p.docsUrl}`);
    lines.push('');
  }
  if (result.secondaries.length > 0) {
    lines.push('## Also detected');
    lines.push('');
    for (const s of result.secondaries) {
      lines.push(`- ${s.title} (line ${s.line}, ${severityLabel(s.severity)})`);
    }
    lines.push('');
  }
  lines.push('_Diagnosed by BuildRx — https://dukotah.github.io/buildrx/_');
  return lines.join('\n');
}
