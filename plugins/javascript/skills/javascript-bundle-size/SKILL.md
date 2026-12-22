---
name: javascript-bundle-size
description: Measures what JavaScript and CSS a page really downloads, finds the largest avoidable parts and removes them with before and after numbers. Use when a build warns that chunks are larger than 500 kB, when Lighthouse reports "Reduce unused JavaScript", when a package makes the bundle jump, when tree shaking does not work, or when choosing what to lazy load. For enforcing limits in CI use performance-budget.
license: MIT
---

# JavaScript bundle size

Total size of the build folder is the wrong number. What matters is what one visitor downloads and runs to use one page. Measure per route, change the largest cause, measure again.

## 1. Measure three numbers

1. **Compressed size of all output files.** Copy [scripts/bundle-size.mjs](scripts/bundle-size.mjs) into the project and run it on the build folder:

```bash
node bundle-size.mjs dist
node bundle-size.mjs dist --max-gzip 180
```

   The second form exits with 1 when the sum of all JS and CSS is above 180 kB gzip.

2. **Transfer per page.** In the Network panel, disable the cache, filter JS, load the page and note the total. Do it for the landing page and the heaviest page.
3. **Unused share.** In the Coverage panel, reload and see how much of each file ran. High unused code in a shared chunk means it is loaded in the wrong place.

Compressed size drives download time. Uncompressed size drives parse and run time on cheap phones, so report both.

## 2. See what is inside

| Build tool | Report |
| --- | --- |
| Next.js 16.5 and later | `npx next build --analyze`, or `npx next analyze` in 16.4. Check `next --help` for older versions |
| Vite or Rollup | `rollup-plugin-visualizer` in the config, with `gzipSize: true` |
| webpack | `webpack-bundle-analyzer`, or `--json` stats |
| esbuild | `--metafile=meta.json`, then `--analyze` |
| Anything with source maps | `npx source-map-explorer 'dist/**/*.js'` |

Ask of each large block: who imports it, and does this page need it at start? `npm ls <package>` shows duplicates and `npm explain <package>` shows who asked for it.

## 3. Fix in this order

1. **Remove.** Dead features, unused locales, old polyfills, a library used for one function. A browser API may now do the job: `Intl` for dates and numbers, `structuredClone`, `URLSearchParams`, `<dialog>`.
2. **Deduplicate.** Two versions of one package, or its CommonJS and ES builds together. Align versions, then rebuild the lock file.
3. **Move it off the page.** Work that can run on the server, such as markdown, syntax highlighting and date formatting, should ship HTML.
4. **Load later.** Split by route first. Then split heavy parts that need an action: editor, chart, map, PDF, video player.
5. **Replace** with a smaller package, only after checking features and maintenance.

```js
const button = document.querySelector('#export');
const loadPdf = () => import('./pdf-export.js');

button.addEventListener('pointerenter', loadPdf, { once: true });
button.addEventListener('click', async () => {
  button.disabled = true;
  try {
    const { exportPdf } = await loadPdf();
    await exportPdf();
  } catch {
    document.querySelector('#export-status').textContent = 'Export could not load. Check your connection and try again.';
  } finally {
    button.disabled = false;
  }
});
```

Always handle a failed `import()`. After a deploy the old chunk may be gone. Never lazy load what is visible first, because it makes the largest paint later.

## 4. Why tree shaking fails

- **The package is CommonJS.** Use its ES build or a submodule, for example `lodash-es` or `lodash/debounce`.
- **A barrel file** (`index.js` that re-exports everything) contains a module with side effects. Import from the file directly.
- **`"sideEffects"` is missing** in your own package.json. Add `false` only if no module changes globals on import, and list exceptions such as `["*.css", "./src/polyfills.js"]`. A wrong `false` silently drops CSS.
- **`import * as x`** followed by `x[name]` keeps every export.
- **Babel or TypeScript turns modules into CommonJS** before the bundler runs. Keep `module` as `esnext` or `preserve`.
- **Class static blocks and top-level calls** count as side effects unless marked `/* @__PURE__ */`.

## 5. Other common waste

- A browser target that is too old adds helpers and polyfills to everyone. Set it from the user's real analytics.
- JSON files imported whole. Import only the needed part, or fetch it.
- Images or fonts inlined as base64 into JS or CSS above a few kB.
- In React Server Components, a `'use client'` line high in the tree pulls every import below it into the browser.
- Splitting into dozens of tiny chunks. Each has a cost and compresses worse. Aim for few, meaningful splits.
- Tag managers and chat widgets are often larger than the app. They are not in your bundle report, so mention them.

## 6. Prove it

Compare the same route, same build mode and same compression. Then use the feature you split: first click, slow network, and offline failure. Check that styles did not vanish after a `sideEffects` change. Run the tests against the production build, because minification can expose code that depends on function names.

## Report

| Route | JS gzip before | After | Main change |
| --- | --- | --- | --- |

Add the analyzer evidence for the biggest item, what is now loaded later and what the user sees while it loads, and the next largest item with its estimated gain. Do not promise a speed score from a size number. Ask before removing a feature or replacing a library that the user chose.
