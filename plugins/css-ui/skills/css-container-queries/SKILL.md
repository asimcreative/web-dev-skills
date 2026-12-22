---
name: css-container-queries
description: Makes components adapt to the space they are given instead of the browser width, using size, style and named container queries and cqi units. Use when a card looks right in the main column but breaks in a sidebar, a widget or block is reused at different widths, @container rules never apply, or an element collapsed to zero width after adding container-type. For page-level breakpoints see css-responsive-page.
license: MIT
---

# CSS container queries

Two mistakes cause most trouble: querying the element you want to style, and putting `container-type` on a box whose width came from its content. Both fail without any error.

## 1. Decide whether you need one

| Question | Use |
| --- | --- |
| Does the page frame change (nav, columns)? | Media query |
| Does a reused component change with its slot? | Container query |
| Can the component adapt with wrap, `auto-fill` or `clamp()`? | Neither, intrinsic layout |
| Does it depend on pointer, print, motion or color scheme? | Media query |

Size queries have been Baseline widely available since August 2025. No fallback is needed unless the user's own analytics show older browsers.

## 2. Structure it

An element cannot be styled by a query on itself. The container is the slot, the component is inside:

```html
<div class="slot">
  <article class="card">...</article>
</div>
```

```css
.slot { container: card / inline-size; }

.card { display: grid; gap: 1rem; }

@container card (inline-size >= 30rem) {
  .card { grid-template-columns: 12rem minmax(0, 1fr); }
}
```

- Name containers. An unnamed query matches the nearest ancestor container that can answer it. Someone adding a container in between later changes your component.
- If you do not control the parent, the component can wrap itself: make the outer element the container and style an inner one.
- Style the smallest layout with no query. If the container is missing, that is what users see.

## 3. What container-type costs

`inline-size` tells the browser to ignore the content when working out the width. So:

- On an inline-block, a float, an absolutely positioned box or a flex item with an `auto` basis, the width becomes **zero**. Give it `flex: 1`, a width, or put the container on a block-level wrapper.
- A grid item in an `auto` or `max-content` track collapses as well. Use an `fr` track.

`size` does the same for height. A block with `container-type: size` and no height becomes 0 px tall. Use it only when you need height queries or `cqb`, and set the height yourself.

Do not put containers on everything "to be ready". Use them at real slots: grid cells, sidebar regions, block wrappers.

## 4. Units

`1cqi` is 1% of the inline size of the nearest container.

- With no container ancestor it silently falls back to the small viewport, so a typo in the wrapper gives sizes that look almost right.
- Units on the container itself measure the next container up, not itself.
- For text, mix with rem so that zoom still works: `font-size: clamp(1rem, 0.8rem + 1.5cqi, 1.5rem)`.
- `em` and `rem` in an `@container` condition follow the actual font size of the container and root. In `@media` they use the browser default. The same `30rem` can therefore switch at different widths if the root font size was changed.

Custom properties do not work in conditions: `(inline-size >= var(--bp))` is invalid. Use a build step or repeat the number with a comment.

## 5. Style and name queries

Style queries on custom properties became Baseline newly available in May 2026. They let a parent choose a variant without extra classes:

```css
.section-muted { --surface: muted; }

@container style(--surface: muted) {
  .card { background: var(--gray-50); border-color: transparent; }
}
```

Every element is a style container already; no `container-type` is needed. Browsers from before mid-2026 skip the block, so the default look must be acceptable.

Scroll-state queries (`scroll-state(stuck: top)`) are Chromium only in December 2026. Use them for decoration, such as a shadow under a stuck header.

## 6. Debug a query that never applies

1. In the Elements panel, does the ancestor show a container badge? If not, `container-type` is missing, or it was set on the element you are styling.
2. Is the name spelled the same in both places? A wrong name matches nothing and reports nothing.
3. Is the container as wide as you think? Log it:

```js
const box = document.querySelector('.slot');
new ResizeObserver(([entry]) => console.log(entry.contentBoxSize[0].inlineSize)).observe(box);
```

The query uses the **content box**. Padding on the container is not counted.

4. Is a later or more specific rule winning? `@container` adds no specificity, exactly like `@media`.
5. In a web component, the query finds containers in the flat tree around the host. Check which one it hit.

## 7. Prove it

Put the same component in three slots on one test page: about 240, 400 and 800 px wide. Drag one slot with `resize: horizontal; overflow: auto`. Check long titles, missing images, and that nothing collapsed at 320 px viewport. In Tailwind 4 the same job is done by `@container/card` on the slot and variants such as `@md/card:`; note that `@md` there is 28rem of container, not 48rem of viewport.

## Report

List each container with its name and location, the widths where the component changes, what it looks like with no container, and any style or scroll-state query that newer browsers alone will show.
