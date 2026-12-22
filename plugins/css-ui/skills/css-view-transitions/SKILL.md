---
name: css-view-transitions
description: Adds page-to-page and in-page view transitions with safe fallbacks, and fixes ones that never run. Use when navigation should fade or morph a thumbnail into a hero, a list should reorder smoothly, startViewTransition throws or is skipped, a duplicate view-transition-name error appears, the page freezes or cannot be clicked during a transition, or an animation should work without a single-page app. For ordinary element motion see css-animations.
license: MIT
---

# CSS view transitions

A view transition is an extra. The page must work the same if the browser skips it, and browsers skip it often and silently: one duplicate name, a slow server or a background tab is enough.

## 1. Pick the type

| Case | Type | Support |
| --- | --- | --- |
| Normal links between pages of one site | Cross-document, CSS only | All major browsers since December 2026 (Chrome 126, Safari 18.2, Firefox 162) |
| DOM changes inside one page | `document.startViewTransition()` | All major browsers since October 2025 |
| Only one component should animate | Element-scoped transitions | Chromium 147 and later only |

A server-rendered site needs no router and no JavaScript for the first row.

## 2. Between pages

Both pages must opt in. Put it in the shared stylesheet:

```css
@media (prefers-reduced-motion: no-preference) {
  @view-transition { navigation: auto; }
}
::view-transition-old(root), ::view-transition-new(root) { animation-duration: 180ms; }
```

It runs only if all of these are true:

- Same origin: same scheme, host and port. `www` to the bare domain does not count, and neither does a redirect through another origin, such as a login provider.
- The user clicked a link, submitted a form, or used back or forward. Reloads, typed addresses and bookmarks are excluded.
- The new page is ready to render within about 4 seconds in Chrome. A slow server means no transition, so fix response time first.
- The tab is visible.

The browser holds the old page until the new one can render. If the main content arrives late, the snapshot is taken of half a page. Wait for the part that matters, and only that:

```html
<link rel="expect" href="#main-title" blocking="render">
```

## 3. Morph one element

Give the same name to the element on both pages:

```css
.product-hero > img { view-transition-name: product-image; }
```

A name must be **unique among rendered elements**. A list where every thumbnail has `product-image` is a duplicate, and the whole transition is skipped. Options:

- Print a unique name in the template, such as `style="view-transition-name: product-812"`, on both the list and the detail page. Use an ID you control, not user text.
- Set the name on click for the one chosen card, and remove it afterwards, or it is still there when the page returns from the back/forward cache.
- For items reordered within one document, `view-transition-name: match-element` names them automatically. It does not work across documents.

Then style groups of names with one class: `view-transition-class: card` and `::view-transition-group(*.card)`.

If the image is stretched during the morph, the two boxes have different aspect ratios. Set `object-fit: cover` and `height: 100%` on the old and new pseudo-elements, and `overflow: clip` on the image pair.

## 4. Inside one page

```js
async function updateView(change) {
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!document.startViewTransition || calm) {
    await change();
    return;
  }
  const transition = document.startViewTransition(change);
  transition.ready.catch(() => {}); // skipped: the DOM update still happened
  await transition.updateCallbackDone;
}
```

- Do slow work, such as `fetch`, **before** calling this. While the callback runs, the page is frozen, and browsers give up after a few seconds.
- `ready` rejects when the transition is skipped. Without a handler you get an unhandled rejection in your error log, although nothing is wrong.
- `updateCallbackDone` rejects only if your own update failed. That one is a real error.
- A new call cancels the running transition. For fast repeated input, such as typing in a filter, do not use transitions.
- In React and Next.js, do not call this around state updates by hand. Check whether the installed version offers a view transition component and whether it is still marked experimental.

## 5. Traps

- **Clicks are lost while it runs.** The snapshot layer sits above the page. Keep it under about 300 ms and add `::view-transition { pointer-events: none; }`.
- **Sticky headers** fade or slide with the page. Give the header its own `view-transition-name`.
- **Named elements leave their clipping parent.** A card inside `overflow: hidden` flies over everything.
- **Video and running animations** freeze in the old snapshot.
- **Too many names** make snapshots slow. Name what the eye follows, about 5 to 10 elements.
- **Focus and announcements.** Transitions do not move focus. In a single-page app you still must set focus and the page title yourself.
- **Fixed backgrounds and `color-scheme` changes** flash if the root is animated. Test in dark mode.

## 6. Debug

Slow it down in the Animations panel and inspect the `::view-transition` tree in the Elements panel while it is paused. For page navigations, log on the new page:

```js
addEventListener('pagereveal', (e) => {
  if (!e.viewTransition) return console.log('no transition: check opt-in, origin, navigation type');
  e.viewTransition.ready.catch((err) => console.log('skipped:', err.name, err.message));
});
```

`InvalidStateError` usually means a duplicate name or a hidden page. `TimeoutError` means the page was too slow.

## 7. Prove it

Check forward, back, reload, a slow 3G profile, reduced motion on, JavaScript off, and a browser without support. In all of them the content must be right and usable. Confirm that Largest Contentful Paint did not get worse, since holding the old page delays the new one.

## Report

Say which transitions were added and why each helps, the names used, how browsers without support behave, and the timing before and after. Recommend against it if the pages load slowly; a transition does not hide that.
