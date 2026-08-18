/**
 * BuildRx rule loading + compilation. Pure module, no DOM, no I/O.
 *
 * Rules arrive as plain data (see data/rules.json). This module compiles their
 * string matchers into RegExp objects once and validates the shape so a
 * malformed rule fails loudly here rather than silently mis-diagnosing later.
 */

/** Categories a rule may belong to. Kept in sync with data/rules.json. */
export const CATEGORIES = [
  'dependencies',
  'memory',
  'docker',
  'tests',
  'typecheck',
  'lint',
  'timeout',
  'disk',
  'env',
  'permissions',
  'git',
  'toolchain',
  'build',
  'network',
];

/** Severity ranking, high number = more severe. Used for tie-breaking. */
export const SEVERITY_RANK = {
  critical: 4,
  high: 3,
  medium: 2,
  low: 1,
};

const REQUIRED_FIELDS = [
  'id',
  'title',
  'category',
  'severity',
  'confidence',
  'ciSystems',
  'matchers',
  'plainEnglish',
  'fix',
  'docsUrl',
];

/**
 * Validate and compile a raw rules dataset into engine-ready rules.
 * @param {{rules: Array<object>}} dataset parsed data/rules.json
 * @returns {Array<object>} compiled rules (each with a `regexes` array)
 * @throws {Error} on any structural problem, with a message naming the rule
 */
export function compileRules(dataset) {
  if (!dataset || typeof dataset !== 'object' || !Array.isArray(dataset.rules)) {
    throw new Error('compileRules: dataset must be an object with a rules array');
  }

  const seen = new Set();
  const categories = new Set(CATEGORIES);

  return dataset.rules.map((rule, index) => {
    if (!rule || typeof rule !== 'object') {
      throw new Error(`compileRules: rule at index ${index} is not an object`);
    }
    for (const field of REQUIRED_FIELDS) {
      if (!(field in rule)) {
        throw new Error(`compileRules: rule "${rule.id ?? index}" is missing "${field}"`);
      }
    }
    if (seen.has(rule.id)) {
      throw new Error(`compileRules: duplicate rule id "${rule.id}"`);
    }
    seen.add(rule.id);

    if (!categories.has(rule.category)) {
      throw new Error(`compileRules: rule "${rule.id}" has unknown category "${rule.category}"`);
    }
    if (!(rule.severity in SEVERITY_RANK)) {
      throw new Error(`compileRules: rule "${rule.id}" has unknown severity "${rule.severity}"`);
    }
    if (typeof rule.confidence !== 'number' || rule.confidence < 0 || rule.confidence > 1) {
      throw new Error(`compileRules: rule "${rule.id}" confidence must be in [0,1]`);
    }
    if (!Array.isArray(rule.matchers) || rule.matchers.length === 0) {
      throw new Error(`compileRules: rule "${rule.id}" needs at least one matcher`);
    }
    if (!Array.isArray(rule.fix) || rule.fix.length === 0) {
      throw new Error(`compileRules: rule "${rule.id}" needs at least one fix step`);
    }

    const regexes = rule.matchers.map((src) => {
      if (typeof src !== 'string' || src.length === 0) {
        throw new Error(`compileRules: rule "${rule.id}" has a non-string/empty matcher`);
      }
      try {
        // case-insensitive + multiline so ^/$ anchor to log lines.
        return new RegExp(src, 'im');
      } catch (err) {
        throw new Error(`compileRules: rule "${rule.id}" has an invalid regex: ${err.message}`);
      }
    });

    return {
      ...rule,
      noise: Boolean(rule.noise),
      regexes,
    };
  });
}
