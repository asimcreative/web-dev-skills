---
name: javascript-async-errors
description: Finds and fixes promise bugs in browser and Node code, such as swallowed errors, race conditions, missing await, work that cannot be cancelled and unhandled rejections. Use when you see "Uncaught (in promise)", when Node exits with an unhandled rejection, when old search results replace new ones, when a spinner never stops, when forEach ignores await, or when a timeout does not stop the request.
license: MIT
---

# Async errors in JavaScript

Async bugs hide because the failure happens after the function that caused it has returned. For every async call, know three things: who awaits it, who handles its error, and what happens if its result arrives late.

## 1. Find the suspicious places

```bash
grep -rnE "forEach\(\s*async|new Promise\(\s*async|\.catch\(\(\) *=> *\{? *\}?\)|catch *(\([a-z_]+\))? *\{ *\}" src
```

If the project uses TypeScript, turn on `@typescript-eslint/no-floating-promises` and `no-misused-promises`. They find more than any search, because they know which calls return promises.

## 2. Match the pattern

| Code | What really happens | Fix |
| --- | --- | --- |
| `items.forEach(async ...)` | Nobody waits, errors are unhandled | `for...of` for order, a limited pool for speed |
| `try { return load(); } catch {}` | The rejection escapes the `catch` | `return await load()` inside `try` |
| `const a = f(); const b = g(); await a; await b;` | If `b` fails while `a` is pending, it is an unhandled rejection. Node exits by default | `await Promise.all([f(), g()])` |
| `Promise.all([...])` | Rejects on the first error. The others keep running | Pass one abort signal to all, or use `allSettled` |
| `Promise.race([work(), timeout()])` | The loser still runs and still writes | Abort the work, do not only stop waiting |
| `new Promise(async (resolve) => ...)` | A throw inside never rejects | Drop the wrapper, or call `reject` |
| `setTimeout(() => { throw e })` | No surrounding `catch` can see it | Handle inside the callback |
| `button.onclick = async () => ...` | The browser ignores the returned promise | `try/catch` in the handler, show the error |
| `if (isValid(x))` where `isValid` is async | A promise is always truthy | `await` it |

## 3. Late results: let the last request win

A slow first response can arrive after a fast second one. Debouncing makes this rarer, it does not remove it. Abort the previous request and check again before touching the page:

```js
let active;

async function search(term, render) {
  active?.abort();
  const controller = (active = new AbortController());
  try {
    const res = await fetch(`/search?q=${encodeURIComponent(term)}`, { signal: controller.signal });
    if (!res.ok) throw new Error(`Search failed with ${res.status}`);
    const items = await res.json();
    if (controller === active) render(items);
  } catch (error) {
    if (!controller.signal.aborted) throw error;
  } finally {
    if (controller === active) active = undefined;
  }
}
```

The check `controller === active` matters when any step ignores the signal. Aborting in the browser does not undo work on the server, so never use "last wins" for payments or saves. For saves, block a second submit or queue it.

## 4. Timeouts

`fetch` has no total timeout of its own. Combine the caller's signal with a time limit:

```js
const load = (url, signal) =>
  fetch(url, { signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(8000)]) : AbortSignal.timeout(8000) });
```

- A timeout rejects with `TimeoutError`. A manual abort rejects with `AbortError`. Show a message for the first and stay silent for the second.
- The signal also covers reading the body, so keep it alive until `res.json()` ends. Clearing your own timer after the headers leaves a hanging body.
- `abort(reason)` with a custom reason rejects with that reason, so check `signal.aborted` rather than only `error.name`.

## 5. Many items at once

`Promise.all(items.map(fetchOne))` with 5,000 items opens everything together. Use a small pool and keep each result:

```js
async function mapLimit(items, limit, worker) {
  const results = new Array(items.length);
  let next = 0;
  async function run() {
    while (next < items.length) {
      const i = next++;
      try {
        results[i] = { ok: true, value: await worker(items[i], i) };
      } catch (error) {
        results[i] = { ok: false, error };
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, run));
  return results;
}
```

Report failed items by name. "3 of 50 failed" without a list cannot be acted on.

## 6. Handle errors at the right level

- Catch where you can do something: retry, show a message, use a fallback. Elsewhere let it rise.
- When rethrowing, keep the cause: `throw new Error('Could not load cart', { cause: error })`.
- Put cleanup in `finally`: hide the spinner, enable the button. Do not `return` from `finally`, it discards the error.
- Do not swallow `AbortError` together with real errors. Check for it by name and rethrow the rest.
- Add one global net that reports, not one that fixes. In the browser listen to `error` and `unhandledrejection`. In Node, log the error and exit. The process is in an unknown state, so do not keep serving because a handler exists.
- Node streams and event emitters report through an `error` event, not through your `try`. Use `pipeline` from `node:stream/promises`.

## 7. Prove it

Test the bad order on purpose: make the first call slow and the second fast, make one of two calls reject, and abort halfway. With Node, run the test file with a rejecting call and confirm the process does not print an unhandled rejection. In a browser, repeat the action quickly with network throttling on.

## Report

List each bug as file and line, what the user could see, and the fix. Name calls that you left without cancellation and why. Say which operations are not safe to repeat, such as a payment, and what protects them.
