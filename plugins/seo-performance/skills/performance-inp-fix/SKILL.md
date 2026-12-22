---
name: performance-inp-fix
description: Finds the interactions that make Interaction to Next Paint slow and shortens them by splitting long tasks, yielding to the browser, deferring work after the paint and cutting third-party script cost. Use when Search Console reports "INP issue, longer than 200ms", clicks, taps or typing feel laggy, menus or filters respond late, or Lighthouse shows high Total Blocking Time. Unlike performance-lcp-fix, this is about responsiveness after load.
license: MIT
---

# Fix Interaction to Next Paint

INP is the slowest interaction of a visit (roughly, ignoring outliers on pages with many interactions), from input to the next frame painted. Good is 200 ms or less at the 75th percentile, poor is above 500 ms. Lab tools on a fast laptop rarely reproduce it, so teams "optimise" the wrong code. Find the real slow interaction from field data first.

## 1. Find which interaction is slow

Collect field data with the `web-vitals` attribution build:

```js
import { onINP } from 'web-vitals/attribution';

onINP(({ value, rating, attribution: a }) => {
  navigator.sendBeacon('/rum', JSON.stringify({
    metric: 'INP', value, rating, page: location.pathname,
    target: a.interactionTarget, type: a.interactionType,
    inputDelay: a.inputDelay, processing: a.processingDuration, presentation: a.presentationDelay,
    loadState: a.loadState,
    scripts: (a.longAnimationFrameEntries ?? []).flatMap((f) => f.scripts.map((s) => [s.sourceURL, s.invoker, Math.round(s.duration)])),
  }));
});
```

Long Animation Frame script data shows which file and function ran. It is available in Chromium browsers only; other browsers report INP without it. Group results by target and page; a handful of selectors usually account for most bad values.

## 2. Reproduce

In Chrome DevTools Performance panel, set CPU throttling (4x or more, or calibrate to a mid-range phone), record, and perform the interaction from the field data. Look at the interaction track and the main thread under it. Test also during page load, when `loadState` shows it happens: interactions while scripts are still starting are often the slow ones.

## 3. Match the slow phase to the fix

| Phase | Large when | Fix |
| --- | --- | --- |
| Input delay | Main thread busy with other work when the user acts | Break up long tasks from load, timers, third parties |
| Processing duration | Event handlers do too much | Do only the visible update first, defer the rest |
| Presentation delay | Large DOM, heavy style or layout, big re-renders | Smaller DOM, cheaper CSS, fewer nodes updated |

## 4. Split work and yield

Do the minimum that changes what the user sees, let the browser paint, then continue:

```js
function yieldToMain() {
  if (globalThis.scheduler?.yield) return globalThis.scheduler.yield();
  return new Promise((resolve) => setTimeout(resolve, 0));
}

button.addEventListener('click', async () => {
  button.setAttribute('aria-busy', 'true');
  panel.hidden = false;             // visible feedback first
  await yieldToMain();              // let the frame paint
  renderResults(await getResults());
  await yieldToMain();
  sendAnalytics('filter_applied');  // not urgent
});
```

`scheduler.yield()` keeps the task's place at the front of the queue; Safari does not have it yet, hence the fallback. In long loops, yield every 50 ms or so rather than every item.

## 5. Common causes and their fixes

- **Analytics and tag manager handlers on every click.** Send after yielding, or with `requestIdleCallback`, and remove tags nobody uses.
- **Re-rendering a whole list or app state on input.** In frameworks, narrow the state update, memoise list items, and virtualise long lists. Debounce search-as-you-type input before filtering.
- **Layout thrashing:** reading `offsetHeight` or `getBoundingClientRect` after writing styles inside a loop. Batch reads, then writes. Lighthouse 13 reports this as the forced reflow insight.
- **Huge DOM.** Thousands of nodes make every style recalculation slow. Paginate, virtualise, or use `content-visibility: auto` on offscreen sections.
- **Hydration on load.** Large client bundles make early interactions wait. Hydrate less, split code by route, load widgets on interaction.
- **Expensive CSS** such as large blurs, many shadows animated together, or very broad selectors on frequently changed elements.
- **Synchronous `localStorage` or large `JSON.parse`** in handlers. Move them out of the interaction or into a worker.
- **`alert`, `confirm` and sync XHR** block everything; replace them.

## 6. Use lab proxies with care

Total Blocking Time in Lighthouse correlates with input delay during load, but cannot see a slow handler. Lighthouse timespan mode or the DevTools interactions track can measure specific interactions. Write a scripted test for the worst interaction and record its duration before and after.

## 7. Prove it

Ship and compare field INP by target for the same pages over two to four weeks. CrUX uses 28 days of data. Report the 75th percentile per page group, not only the site average.

## Report

Name the slow interactions with selector, page and phase, the code or third party responsible, the changes made, lab durations before and after under the same throttling, and the date to recheck field data. Removing or delaying third-party tags affects marketing data; get the owner's approval first.
