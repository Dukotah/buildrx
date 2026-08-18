/**
 * Built-in example logs, loadable in one click. Pure data module.
 * Each is a trimmed but realistic CI log that trips a specific rule family,
 * so the demo lands immediately.
 */

export const EXAMPLES = [
  {
    id: 'npm-eresolve',
    name: 'npm peer-dep conflict',
    note: 'GitHub Actions · ERESOLVE',
    ci: 'github-actions',
    log: `Run npm ci
npm warn deprecated inflight@1.0.6: This module is not supported
npm warn deprecated rimraf@3.0.2: Rimraf versions prior to v4 are no longer supported
npm error code ERESOLVE
npm error ERESOLVE unable to resolve dependency tree
npm error
npm error While resolving: my-app@1.0.0
npm error Found: react@18.3.1
npm error node_modules/react
npm error   react@"^18.2.0" from the root project
npm error
npm error Could not resolve dependency:
npm error peer react@"^17.0.0" from react-legacy-widget@2.4.0
npm error node_modules/react-legacy-widget
npm error   react-legacy-widget@"^2.4.0" from the root project
npm error
npm error Fix the upstream dependency conflict, or retry
npm error this command with --force or --legacy-peer-deps
npm error
npm error A complete log of this run can be found in: /home/runner/.npm/_logs/2026-08-17T09_14_22_101Z-debug-0.log
Error: Process completed with exit code 1.`,
  },
  {
    id: 'oom',
    name: 'Out of memory (heap)',
    note: 'GitHub Actions · JS heap OOM',
    ci: 'github-actions',
    log: `Run npm run build
> my-app@1.0.0 build
> next build

  ▲ Next.js 15.1.0
   Creating an optimized production build ...

<--- Last few GCs --->

[1843:0x5f8e2a0]    41022 ms: Mark-compact 2043.1 (2077.9) -> 2042.3 (2078.4) MB, 1204.7 / 0.0 ms  (average mu = 0.104, current mu = 0.041) allocation failure; scavenge might not succeed

<--- JS stacktrace --->

FATAL ERROR: Reached heap limit Allocation failed - JavaScript heap out of memory
 1: 0xb8a0e0 node::Abort() [node]
 2: 0xa7234b node::OnFatalError(char const*, char const*) [node]
 3: 0xd4f5b0 v8::Utils::ReportOOMFailure(v8::internal::Isolate*, char const*, bool) [node]
Aborted (core dumped)
Error: Process completed with exit code 134.`,
  },
  {
    id: 'docker-copy',
    name: 'Docker COPY missing file',
    note: 'GitHub Actions · buildx',
    ci: 'github-actions',
    log: `Run docker build -t my-app:ci .
#1 [internal] load build definition from Dockerfile
#1 transferring dockerfile: 512B done
#1 DONE 0.0s

#2 [internal] load .dockerignore
#2 transferring context: 64B done
#2 DONE 0.0s

#5 [2/6] COPY package.json package-lock.json ./
#5 DONE 0.1s

#6 [3/6] COPY dist ./dist
#6 ERROR: failed to calculate checksum of ref: "/dist": not found
------
 > [3/6] COPY dist ./dist:
------
Dockerfile:8
--------------------
   6 |     COPY package.json package-lock.json ./
   7 |     RUN npm ci --omit=dev
   8 | >>> COPY dist ./dist
   9 |     EXPOSE 3000
--------------------
ERROR: COPY failed: file not found in build context or excluded by .dockerignore: stat dist: file does not exist
Error: buildx failed with: ERROR: failed to solve: failed to compute cache key: "/dist" not found: not found
Error: Process completed with exit code 1.`,
  },
  {
    id: 'jest-fail',
    name: 'Jest test failure',
    note: 'GitHub Actions · Jest',
    ci: 'github-actions',
    log: `Run npm test
> my-app@1.0.0 test
> jest --ci

PASS src/utils/date.test.ts
PASS src/utils/string.test.ts
FAIL src/cart/total.test.ts
  ● Cart › applies a percentage discount correctly

    expect(received).toBe(expected) // Object.is equality

    Expected: 90
    Received: 100

      23 |     cart.addItem({ price: 100, qty: 1 });
      24 |     cart.applyDiscount(0.1);
    > 25 |     expect(cart.total()).toBe(90);
         |                          ^
      26 |   });

      at Object.<anonymous> (src/cart/total.test.ts:25:26)

Test Suites: 1 failed, 2 passed, 3 total
Tests:       1 failed, 12 passed, 13 total
Snapshots:   0 total
Time:        4.812 s
Error: Process completed with exit code 1.`,
  },
  {
    id: 'tsc',
    name: 'TypeScript type errors',
    note: 'GitHub Actions · tsc --noEmit',
    ci: 'github-actions',
    log: `Run npm run typecheck
> my-app@1.0.0 typecheck
> tsc --noEmit

src/api/user.ts(42,7): error TS2322: Type 'string | undefined' is not assignable to type 'string'.
  Type 'undefined' is not assignable to type 'string'.
src/api/user.ts(58,12): error TS2551: Property 'usrename' does not exist on type 'User'. Did you mean 'username'?
src/hooks/useCart.ts(19,3): error TS2769: No overload matches this call.

Found 3 errors in 2 files.

Errors  Files
     2  src/api/user.ts:42
     1  src/hooks/useCart.ts:19
Error: Process completed with exit code 2.`,
  },
  {
    id: 'circle-timeout',
    name: 'CircleCI no-output timeout',
    note: 'CircleCI · hung step',
    ci: 'circleci',
    log: `#!/bin/bash -eo pipefail
yarn test:e2e
yarn run v1.22.19
$ playwright test
Running 48 tests using 4 workers

  ✓  1 [chromium] › auth.spec.ts:5:1 › login (2.1s)
  ✓  2 [chromium] › cart.spec.ts:8:1 › add item (1.8s)
  ⠋  running checkout.spec.ts ...

Too long with no output (exceeded 10m0s): context deadline exceeded
Received cancel signal, terminating`,
  },
];

/**
 * Look up an example by id.
 * @param {string} id
 * @returns {object|undefined}
 */
export function getExample(id) {
  return EXAMPLES.find((e) => e.id === id);
}
