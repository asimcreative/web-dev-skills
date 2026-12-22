---
name: test-flaky-fix
description: Finds and removes the cause of tests that pass and fail at random in PHPUnit, Pest, Jest, Vitest or Playwright, instead of hiding them with retries and sleeps. Use when CI is red and a rerun turns it green, a test fails only in CI, only in parallel, only in a full run, or around midnight, or the team has started to ignore failures. Covers order dependence, time, async waits, shared data and external calls.
license: MIT
---

# Fix flaky tests

A flaky test is a test with a hidden input. Find that input and either control it or remove it. Retries and longer timeouts only hide it, and they train the team to ignore red builds, which is how real bugs ship.

## 1. Prove it is flaky and measure how often

Collect the failures first: CI history, the test name, the error message, the job and worker. Then run the single test many times locally.

```bash
for i in $(seq 1 50); do vendor/bin/phpunit --filter 'test_order_total' >/dev/null || echo "fail $i"; done
npx playwright test tests/checkout.spec.js --repeat-each=30 --workers=4
for i in $(seq 1 30); do npx vitest run src/cart.test.js >/dev/null || echo "fail $i"; done
```

If it never fails alone but fails in the full suite, the cause is another test. If it fails alone, the cause is inside it or its environment. Note the failure rate; you will need it to prove the fix.

## 2. Check the usual causes in this order

| Cause | Sign | Fix |
| --- | --- | --- |
| Test order | Fails only after a certain test | Find the polluting test (step 3), reset the state it leaves |
| Shared data | Unique constraint errors, unexpected counts, works on an empty database | Each test creates its own data and rolls back; no fixed IDs or emails |
| Time | Fails near midnight, month end, DST change, or on a slow machine | Freeze time; never compare `now()` with a value taken a moment earlier |
| Async waits | "element not found", "expected 3 received 2" in UI or queue tests | Wait for a condition, not for a duration |
| Random data | Fails for certain generated values | Seed the faker, or print the seed on failure |
| Parallel runs | Fails only with several workers | Separate database, files and ports per worker |
| External services | Timeouts, rate limits, changed responses | Fake HTTP in tests; test the real API in a separate contract check |
| Float and order | `0.30000000000000004`, arrays in a different order | Compare with a tolerance; sort or use order-independent assertions |
| Resources | Fails only on CI's smaller machines | Look at memory and CPU limits, real timeouts that are too short |

## 3. Find order dependence

Run in random order with a fixed seed, so a failing order can be replayed:

```bash
vendor/bin/phpunit --order-by=random
vendor/bin/phpunit --order-by=random --random-order-seed=1734870000
npx playwright test --shuffle
```

PHPUnit prints the seed it used. Playwright 1.64 and newer print the shuffle seed and accept it again after `--shuffle`. Once a seed fails, shrink the run: keep the failing test and halve the tests before it until one pair remains. That earlier test leaves state behind: a static property, a singleton, a changed config value, a file, an environment variable, a mocked clock not reset, or data outside a transaction.

Note for Pest: its `--retry` flag reruns previously failing tests first. It is not a retry for flaky tests and fixes nothing.

## 4. Fixes by stack

**PHP and Laravel**

- Use `RefreshDatabase` or transactions; do not share rows between tests. Data written by a queued job running in another connection is not rolled back.
- Reset static state in `tearDown`, or better, remove the static.
- `Carbon::setTestNow()` or `$this->travelTo()`; reset after the test.
- `Http::preventStrayRequests()` so a missing fake fails loudly instead of calling the internet.
- With `--parallel`, Laravel gives each process its own database. Files, caches on disk and fixed ports still collide.

**JavaScript unit tests**

- `await` every promise; a missing `await` makes an assertion run after the test ended.
- Restore mocks and fake timers in `afterEach`.
- Do not share module-level variables between tests.

**Browser tests**

- Replace `waitForTimeout` and fixed sleeps with web-first assertions such as `await expect(locator).toHaveText(...)`, which retry until a timeout.
- Wait for the result the user sees, not for network idle.
- Give each worker its own account and data; with Playwright 1.63 or newer, a test `lock` keeps tests that change one shared setting apart.
- Mock third-party scripts and APIs that the test does not own.
- Read the trace of a failed run before guessing.

## 5. Prove the fix

Run the test the same number of times as in step 1, plus the full suite in random order and in parallel. With a failure rate of 1 in 10, 50 clean runs make a remaining problem very unlikely; with 1 in 100, you need several hundred. Say the numbers in the report.

## 6. Policy for the rest

- Quarantine a flaky test only with an owner and a date, in a separate job that still runs and reports. A skipped test is deleted coverage.
- A retry in CI is acceptable only if retried tests are reported as flaky and someone reads that report. Playwright marks them as "flaky" in its summary.
- Never make a test pass by weakening its assertion or raising a timeout without knowing why it was slow.

## Report

For each test: the cause, the evidence (seed, polluting test, log line), the fix, and the failure rate before and after with the number of runs. List suspected flaky tests you did not fix. Disabling or deleting tests needs the user's approval.
