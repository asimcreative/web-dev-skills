---
name: test-playwright-e2e
description: Writes and maintains Playwright end-to-end tests that stay stable, with user-facing locators, web-first assertions, a login set up once, isolated test data, mocked third parties and traces for failures. Use when the user wants browser tests for a Laravel, WordPress, Shopify or JavaScript app, tests break after small UI changes, tests time out in CI, or the suite is too slow. For randomly failing tests in any tool, see test-flaky-fix.
license: MIT
---

# Stable Playwright end-to-end tests

Browser tests become a burden when they test too much, find elements by CSS structure, share one account, or wait with sleeps. Keep the suite small, test what a user would notice, and make every test own its data.

## 1. Decide what deserves a browser test

Only the journeys that would cost money or trust if broken, and that cannot be covered lower: sign up and login, checkout with payment in test mode, the main form of the product, a permission boundary. Rules and calculations belong in unit or feature tests. Ten reliable journeys beat two hundred brittle ones.

Check the installed version with `npx playwright --version` and read the release notes for anything newer than what you know. Features below are marked with the version that added them. Playwright currently supports Node.js 22, 24 and 26.

## 2. Configuration

```js
import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: process.env.CI ? 2 : undefined,
  globalTimeout: 30 * 60 * 1000,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: process.env.BASE_URL ?? 'http://127.0.0.1:8000',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    timezoneId: 'Asia/Karachi',
    locale: 'en-PK',
  },
  projects: [
    { name: 'setup', testMatch: /.*\.setup\.js/ },
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'], storageState: 'playwright/.auth/user.json' },
      dependencies: ['setup'],
    },
  ],
  webServer: {
    command: 'php artisan serve --port=8000',
    url: 'http://127.0.0.1:8000/up',
    reuseExistingServer: !process.env.CI,
  },
});
```

- `forbidOnly` stops a forgotten `test.only` from making CI run one test and pass.
- One retry in CI is fine **if** flaky results are read; the report lists them separately. Never rely on retries to pass.
- `timezoneId` and `locale` remove a whole class of date and number failures.
- Add `playwright/.auth` to `.gitignore`. The file holds a real session.

## 3. Log in once

```js
import { test as setup, expect } from '@playwright/test';

setup('log in', async ({ page }) => {
  await page.goto('/login');
  await page.getByLabel('Email').fill(process.env.E2E_EMAIL);
  await page.getByLabel('Password').fill(process.env.E2E_PASSWORD);
  await page.getByRole('button', { name: 'Log in' }).click();
  await expect(page.getByRole('link', { name: 'Dashboard' })).toBeVisible();
  await page.context().storageState({ path: 'playwright/.auth/user.json' });
});
```

Tests that change shared account data (profile, settings, cart) need one account per worker, created by a fixture, or they collide in parallel. Test the login form itself in one separate test with a fresh context.

## 4. Locators and assertions

Find elements the way a user does, in this order of preference: `getByRole` with a name, `getByLabel`, `getByText`, then `getByTestId` for things without visible text. Avoid CSS chains and XPath tied to layout.

```js
test('customer can apply a coupon', async ({ page, request }) => {
  const cart = await request.post('/test-api/carts', { data: { items: [{ sku: 'TSHIRT-M', qty: 2 }] } });
  const { id } = await cart.json();

  await page.goto(`/cart/${id}`);
  await page.getByLabel('Coupon code').fill('EID10');
  await page.getByRole('button', { name: 'Apply' }).click();

  await expect(page.getByRole('status')).toHaveText('Coupon applied');
  await expect(page.getByTestId('cart-total')).toHaveText('Rs 2,700');
});
```

- **Web-first assertions** (`await expect(locator).toHaveText()`) retry until the timeout. `expect(await locator.textContent())` checks once and is flaky.
- **No `waitForTimeout`.** The docs themselves discourage it. Wait for the visible result.
- **No `networkidle`.** Analytics and long polling keep the network busy or not, at random.
- **Strictness helps.** If a locator matches two elements the action fails; narrow it with `filter`, or with `within()` from 1.64.
- With `locateOnlyVisible` (1.66) or `locator.visible()` (1.63), hidden duplicates such as a mobile and a desktop menu stop matching.

## 5. Test data

Create data through an API or a test-only endpoint, not by clicking through setup screens. Clicking is slow and turns every setup screen into a dependency of every test.

A test-only endpoint must not exist in production: register its routes only when the environment is `testing` or `local`, and check that in a test of its own. Give generated records unique values per test, for example with `test.info().testId`, so parallel runs never meet. Do not depend on data left by another test.

## 6. Third parties and time

- Mock what you do not own and do not test: maps, chat widgets, analytics, payment provider scripts in non-payment tests. `await page.route('**/maps.googleapis.com/**', (r) => r.abort());`
- For payment journeys, use the provider's test mode in a few tests, and accept that they are slower.
- Control time with `page.clock`: `setFixedTime` for "today" and `install` plus `runFor` for timers such as session expiry or OTP countdowns.

## 7. Running in CI

Install browsers with `npx playwright install --with-deps chromium`, or use the official Docker image of the same version. Upload `playwright-report/` and `test-results/` with `if: ${{ !cancelled() }}`, so the traces exist when it fails. Open a trace with `npx playwright show-trace`; it shows each action, the DOM, the network and the console.

For a long suite, split it across machines with `--shard=1/4` and merge the blob reports. Tests that touch one global resource can declare a `lock` (1.63) instead of making the whole file serial.

## 8. Prove the test is worth keeping

Break the feature on purpose (wrong total, hidden button) and watch the test fail with a clear message. Run the new tests with `--repeat-each=20` in parallel before merging. A new test that fails once in twenty runs is flaky now and will be ignored later.

## Report

List the journeys covered and why, the run time, the result of the repeat run, which third parties are mocked, how test data is created and cleaned, and what remains manual. Tests against production, real payments or real customer accounts need the user's approval.
