---
name: react-testing
description: Writes React component tests with Testing Library that find elements by role and label, drive them with user-event, mock the network at the edge with MSW and stay stable in CI. Use when tests break on every refactor, when "not wrapped in act(...)" warnings appear, when a test passes alone but fails in the suite, when timers or dates make tests flaky, when getByTestId is everywhere, or when deciding what to unit test versus end-to-end test in Next.js.
license: MIT
---

# Component tests by role and behavior

Tests that read component state, mock child components and select by class names break whenever the code is tidied, and still miss the bug a user hits. Test what the user sees and does, with the network as the only thing replaced.

## 1. Learn the setup first

- Runner and environment: Vitest or Jest, with `jsdom` or `happy-dom`. Check the versions, because matcher setup files and fake timer APIs differ between majors.
- `@testing-library/jest-dom` gives `toBeInTheDocument`, `toHaveAccessibleName` and similar. Its setup import differs by runner: `@testing-library/jest-dom/vitest` for Vitest. Version 8 needs Vitest 5 or later.
- Existing helpers: a custom `render` with providers, MSW handlers, test data builders. Reuse them.

## 2. Decide what kind of test

| Behavior | Test type |
|---|---|
| A component's output for given props and clicks | Component test in jsdom |
| A hook with real logic | Test it through a small component that uses it |
| Pure functions: reducers, formatting, validation | Plain unit tests |
| Async Server Components, routing, cookies, real browser layout, scrolling, focus across pages | End-to-end test in a real browser (Playwright) |
| Server Actions and API handlers | Call them directly in Node tests, plus one end-to-end path |

jsdom has no layout: sizes are zero, nothing scrolls, and CSS from files is not applied. `IntersectionObserver`, `ResizeObserver` and `matchMedia` are missing. Stub them, or move the test to a browser.

## 3. A test

```jsx
import { afterAll, afterEach, beforeAll, expect, test } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { ProfileForm } from './ProfileForm';

const server = setupServer(
  http.post('/api/profile', () => HttpResponse.json({ ok: true })),
);
beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

test('shows the server error next to the field and keeps the input', async () => {
  server.use(
    http.post('/api/profile', () => HttpResponse.json(
      { errors: { email: ['This email is already used.'] } },
      { status: 422 },
    )),
  );
  const user = userEvent.setup();
  render(<ProfileForm initialValues={{ name: 'Ann', email: '' }} />);

  await user.type(screen.getByRole('textbox', { name: 'Email' }), 'ann@example.com');
  await user.click(screen.getByRole('button', { name: 'Save' }));

  const email = await screen.findByRole('textbox', { name: 'Email' });
  expect(email).toHaveAccessibleDescription('This email is already used.');
  expect(email).toHaveValue('ann@example.com');
  expect(screen.getByRole('status')).toHaveTextContent('Please fix the marked fields.');
});
```

- `onUnhandledRequest: 'error'` turns a forgotten mock into a clear failure instead of a real network call.
- `server.use` inside a test adds a handler for that test only; `resetHandlers` removes it.
- The test also checks accessibility for free: if the label or the `aria-describedby` link is missing, the role query or the description check fails.

## 4. Query and interaction rules

- Prefer, in order: `getByRole` with `name`, `getByLabelText`, `getByText`, then `getByTestId` as the last choice. If a role query cannot find an element, the page may be inaccessible; fix the markup, not the test.
- `getBy` throws if missing, `queryBy` returns `null` and is only for checking absence, `findBy` waits for something to appear.
- Call `userEvent.setup()` before `render`, and `await` every user action. `fireEvent` skips focus, typing and pointer events that real users trigger.
- "not wrapped in act(...)" means an update happened after the test stopped waiting. Do not wrap things in `act` by hand: `await` the visible result with `findBy` or `waitFor`.
- Inside `waitFor`, put one assertion and no actions. It runs the callback many times.

## 5. Stable tests

- **Shared state** between tests causes "passes alone, fails in suite": a module-level query client, store, MSW handler, `localStorage`, or a mocked module. Create clients per test (with retries off) and clear storage in `afterEach`.
- **Timers**: with fake timers, tell user-event how to advance them: `userEvent.setup({ advanceTimers: vi.advanceTimersByTime })`, or typing hangs.
- **Dates**: set the clock with `vi.setSystemTime(new Date('2026-03-01T10:00:00Z'))`, and pin the time zone with `TZ=UTC` in the test script.
- **Order**: run the suite once in random order (`--sequence.shuffle` in Vitest, `--randomize` in Jest) to reveal hidden dependencies.
- **Snapshots** of large trees fail on every markup change and get updated without reading. Assert the few things that matter instead.

## 6. What not to test

- Internal state values, hook call counts, or whether `useEffect` ran.
- Library behavior, such as that the router changes the URL.
- Every style variant. One rendering check plus visual tests, if the project has them, is enough.

## 7. Prove it

Run the new tests, then break the component on purpose (remove the error message, change the button label) and see each test fail for the right reason. Run the full suite twice and once in random order. Report the run time if it grew noticeably.

## 8. Report back

List the behaviors covered, what is left for end-to-end tests and why, and any accessibility problem the role queries exposed. Tests must never call real payment, email or production APIs; ask the user before adding any test that needs real credentials.
