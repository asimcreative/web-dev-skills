---
name: performance-lcp-fix
description: Finds why Largest Contentful Paint is slow by splitting it into its four parts with field data, then applies the fix that matches the slow part, from server time to late discovery of the hero image to render blocking. Use when Search Console or PageSpeed Insights reports "LCP issue, longer than 2.5s", a hero image or heading loads late, or Lighthouse shows a poor LCP. For layout shifts use performance-cls-fix.
license: MIT
---

# Fix Largest Contentful Paint

Teams compress the hero image and LCP barely moves, because the image was not the slow part. The time was spent waiting for the server, or the image was found late by the browser, or it was ready but hidden by a script. Measure which part is slow before changing anything.

Good LCP is 2.5 seconds or less at the 75th percentile of real page loads, poor is above 4 seconds. Judge mobile and desktop separately.

## 1. Get field data and the element

- **CrUX** (PageSpeed Insights field section, or the CrUX API) for the URL or origin, phone form factor first. The API also returns the four LCP subparts for image LCP and the resource type. CrUX covers Chrome users on desktop and Android only, and only pages with enough traffic.
- **Your own field data** with the `web-vitals` attribution build, which tells you the element and the subparts per visit:

```js
import { onLCP } from 'web-vitals/attribution';

onLCP(({ value, rating, attribution }) => {
  const a = attribution;
  navigator.sendBeacon('/rum', JSON.stringify({
    metric: 'LCP', value, rating, page: location.pathname,
    target: a.target, url: a.url,
    ttfb: a.timeToFirstByte, loadDelay: a.resourceLoadDelay,
    loadDuration: a.resourceLoadDuration, renderDelay: a.elementRenderDelay,
  }));
});
```

- **Lab:** Chrome DevTools Performance panel with network and CPU throttling, or Lighthouse's LCP breakdown and LCP request discovery insights. Lab runs show one device and one cache state; use them to find the cause, not to judge the result.

## 2. Find the slow subpart

| Subpart | Healthy share of LCP | When it is too large, look at |
| --- | --- | --- |
| Time to first byte | about 40% | Server, cache miss, redirects, distance to users |
| Resource load delay | under 10% | Image found late: CSS background, lazy-loaded, injected by script |
| Resource load duration | about 40% | Image bytes, format, size served, competing downloads |
| Element render delay | under 10% | Render-blocking CSS or JS, client rendering, fonts, A/B scripts hiding the page |

Text LCP has no load delay or duration; only server time and render delay.

## 3. Fixes per subpart

**Server time (TTFB above 0.8 s).** Cache full HTML at the edge or in the application for anonymous visitors. Remove redirect hops (`http` to `https` to `www` to locale is three). Check for slow database queries on the page, cold starts, and missing CDN coverage near real users. A good TTFB is 0.8 s or less, poor is above 1.8 s.

**Load delay.** The LCP image must be in the initial HTML as an `<img>` with `src` or `srcset`, so the preload scanner finds it.

```html
<img src="/img/hero-1200.avif"
     srcset="/img/hero-800.avif 800w, /img/hero-1200.avif 1200w, /img/hero-1600.avif 1600w"
     sizes="100vw" width="1600" height="900" alt="..." fetchpriority="high">
```

- Never put `loading="lazy"` on the LCP image. Many themes lazy-load every image; exclude the first one.
- Use `fetchpriority="high"` on one image, two at most. Raising everything raises nothing.
- For a CSS background or an image chosen by script, add `<link rel="preload" as="image" href="..." fetchpriority="high">` (with `imagesrcset` and `imagesizes` if responsive). Better, change it to an `<img>`.
- A cross-origin image host costs a new connection. Serve from your own origin or add `preconnect`.

**Load duration.** Serve the right size for the slot via `srcset` and `sizes`, in AVIF or WebP, with a long cache lifetime. See performance-image-optimization. Stop other large downloads competing at the start: carousels loading five slides, autoplay video, large fonts.

**Render delay.**

- Inline the critical CSS or keep the main CSS small; load non-critical CSS later.
- Add `defer` to scripts in `<head>`, or move them to `type="module"`.
- Anti-flicker snippets from testing tools hide the page until a script answers. Remove them or cap their timeout.
- A page rendered only in the browser cannot paint the LCP element until JavaScript runs. Render the above-the-fold content on the server.
- If the LCP element is text, check the web font is not blocking it (see performance-font-loading).

## 4. Prove the fix

1. Rerun the lab trace with the same throttling and check the subpart you fixed shrank.
2. Ship, then watch your own field data for a week by element and subpart.
3. CrUX uses a rolling 28-day window, so its value moves over about four weeks. Search Console validation takes similar time.

Back-forward cache restores count as very fast loads in the field. Pages that block the cache (`Cache-Control: no-store`, `unload` handlers) lose that help; see performance-cls-fix.

## Report

State the 75th percentile LCP before, the slow subpart with evidence, the changes made per subpart, the lab result after, and when field data will reflect the change. Server, CDN and cache changes need approval before production deploys, because they can serve stale or private pages if set wrong.
