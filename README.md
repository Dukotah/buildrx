# BuildRx — CI build log failure analyzer

[![CI](https://github.com/Dukotah/buildrx/actions/workflows/ci.yml/badge.svg)](https://github.com/Dukotah/buildrx/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

**Paste your GitHub Actions, CircleCI, or Jenkins build log and get a structured diagnosis — which failure caused the break, what it means in plain English, and exactly how to fix it.**

Your CI is red. The log is 4,000 lines. Somewhere in there is the one line that actually mattered. BuildRx finds it: it scans the log against 68 known failure signatures, scores them so the real failure wins over the noise, and hands you a plain-English cause plus a fix checklist.

**→ Live demo: [dukotah.github.io/buildrx](https://dukotah.github.io/buildrx/)**

No login. No upload. No LLM. No API key. It all runs in your browser — nothing leaves the page.

---

## Features

- **68 failure signatures** across npm/yarn/pnpm, pip, Docker, out-of-memory, test runners (Jest, Vitest, pytest, RSpec, Go, Mocha, PHPUnit), TypeScript/ESLint, timeouts, disk space, missing secrets, git checkout/submodule/LFS, toolchain setup, and more.
- **Smart scoring, not first-match.** The real failure is usually the *last* thing that broke, so matches are position-weighted toward the end of the log. Known noise (`npm WARN`, deprecation notices, a bare `exit code 1`) is downweighted so it never masks the real cause.
- **Primary + secondaries.** BuildRx names the single most likely cause and lists other things it noticed, each linking to a stable reference anchor.
- **Focused excerpt.** It extracts the handful of log lines around the match and highlights the exact hit, so you see the evidence, not the haystack.
- **Handles huge logs.** 5 MB logs scan in well under two seconds without freezing the tab (chunked, position-indexed scanning).
- **Honest empty state.** If nothing matches, it says so and gives you manual triage tips — it never invents a diagnosis.
- **Copy-ready Markdown report** to paste straight into a PR or an incident thread.
- **A browsable rule reference** with a deep link per signature — the same JSON that powers the tool.

## How it works

1. **Scan.** Every rule's regex signatures are run over the log, recording where each one matches.
2. **Score.** Each match is weighted by its position (later = more likely the real failure), the rule's intrinsic confidence, and a small severity nudge. Noise rules are multiplied down so they can't win.
3. **Diagnose.** The top-scoring rule becomes the primary cause; the rest become secondary findings. BuildRx pairs the match with a plain-English explanation, a concrete fix checklist, and a focused log excerpt.
4. **Stay honest.** No match means no match — you get triage tips, not a hallucinated answer.

The entire core (`src/rules.js`, `src/analyze.js`, `src/format.js`) is pure, dependency-free ES modules with no DOM access. The page imports them; so do the tests. The rule set is a single JSON file: [`data/rules.json`](data/rules.json).

## Comparison

BuildRx is deliberately the *paste-and-look* tool, not a CI plugin or an AI service.

| | **BuildRx** | GitHub Actions log view | AI chat (paste log) | Datadog CI / commercial observability |
| --- | --- | --- | --- | --- |
| Setup | none — open a page | none | none | account + instrumentation |
| Runs offline / in-browser | yes | n/a | no (sends your log to a third party) | no |
| Deterministic result | yes | n/a | no | partly |
| Explains the cause + fix | yes | no (raw log only) | yes, but may hallucinate | yes |
| Cost | free, MIT | free | usage-priced | paid |
| Data leaves your machine | no | no | yes | yes |
| Auditable rule set | yes ([JSON](data/rules.json)) | n/a | no | no |

If you want a CI *gate*, use your CI's native annotations or a commercial tool. BuildRx is for the moment you're staring at a red log and want the answer now, without pasting proprietary build output into someone else's model.

## Rule reference

<!-- RULES:START -->

_68 failure signatures, grouped by category. Generated from [`data/rules.json`](data/rules.json) — do not edit by hand._

### build (19)

| Signature | Severity | Detects |
| --- | --- | --- |
| .NET / MSBuild build error | high | The .NET/MSBuild compiler reported errors. |
| Cannot find module (Node runtime) | high | Node couldn't resolve a module at runtime. |
| Cargo build error | high | The Rust compiler reported errors and cargo aborted. |
| CircleCI config validation error | high | CircleCI rejected .circleci/config.yml before running anything. |
| ESM/CJS interop error (ERR_REQUIRE_ESM) | high | A CommonJS `require()` tried to load an ES-module-only package (or vice versa). |
| GitHub Actions workflow YAML invalid | high | GitHub couldn't parse the workflow YAML, so the run never started properly. |
| Go build/compile error | high | The Go compiler failed. |
| Gradle build failure | high | Gradle failed a task. |
| kubectl / Helm deploy error | medium | A Kubernetes deploy step failed. |
| Maven build failure | high | Maven failed a goal. |
| Next.js build failure | high | `next build` failed — either a type/lint error ('Failed to compile'), or a runtime error while prerendering a page (a component threw during static generation). |
| Port already in use (EADDRINUSE) | medium | Something tried to bind a port that was already taken. |
| Process exited with code 1 | medium | A command exited non-zero (1) but didn't emit a signature we recognize more specifically. |
| Python ImportError / ModuleNotFoundError | high | Python couldn't import a module. |
| Segmentation fault / process crash | high | A native process crashed with a segmentation fault. |
| Unresolved merge conflict markers in source | high | Conflict markers (<<<<<<<, =======, >>>>>>>) were committed into a source file, so the compiler/parser choked on them. |
| Vite build error | high | Vite's Rollup-based build could not resolve an import or hit a transform error. |
| webpack build error | high | webpack failed to build the bundle. |
| YAML/JSON parse error in config | medium | A YAML or JSON file failed to parse. |

### dependencies (12)

| Signature | Severity | Detects |
| --- | --- | --- |
| Bundler (Ruby) install failure | high | `bundle install` failed — either a version conflict between gems, a frozen Gemfile.lock that doesn't match the Gemfile, or a gem that failed to build a native extension. |
| node-gyp native build failure | high | A dependency ships native C/C++ code and node-gyp failed to compile it. |
| npm 404 — package not found | high | npm asked the registry for a package that does not exist there. |
| npm ci without a lockfile | high | `npm ci` requires a committed package-lock.json (or npm-shrinkwrap.json) and refuses to run without one. |
| npm ENOENT — missing file or directory | medium | npm could not find a file it expected — most often package.json is missing because the working directory is wrong for a monorepo or the checkout landed in the wrong place. |
| npm ERESOLVE peer dependency conflict | high | npm found two packages that demand incompatible versions of a shared peer dependency and refused to guess. |
| npm integrity checksum mismatch | high | The tarball npm downloaded did not match the integrity hash in your lockfile. |
| npm warnings (informational) | low | These are npm warnings, not errors. |
| pip dependency resolution conflict | high | pip's resolver found two requirements that cannot both be satisfied. |
| pip: no matching distribution | high | pip could not find a version of a package matching your constraints for this Python version/platform. |
| pnpm frozen-lockfile mismatch | high | pnpm ran with a frozen lockfile (the CI default) but pnpm-lock.yaml is out of date with package.json, or is missing entirely. |
| yarn --frozen-lockfile / --immutable mismatch | high | package.json and yarn.lock disagree, and CI ran yarn with --frozen-lockfile / --immutable, which forbids changing the lockfile. |

### disk (1)

| Signature | Severity | Detects |
| --- | --- | --- |
| No space left on device | high | The runner ran out of disk. |

### docker (5)

| Signature | Severity | Detects |
| --- | --- | --- |
| Docker build: no space left on device | high | The runner's disk filled up while writing image layers. |
| Docker daemon not reachable | high | The Docker CLI could not reach the daemon. |
| Docker Hub pull rate limit | high | Docker Hub throttled anonymous image pulls from this runner's shared IP. |
| Dockerfile COPY: file not found | high | A COPY/ADD instruction referenced a path that is not in the build context, or it was excluded by .dockerignore. |
| exec format error (wrong architecture) | high | The binary or image was built for a different CPU architecture than the runner (e.g. |

### env (1)

| Signature | Severity | Detects |
| --- | --- | --- |
| Missing environment variable / secret | high | The build referenced an environment variable or secret that wasn't set. |

### git (3)

| Signature | Severity | Detects |
| --- | --- | --- |
| Git LFS checkout failure | medium | Git LFS failed while fetching large files — either the LFS bandwidth/storage quota is exhausted, git-lfs isn't installed on the runner, or the smudge filter errored. |
| Git shallow-clone / detached-HEAD failure | low | A git command needed history or a ref that the shallow CI checkout didn't fetch. |
| Git submodule fetch failure | medium | A git submodule couldn't be cloned. |

### lint (3)

| Signature | Severity | Detects |
| --- | --- | --- |
| ESLint errors | medium | ESLint reported errors and exited non-zero. |
| Prettier formatting check failed | low | Prettier ran in check mode and found unformatted files. |
| Ruff / flake8 lint errors | low | A Python linter (Ruff or flake8) flagged style/lint violations. |

### memory (2)

| Signature | Severity | Detects |
| --- | --- | --- |
| JavaScript heap out of memory | critical | V8 hit its heap ceiling and gave up. |
| Out of memory — killed (exit 137) | critical | Exit code 137 means the process was killed by the OS (SIGKILL), almost always the OOM killer reclaiming memory. |

### network (3)

| Signature | Severity | Detects |
| --- | --- | --- |
| Artifact upload/download failure | low | The actions/upload-artifact or download-artifact step failed. |
| Network error / connection reset during download | medium | A network request failed mid-flight — DNS lookup failed, the connection reset, or a download timed out. |
| TLS/SSL certificate error | medium | A TLS handshake failed certificate verification. |

### permissions (1)

| Signature | Severity | Detects |
| --- | --- | --- |
| Permission denied | medium | A command couldn't run because of filesystem permissions — most often a script that isn't executable, or writing to a directory the CI user doesn't own. |

### tests (10)

| Signature | Severity | Detects |
| --- | --- | --- |
| Assertion failed | medium | An assertion failed somewhere but without a framework banner we recognize. |
| Coverage threshold not met | low | All tests passed, but code coverage fell below the configured threshold, which is a hard failure. |
| go test failures | high | `go test` reported failing tests. |
| Jest test suite failed | high | Jest reported failing tests. |
| Mocha test failures | high | Mocha reported failing tests (the 'N failing' summary is non-zero). |
| PHPUnit failures | high | PHPUnit reported failing tests. |
| pytest failures | high | pytest reported failing tests. |
| RSpec examples failed | high | RSpec reported failing examples. |
| Test exceeded timeout (async never resolved) | medium | A test hit its per-test timeout because an async operation never resolved. |
| Vitest test failure | high | Vitest reported failing test files. |

### timeout (2)

| Signature | Severity | Detects |
| --- | --- | --- |
| Job timed out | high | The job (or a step) ran past its time limit and CI cancelled it. |
| No output received — timeout | high | CircleCI/Jenkins-style 'no output' timeout: a step produced no logs for too long and was killed. |

### toolchain (5)

| Signature | Severity | Detects |
| --- | --- | --- |
| command not found | medium | The shell tried to run a program that isn't on PATH. |
| Deprecation warnings (informational) | low | Deprecation warnings are informational and almost never the failure. |
| Playwright/Puppeteer browser not installed | high | Playwright/Puppeteer couldn't find its browser binary or a system library it needs. |
| setup-node: version not found | medium | actions/setup-node couldn't resolve the Node version you asked for. |
| setup-python: version not found | medium | actions/setup-python couldn't find the requested Python version. |

### typecheck (1)

| Signature | Severity | Detects |
| --- | --- | --- |
| TypeScript compile error | high | `tsc` found type errors and failed the build. |

<!-- RULES:END -->

## Local development

No build step and no runtime dependencies.

```bash
git clone https://github.com/Dukotah/buildrx.git
cd buildrx

# run the test suite (Node's built-in runner, Node 20+)
node --test

# serve the static site locally
npm run serve      # or: python3 -m http.server
```

Regenerate the rule-index table in this README after editing `data/rules.json`:

```bash
npm run gen:readme      # rewrite the table
npm run check:readme    # CI-style check that it's current
```

### Contributing a rule

Add an object to `data/rules.json` with `id`, `title`, `category`, `severity`, `confidence`, `ciSystems`, `matchers` (regex source strings), `plainEnglish`, `fix` (steps), and `docsUrl`. The test suite validates the shape, checks id uniqueness, and compiles every matcher. Add a fixture under `test/fixtures/` and an expectation in `test/fixtures.test.mjs` so your signature stays diagnosed. Then run `npm run gen:readme`.

## Limitations (honest)

- **Heuristic, not magic.** BuildRx matches known patterns. A novel or heavily customized failure may not match — it will tell you so rather than guess.
- **The "primary" is a best guess.** Position-weighting is a strong heuristic, not a proof. Skim the secondaries; occasionally the real cause is one of them.
- **English-language, text logs.** Signatures are tuned for the English messages the common toolchains emit. It won't parse a binary or a screenshot.
- **No live CI integration.** It analyzes text you paste. It does not connect to your CI provider, and by design it never sends your log anywhere.
- **Coverage is broad, not exhaustive.** 68 signatures cover the failures most teams hit most often; niche ecosystems are thinner. PRs welcome.

## License

MIT © 2026 Dukotah

---

MIT · Built in the open · Part of the [Dukotah toolkit](https://github.com/Dukotah)
