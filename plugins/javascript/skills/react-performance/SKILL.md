---
name: react-performance
description: Finds why a React screen is slow with the profiler and performance tracks on a production build, then applies the cheapest fix, such as moving state down, splitting context, deferring work, virtualizing lists or enabling the React Compiler. Use when typing lags, when clicks feel delayed or INP is poor, when a list of thousands of rows stutters, when everything re-renders on each key press, or when someone wants to add useMemo and React.memo everywhere. For bundle download size use javascript-bundle-size.
license: MIT
---

# Slow renders, measured

Guessing at React performance produces a codebase full of `useMemo` that is just as slow. The usual causes are few: state placed too high, a context that changes too often, a huge list, or one expensive calculation. Measure, name the cause, fix that one thing, measure again.

## 1. Measure the right build

- Development builds are several times slower and Strict Mode renders twice. Measure a production build. For component names and timings in production, use the framework's profiling flag (in Next.js, `next build --profile`) or the `react-dom/profiling` entry point.
- Turn on 4x or 6x CPU slowdown in the browser Performance panel. The developer's laptop hides problems that users' phones show.
- Write down one concrete action and a number: "typing in the search box, 180 ms per key press" or "opening the filter panel, 900 ms long task".

## 2. Record

1. **React DevTools Profiler.** In its settings, turn on "Record why each component rendered while profiling". Record the slow action. Look at the flame chart for wide bars (slow components) and many bars (too many components rendering).
2. **Browser Performance panel.** React 19.2 and later add React tracks to the recording, showing scheduler priorities and component renders next to long tasks. Find the long task during the interaction and see whether React or other code fills it.
3. **Highlight updates** in React DevTools shows which parts of the page re-render while you use it.

If React time is small, the problem is elsewhere: layout, a heavy third-party script, a slow network request, or images. Fix that instead.

## 3. Pick the fix by cause

| What the profiler shows | Fix |
|---|---|
| Whole page re-renders on each key press | Move the state down into the component that uses it |
| A parent re-renders and so do its expensive children, which do not use the parent's state | Pass them as `children` from above, so they are created by a component that did not change |
| Every consumer of a context re-renders | Memoize the value; split often-changing values into their own context |
| One component is slow every time | `useMemo` the expensive calculation, or move it to the server or a worker |
| Thousands of rows rendered | Virtualize the list, or paginate |
| Typing is slow because results re-render | `useDeferredValue` for the results, or `startTransition` for the update |
| Many small components each re-render for nothing | The React Compiler, or `memo` with stable props |
| A component remounts every time | Fix unstable `key` values or components defined inside components |

## 4. Keep typing fast

```jsx
import { memo, useDeferredValue, useState } from 'react';

export function ProductSearch({ products }) {
  const [query, setQuery] = useState('');
  const deferredQuery = useDeferredValue(query);
  const stale = query !== deferredQuery;

  return (
    <>
      <input value={query} onChange={(event) => setQuery(event.target.value)} aria-label="Search products" />
      <div style={{ opacity: stale ? 0.6 : 1 }}>
        <Results products={products} query={deferredQuery} />
      </div>
    </>
  );
}

const Results = memo(function Results({ products, query }) {
  const needle = query.trim().toLowerCase();
  const matches = products.filter((product) => product.name.toLowerCase().includes(needle));
  return <ul>{matches.slice(0, 200).map((product) => <li key={product.id}>{product.name}</li>)}</ul>;
});
```

The input updates at once. `Results` renders with the old query first, and the new render can be interrupted by the next key press. Without `memo` on `Results`, the deferral gives nothing, because the urgent render would still render the list.

## 5. Memoization rules

- `memo` only helps if every prop keeps its identity. An inline object, array or arrow function as a prop defeats it each render.
- `useMemo` and `useCallback` cost a little on every render. Add them where the profiler shows a benefit or to keep a prop stable for a memoized child.
- The React Compiler memoizes components and hooks automatically, and its use is encouraged in current React docs. It skips code that breaks the Rules of React, so run the hooks lint rules first. React DevTools marks compiled components with a "Memo" badge. After enabling it, remove manual memoization only where measurements stay the same.
- Do not memoize to hide a bug. If an effect loops without `useCallback`, the effect is the problem.

## 6. Lists and heavy views

- Rendering 10,000 DOM rows is slow before React does anything. Virtualize with a library already in the project, and keep keyboard and screen reader access working: test with Tab and find-in-page, which only see rendered rows.
- CSS `content-visibility: auto` lets the browser skip off-screen sections without a library. Give such sections a size with `contain-intrinsic-size`.
- Hidden tabs and panels kept with `<Activity mode="hidden">` keep their state while their effects are cleaned up, which is cheaper than re-creating a heavy tree.
- Lazy-load heavy parts like editors and charts with `lazy()` and `<Suspense>`.

## 7. Prove it

Repeat the exact recording from step 1 on the same build and slowdown. Report the number before and after, and attach both profiles if the team keeps them. Check the field data too: INP in real-user monitoring or the browser's field reports shows whether real users gained.

## 8. Report back

Name the action, the cause found, the fix, and the measured change. Mention anything left slow that is outside React. Enabling the React Compiler for a whole app changes every component's runtime behavior slightly, so ask the user before turning it on beyond a trial folder.
