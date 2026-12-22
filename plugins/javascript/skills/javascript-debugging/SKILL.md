---
name: javascript-debugging
description: Reproduces, isolates and fixes JavaScript bugs in the browser with captured evidence instead of guesses. Use when a page throws "Cannot read properties of undefined", "Script error.", "is not a function" or a chunk load error, when a button does nothing, when it works on one browser, device or refresh only, or when a minified stack trace must be traced to source. For leaks use javascript-memory-leaks, for lost promise errors use javascript-async-errors.
license: MIT
---

# JavaScript debugging

Most wasted time comes from editing code before the failure has been seen. Get the exact error, the exact step and the exact build first. Then change one thing.

## 1. Collect the evidence

Ask for or capture:

- The URL, the steps, the browser and version, logged in or not, and how often it fails.
- The first error in the console, not the last. Later errors are often results of the first.
- Failed network requests, including a 200 that returned an HTML login page instead of JSON.
- Which build is running: file hash, deploy time, and whether a service worker or CDN serves an old one.

If you cannot open DevTools yourself, use the capture script. It needs Playwright in the project:

```bash
npx playwright install chromium
node capture-page.mjs http://localhost:3000/checkout
```

The script is [scripts/capture-page.mjs](scripts/capture-page.mjs). Copy it into the project so that `playwright` resolves. It prints uncaught errors, console warnings, failed requests and 4xx or 5xx responses in time order. Add the user's steps at the marked line.

## 2. Read the symptom

| Symptom | Check first |
| --- | --- |
| Works after a refresh, or only sometimes | A race: script order, a late response, an element that is not in the DOM yet |
| Works with DevTools open | Timing, "Disable cache" is on, or the viewport width changed |
| Works in a private window | An extension, stale storage, an old cookie or a service worker |
| `Script error.` with no line | The script is cross-origin. Add `crossorigin="anonymous"` to the tag and send `Access-Control-Allow-Origin` with the file |
| `x is not a function` from a library | Two copies or versions loaded, or a CommonJS default import that needs `.default` |
| `Unexpected token '<'` | HTML came back where JS or JSON was expected: a 404, a login redirect or an SPA fallback |
| Failed to fetch dynamically imported module | A deploy removed the old chunk while the tab was open |
| Handler runs twice | Setup code ran twice, or a component was mounted twice |
| Fails only on iPhone | A WebKit difference. Check the API's support, date parsing, autoplay and 100vh |
| Fails only in production | Minified names, a missing build-time variable, or a strict CSP. Look for CSP messages in the console |

## 3. Stop at the right place

Choose the tool that pauses at the cause, not at the crash:

- **Something changes the DOM or removes a node:** DOM breakpoint on the parent, "subtree modifications".
- **Unknown code handles a click:** Event Listener Breakpoints, then add libraries to the ignore list so you land in app code.
- **An error is swallowed by a `catch`:** turn on "Pause on caught exceptions".
- **A request has the wrong body:** XHR/fetch breakpoint on part of the URL, then walk up the call stack.
- **A value is overwritten:** wrap it for a moment and pause in the setter:

```js
let current = window.cart;
Object.defineProperty(window, 'cart', {
  configurable: true,
  get: () => current,
  set(next) { debugger; current = next; },
});
```

- **The bug vanishes when paused:** use logpoints. They do not change timing much and need no code edit.

`console.log(obj)` shows an object as it is when you expand it, not when it was logged. Log `structuredClone(obj)` or `JSON.stringify(obj)` when the value changes over time.

## 4. Map a minified stack

Use the `.map` file from the same build. Node can read it without packages:

```js
import { readFileSync } from 'node:fs';
import { SourceMap } from 'node:module';

const [mapFile, line, column] = process.argv.slice(2);
const map = new SourceMap(JSON.parse(readFileSync(mapFile, 'utf8')));
console.log(map.findOrigin(Number(line), Number(column)));
```

`findOrigin` takes the 1-based numbers printed in stack traces. An empty object means a wrong map or a wrong build. Do not upload private source maps to online decoders.

## 5. Isolate

1. Reproduce locally with the same data. Copy the failing API response into a fixture if the backend is involved.
2. Slow things down: throttle CPU and network. Many races become reliable at "Slow 4G" with 4x CPU.
3. Remove half: disable third-party tags, then half of the page scripts, until one part is left.
4. If it worked before, bisect commits instead of reading code.
5. Write one sentence: "When A happens before B, C is undefined because D." If you cannot, keep isolating.

## 6. Fix the cause

- Adding `?.` or `if (!el) return` hides a missing element. First ask why it is missing. Use the guard only if absence is a valid state.
- `setTimeout(fn, 0)` or a longer delay is not a fix for a race. Wait for the real event, promise or element.
- Search for the same pattern elsewhere. One wrong selector or date parse is rarely alone.
- For chunk load errors, keep old assets for a few releases and reload once on failure, with a guard against a reload loop.

## 7. Prove it

- Run the original steps at least ten times for a random bug, with throttling on.
- Add a test that fails without the fix.
- Check one other browser engine if the bug was browser specific.
- Remove `debugger`, logs and temporary setters.

## Report

Give the root cause in one sentence, the evidence (error, request or trace), the change, how it was proven, and other places with the same risk. If you could not reproduce it, say so, and offer logging that would catch the next case instead of a speculative fix.

Ask before testing on a live site with steps that place orders, send messages or change real data.
