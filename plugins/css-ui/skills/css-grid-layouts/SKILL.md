---
name: css-grid-layouts
description: Builds page and card layouts with CSS grid and subgrid that survive real content. Use when making a card grid, a sidebar layout, a full-bleed article, equal-height cards with aligned buttons, or when a grid column is wider than the others, cards leave empty space, auto-fit behaves oddly, or someone asks for masonry. For one-direction rows of items see css-flexbox-patterns.
license: MIT
---

# CSS grid layouts

Grid code usually looks right with demo text and fails with real data, because `1fr` does not mean "an equal share". Decide who controls the size first, then write the tracks.

## 1. Choose the tool

| Situation | Use |
| --- | --- |
| Rows and columns must line up | Grid |
| The container decides the sizes | Grid |
| Each item's content decides its size (tags, toolbar) | Flex with wrap |
| Parts inside different cards must line up | Subgrid |
| Uneven heights packed like bricks | CSS columns, or grid lanes as an enhancement (step 6) |

## 2. Get the track sizes right

- `1fr` is `minmax(auto, 1fr)`. A long word, a `pre` or a wide image sets the minimum and steals space. Use `minmax(0, 1fr)` for truly equal columns.
- `minmax(16rem, 1fr)` overflows any container narrower than 16rem. Use `minmax(min(100%, 16rem), 1fr)`.
- `auto-fill` keeps empty tracks, so two cards stay card-sized. `auto-fit` collapses them, so two cards stretch across the page. For search results that may return one item, `auto-fill` is usually right.

```css
.cards {
  display: grid;
  gap: 1.5rem;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 16rem), 1fr));
}
```

- A percentage track plus `gap` overflows. Tracks in `fr` subtract the gap first.
- A child with `grid-column: span 3` inside an `auto-fill` grid adds implicit columns on narrow screens, so that row no longer lines up with the others. Use `1 / -1` for full width, or add the span only above a breakpoint.

## 3. Line up the insides of cards with subgrid

Subgrid has been Baseline widely available since March 2026.

```css
.cards > .card {
  display: grid;
  grid-row: span 4;
  grid-template-rows: subgrid;
  row-gap: 0.5rem;
}
.card > .card-media { grid-row: 1; }
.card > .card-title { grid-row: 2; }
.card > .card-text  { grid-row: 3; }
.card > .card-cta   { grid-row: 4; align-self: end; }
```

Three things go wrong here:

- The subgrid inherits the parent's `row-gap`. Without its own `row-gap`, card parts sit as far apart as the cards do.
- A subgrid has no implicit tracks. A fifth child is squeezed into the last row on top of the fourth. The span must match the number of parts.
- A missing part (no image, no badge) shifts everything up. Place parts by explicit `grid-row`, as above, not by order.

## 4. Page shells

Name areas when the layout changes by breakpoint. It keeps the change in one place:

```css
.page {
  display: grid;
  min-block-size: 100dvh;
  grid-template: "head" auto "main" 1fr "side" auto "foot" auto / minmax(0, 1fr);
}
@media (width >= 64rem) {
  .page {
    grid-template:
      "head head" auto
      "side main" 1fr
      "foot foot" auto / 16rem minmax(0, 1fr);
  }
}
```

Every area must be a rectangle and every row must have the same number of cells. One mistake makes the whole declaration invalid, and the grid falls back to a single column with no error.

For an article with some full-width blocks, use named lines so no block needs a negative margin:

```css
.article {
  display: grid;
  grid-template-columns:
    [full-start] minmax(1rem, 1fr)
    [text-start] minmax(0, 65ch) [text-end]
    minmax(1rem, 1fr) [full-end];
}
.article > * { grid-column: text; }
.article > .bleed { grid-column: full; }
```

Margins between children do not collapse in a grid container. Reset them or the spacing doubles.

## 5. Traps

- **Order.** `order`, `grid-auto-flow: dense` and explicit placement move pixels only. Tab order and screen readers follow the HTML. Never place focusable items so that focus jumps around.
- **`1 / -1` on rows.** `-1` is the end of the explicit grid. With automatic rows, `grid-row: 1 / -1` covers one row only. Define the rows or use a span.
- **Sticky sidebar.** Grid items stretch by default, so a sticky item has no room to move. Add `align-self: start`.
- **Images.** Give card images `inline-size: 100%`, an `aspect-ratio` and `object-fit: cover`, or one tall photo sets the row height.
- **Equal heights by accident.** Items in a row stretch to the tallest. If one card opens an accordion, its neighbours grow too. Use `align-items: start` there.

## 6. Masonry

The native syntax is now `display: grid-lanes`. In December 2026 it ships only in Safari 27.2 and later, so treat it as an extra and check support again before relying on it. The fallback is a normal grid:

```css
.gallery { display: grid; gap: 1rem; grid-template-columns: repeat(auto-fill, minmax(min(100%, 14rem), 1fr)); }
@supports (display: grid-lanes) {
  .gallery { display: grid-lanes; }
}
```

CSS columns also give a brick look today, but the reading order runs down each column. That is fine for photos and wrong for ranked results.

## 7. Prove it

Test with 1, 2 and many items, a missing image, a 60-character word, a title of three lines, and 200% zoom. Check at 320 px that `document.documentElement.scrollWidth` equals `clientWidth`. Turn on the grid overlay and confirm the line numbers are what you think.

## Report

Say which layout each region uses and why, the minimum card width chosen, what happens with too few or missing items, and any feature that depends on newer browsers together with its fallback.
