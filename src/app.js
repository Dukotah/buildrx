/**
 * BuildRx DOM glue. Loads the rule set, wires the UI, renders diagnoses.
 * All heavy lifting lives in the pure modules; this file only touches the DOM.
 *
 * Security note: every piece of user-derived text (log lines, match text) is
 * rendered via textContent or escapeHtml — never interpolated raw into innerHTML.
 */

import { compileRules } from './rules.js';
import { analyze, NO_MATCH_TIPS } from './analyze.js';
import { escapeHtml, severityLabel, ciLabel, confidencePct, toMarkdown } from './format.js';
import { EXAMPLES, getExample } from './examples.js';

const $ = (sel, root = document) => root.querySelector(sel);
const el = (tag, cls, text) => {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text != null) node.textContent = text;
  return node;
};

let RULES = null;

/* -------------------------------------------------------------- bootstrap */

async function boot() {
  const yearEl = $('#year');
  if (yearEl) yearEl.textContent = String(new Date().getFullYear());

  try {
    const res = await fetch('./data/rules.json');
    if (!res.ok) throw new Error(`rules.json ${res.status}`);
    const data = await res.json();
    RULES = compileRules(data);
  } catch (err) {
    showStatus('error', 'Could not load the rule set', String(err.message || err));
    return;
  }

  renderExamples();
  renderReference();
  wireControls();

  // Deep link to a specific rule reference: #rule-<id>
  if (location.hash.startsWith('#rule-')) {
    const target = document.getElementById(location.hash.slice(1));
    if (target) target.scrollIntoView();
  }
}

/* ---------------------------------------------------------------- wiring */

function wireControls() {
  const form = $('#analyze-form');
  const input = $('#log-input');
  const clearBtn = $('#clear');
  const copyMd = $('#copy-md');

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    runAnalysis(input.value);
  });

  clearBtn.addEventListener('click', () => {
    input.value = '';
    input.focus();
    hide($('#result'));
    hide($('#status'));
    updateCharCount(0);
  });

  input.addEventListener('input', () => updateCharCount(input.value.length));

  copyMd?.addEventListener('click', async () => {
    if (!window.__lastResult) return;
    const md = toMarkdown(window.__lastResult);
    await copyText(md, copyMd, 'Copy Markdown report');
  });

  updateCharCount(input.value.length);
}

function updateCharCount(n) {
  const label = $('#char-count');
  if (!label) return;
  const kb = n / 1024;
  label.textContent = kb >= 1 ? `${kb.toFixed(1)} KB` : `${n} chars`;
}

/* -------------------------------------------------------------- examples */

function renderExamples() {
  const wrap = $('#examples');
  if (!wrap) return;
  wrap.textContent = '';
  for (const ex of EXAMPLES) {
    const btn = el('button', 'example');
    btn.type = 'button';
    btn.append(el('span', 'example-name', ex.name));
    btn.append(el('span', 'example-note', ex.note));
    btn.addEventListener('click', () => {
      const found = getExample(ex.id);
      const input = $('#log-input');
      input.value = found.log;
      updateCharCount(input.value.length);
      runAnalysis(found.log);
      $('#result')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
    wrap.append(btn);
  }
}

/* -------------------------------------------------------------- analysis */

function runAnalysis(text) {
  if (!RULES) return;
  const log = String(text ?? '');
  if (log.trim().length === 0) {
    showStatus('info', 'Paste a build log first', 'Or load one of the examples above.');
    hide($('#result'));
    return;
  }

  hide($('#status'));
  const t0 = performance.now();
  const result = analyze(log, RULES);
  const ms = Math.round(performance.now() - t0);
  window.__lastResult = result;

  renderResult(result, ms);
}

/* --------------------------------------------------------------- render */

function renderResult(result, ms) {
  const root = $('#result');
  root.textContent = '';

  // meta line
  const meta = el('p', 'result-meta');
  meta.append(
    document.createTextNode(
      `Scanned ${result.totalLines.toLocaleString()} lines in ${ms} ms`
        + (result.truncated ? ' (log truncated for scanning)' : ''),
    ),
  );
  root.append(meta);

  if (!result.ok) {
    root.append(renderNoMatch());
    show(root);
    return;
  }

  root.append(renderPrimary(result.primary));

  if (result.secondaries.length > 0) {
    root.append(renderSecondaries(result.secondaries));
  }

  show(root);
}

function renderPrimary(p) {
  const card = el('section', 'diagnosis');
  card.setAttribute('aria-label', 'Primary diagnosis');

  const head = el('div', 'diagnosis-head');
  const badges = el('div', 'badges');
  badges.append(sevBadge(p.severity));
  badges.append(el('span', 'badge cat', p.category));
  badges.append(el('span', 'badge conf', `${confidencePct(p.confidence)} confidence`));
  head.append(badges);
  card.append(head);

  card.append(el('h3', 'diagnosis-title', p.title));

  const where = el('p', 'diagnosis-where');
  where.append(document.createTextNode('First matched at '));
  const lineTag = el('span', 'mono', `line ${p.line}`);
  where.append(lineTag);
  where.append(document.createTextNode(` · applies to ${p.ciSystems.map(ciLabel).join(', ')}`));
  card.append(where);

  const cause = el('div', 'block');
  cause.append(el('h4', 'block-title', 'What happened'));
  cause.append(el('p', 'block-body', p.plainEnglish));
  card.append(cause);

  const fix = el('div', 'block');
  fix.append(el('h4', 'block-title', 'How to fix it'));
  const list = el('ul', 'fix-list');
  for (const step of p.fix) list.append(el('li', null, step));
  fix.append(list);
  if (p.docsUrl) {
    const docs = el('p', 'docs-link');
    const a = el('a', null, 'Reference docs →');
    a.href = p.docsUrl;
    a.rel = 'noopener noreferrer';
    a.target = '_blank';
    docs.append(a);
    fix.append(docs);
  }
  card.append(fix);

  // excerpt
  if (p.excerpt) {
    const ex = el('div', 'block');
    ex.append(el('h4', 'block-title', 'Relevant log excerpt'));
    ex.append(renderExcerpt(p.excerpt));
    card.append(ex);
  }

  return card;
}

function renderExcerpt(excerpt) {
  const pre = el('div', 'excerpt');
  pre.setAttribute('role', 'group');
  pre.setAttribute('aria-label', 'Log excerpt');
  for (const ln of excerpt.lines) {
    const row = el('div', ln.hit ? 'log-line hit' : 'log-line');
    const gutter = el('span', 'log-gutter', String(ln.n));
    gutter.setAttribute('aria-hidden', 'true');
    // text via textContent — this is the XSS-safe path for raw log content
    const content = el('span', 'log-text', ln.text || ' ');
    row.append(gutter, content);
    pre.append(row);
  }
  return pre;
}

function renderSecondaries(secondaries) {
  const wrap = el('section', 'secondaries');
  wrap.append(el('h3', 'secondaries-title', `Also detected (${secondaries.length})`));
  const list = el('ul', 'secondary-list');
  for (const s of secondaries) {
    const li = el('li', 'secondary');
    li.append(sevBadge(s.severity));
    const body = el('div', 'secondary-body');
    body.append(el('span', 'secondary-name', s.title));
    body.append(el('span', 'secondary-meta', `line ${s.line} · ${s.category}`));
    li.append(body);
    const link = el('a', 'secondary-link', 'details');
    link.href = `#rule-${s.id}`;
    li.append(link);
    list.append(li);
  }
  wrap.append(list);
  return wrap;
}

function renderNoMatch() {
  const card = el('section', 'diagnosis no-match');
  card.append(el('h3', 'diagnosis-title', 'No known failure signature matched'));
  card.append(
    el(
      'p',
      'block-body',
      'BuildRx recognizes 68 common failure signatures and none of them fired on this log. '
        + 'That does not mean the log is fine — it means the failure is either unusual or expressed '
        + 'in a form we do not yet fingerprint. Here is how to triage it by hand:',
    ),
  );
  const list = el('ul', 'fix-list');
  for (const tip of NO_MATCH_TIPS) list.append(el('li', null, tip));
  card.append(list);
  return card;
}

function sevBadge(sev) {
  const b = el('span', `badge sev sev-${sev}`, severityLabel(sev));
  return b;
}

/* ------------------------------------------------------------- reference */

function renderReference() {
  const root = $('#reference-list');
  if (!root || !RULES) return;
  root.textContent = '';

  const byCat = new Map();
  for (const r of RULES) {
    if (!byCat.has(r.category)) byCat.set(r.category, []);
    byCat.get(r.category).push(r);
  }

  for (const id of ['#rule-count', '#rule-count-inline']) {
    const countEl = $(id);
    if (countEl) countEl.textContent = String(RULES.length);
  }

  for (const [cat, rules] of [...byCat.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
    const section = el('section', 'ref-group');
    section.append(el('h3', 'ref-group-title', `${cat} (${rules.length})`));
    for (const r of rules) {
      const item = el('article', 'ref-item');
      item.id = `rule-${r.id}`;
      const h = el('div', 'ref-head');
      h.append(sevBadge(r.severity));
      h.append(el('span', 'ref-name', r.title));
      const anchor = el('a', 'ref-anchor', '#');
      anchor.href = `#rule-${r.id}`;
      anchor.setAttribute('aria-label', `Link to ${r.title}`);
      h.append(anchor);
      item.append(h);
      item.append(el('p', 'ref-cause', r.plainEnglish));
      section.append(item);
    }
    root.append(section);
  }
}

/* --------------------------------------------------------------- helpers */

function showStatus(kind, title, detail) {
  const box = $('#status');
  if (!box) return;
  box.textContent = '';
  box.dataset.kind = kind;
  box.append(el('p', 'status-title', title));
  if (detail) box.append(el('p', 'status-detail', detail));
  show(box);
}

async function copyText(text, btn, restoreLabel) {
  try {
    await navigator.clipboard.writeText(text);
    if (btn) {
      btn.textContent = 'Copied ✓';
      setTimeout(() => {
        btn.textContent = restoreLabel;
      }, 1400);
    }
  } catch {
    if (btn) {
      btn.textContent = 'Copy failed';
      setTimeout(() => {
        btn.textContent = restoreLabel;
      }, 1400);
    }
  }
}

function show(node) {
  if (node) node.hidden = false;
}
function hide(node) {
  if (node) node.hidden = true;
}

boot();
