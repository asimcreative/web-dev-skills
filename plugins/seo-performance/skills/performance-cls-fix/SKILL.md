---
name: performance-cls-fix
description: Finds the elements that move and why, then reserves their space or changes how they arrive so Cumulative Layout Shift stays low across the whole visit, not only at load. Use when Search Console reports "CLS issue, more than 0.1", content jumps while reading, buttons move under the finger, ads, cookie banners, embeds or fonts push the page, or the score differs between lab and field.
license: MIT
---

# Fix Cumulative Layout Shift

Lab tools measure the first few seconds without scrolling, so a page can score 0 in Lighthouse and fail in the field because of an ad that loads on scroll or a banner that pushes content after a delay. Good CLS is 0.1 or less at the 75th percentile, poor is above 0.25.

CLS is the largest burst of shifts during the visit: shifts less than 1 second apart are grouped, up to 5 seconds per group. Shifts within 500 ms after a click, tap or key press do not count, because the user expects a change then. Scrolling is not such an input.

## 1. Find what moves, from field data

```js
import { onCLS } from 'web-vitals/attribution';

onCLS(({ value, rating, attribution: a }) => {
  navigator.sendBeacon('/rum', JSON.stringify({
    metric: 'CLS', value, rating, page: location.pathname,
    target: a.largestShiftTarget, shift: a.largestShiftValue,
    when: a.largestShiftTime, loadState: a.loadState,
  }));
}, { reportAllChanges: false });
```

The Layout Instability API behind this is Chromium only; other browsers report nothing for CLS, so the field sample comes from Chromium users. That is also what CrUX measures.

In the lab: DevTools Performance panel shows a Layout shifts track and the culprits for each cluster; Lighthouse 13 has a layout shift culprits insight. Also enable "Layout Shift Regions" in DevTools rendering options and scroll the whole page slowly, on a throttled connection, at mobile width.

## 2. Causes and fixes

| Moves because of | Fix |
| --- | --- |
| Image or video without dimensions | Add `width` and `height` attributes, or `aspect-ratio` in CSS |
| Ad, embed or iframe slot | Reserve `min-height` for the most likely size per breakpoint; do not collapse an empty slot |
| Banner, notice or bar inserted at the top | Overlay it (fixed position), or reserve its space in the server HTML |
| Content loaded by script above existing content | Render on the server, reserve space, or insert below the viewport |
| Web font swap with different metrics | Matched fallback with `size-adjust` and metric overrides (see performance-font-loading) |
| Animation of `top`, `left`, `width`, `height`, `margin` | Animate `transform` and `opacity` instead |
| Lazy component or skeleton smaller than real content | Make the placeholder the same size |
| "Load more" or infinite scroll replacing content | Append below; keep scroll position |

Dimensions on images:

```html
<img src="/img/team.webp" width="1200" height="800" alt="Team at the workshop" style="width:100%;height:auto">
```

The browser takes the ratio from the attributes, so CSS can still make the image responsive. For `srcset` images, any candidate with the same ratio works.

For ad slots:

```css
.ad-slot { min-height: 250px; }
@media (min-width: 768px) { .ad-slot { min-height: 90px; } }
```

Reserving too little still shifts, reserving too much leaves a gap. Use the ad server's data on which size fills most often per breakpoint.

## 3. Shifts after load

These are the ones lab tests miss:

- Sticky headers that change height on scroll. Fix the height, or use `transform`.
- Accordions and "read more" opened by script on a timer rather than a click.
- Late personalisation or consent banners pushing content down.
- Carousels changing height per slide.
- Content inserted when a lazy section appears near the viewport.

Reproduce them by scrolling slowly to the bottom and waiting on each screen.

## 4. Back-forward cache

Pages restored from the back-forward cache show no new shifts, which lowers CLS in the field. Check eligibility in DevTools Application panel, Back/forward cache test. Common blockers:

- `unload` event handlers; use `pagehide` instead. `Permissions-Policy: unload=()` stops third parties adding them.
- `Cache-Control: no-store` on pages that do not hold private data.
- Open connections such as WebSocket or IndexedDB transactions at the moment of leaving.

## 5. Prove it

- In the lab, the shift cluster is gone from the Layout shifts track while scrolling the full page.
- In the field, the largest shift target for that element disappears from your data within days.
- CrUX and Search Console follow over about 28 days.

## Report

List the shifting elements by page with their shift value and cause, the change made for each, before and after evidence (field data or trace), and any remaining shifts from third parties outside your control. Changing ad slot sizes affects revenue and changing cache headers affects private pages; ask before deploying either.
