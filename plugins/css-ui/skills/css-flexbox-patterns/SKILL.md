---
name: css-flexbox-patterns
description: Writes flexbox rows, toolbars, media objects and sidebars that size and wrap predictably, and explains why a flex item refuses to shrink. Use when flex items overflow, text will not truncate with an ellipsis, three columns wrap to two because of the gap, a scroll area inside a flex column does not scroll, buttons get squashed, or the last row stretches. For two-dimensional layouts see css-grid-layouts.
license: MIT
---

# CSS flexbox patterns

Nearly every flex problem comes from two defaults: items may shrink, but never below their content size. Know which number you are changing before you change it.

## 1. Read the shorthand correctly

| Value | Expands to | Meaning |
| --- | --- | --- |
| (initial) | `0 1 auto` | Content size, may shrink |
| `flex: 1` | `1 1 0%` | Equal share, content size ignored |
| `flex: auto` | `1 1 auto` | Content size plus a share of what is left |
| `flex: none` | `0 0 auto` | Rigid: icons, avatars, buttons |
| `flex: 0 1 20rem` | as written | Preferred 20rem, may shrink |

Use the shorthand. Setting only `flex-grow: 1` leaves the basis at `auto`, so "equal" columns come out unequal.

An item's final size is its basis, plus growth or minus shrinkage, then clamped by `min-width` and `max-width`. A `width` is ignored when `flex-basis` is anything but `auto`.

## 2. The automatic minimum

A flex item has `min-width: auto`, which means "not smaller than my content". Consequences:

- **Ellipsis does not appear.** The text item grows instead of cutting off. Every flex item between the row and the text needs `min-width: 0`.
- **A wide `pre`, table or slider pushes the page.** Same fix, on the flex item, not on the scroller.
- **A chat or panel body does not scroll.** In a column the axis is vertical, so the item needs `min-height: 0`, and the container needs a limited height.

```css
.row { display: flex; align-items: center; gap: 0.75rem; }
.row > .avatar { flex: none; }
.row > .text { flex: 1; min-width: 0; }
.row > .text > .name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

.panel { display: flex; flex-direction: column; block-size: 100dvh; }
.panel > .body { flex: 1; min-height: 0; overflow-y: auto; }
```

An item with `overflow` other than `visible` already has an automatic minimum of zero. That is why adding `overflow: hidden` sometimes "fixes" a layout. It also clips focus rings and menus, so prefer `min-width: 0`.

## 3. Wrapping

- `flex: 0 0 33.333%` with a `gap` wraps to two per row, because the gap is added on top. Subtract it, `flex-basis: calc((100% - 2 * 1rem) / 3)`, or use grid.
- The basis decides when a line wraps, before any growing or shrinking. An item with `flex: 1` has a zero basis, so text columns wrap only when their longest word no longer fits. Until then they just get thinner. Give a real basis: `flex: 1 1 18rem`.
- The last line stretches to fill when items can grow. If the final two cards must keep the card width, use grid with `auto-fill`. Empty filler elements are a workaround you do not need.

A sidebar that drops below the content with no media query:

```css
.with-sidebar { display: flex; flex-wrap: wrap; gap: 1.5rem; }
.with-sidebar > .side { flex: 1 1 16rem; }
.with-sidebar > .main { flex: 999 1 0; min-inline-size: min(100%, 60%); }
```

The main part asks for at least 60% of the row. When both no longer fit, it wraps and both take the full width.

## 4. Alignment that holds up

- `margin-inline-start: auto` on one item pushes it and everything after it to the end. Better than an empty spacer or `space-between`, which moves every item when one is missing.
- `align-items: center` on text next to text looks slightly off with mixed sizes. Use `baseline`, or `last baseline` when the label has several lines.
- With `justify-content: center` in a scrolling row, items that do not fit overflow on both sides, and the start side cannot be scrolled to. Use `justify-content: safe center`.
- An icon beside multi-line text should align with the first line: `align-items: start` and give the icon box a height of `1lh`.
- Images are flex items too. `align-items: stretch` can distort one with `height: auto`. Wrap it, or set `align-self: start`.

## 5. Column direction

- `flex: 1` in a column has a `0%` basis. If the container has no definite height, the percentage cannot resolve and the item takes its content height. Set a height or `min-height` on the container first.
- `flex-wrap` in a column needs a fixed height and does not widen the container reliably. Use grid.
- To pin a button to the bottom of a card, set `margin-block-start: auto` on it. To line up more than the button across cards, use subgrid.

## 6. Order and keyboard

`order` and `row-reverse` change the picture only. Focus and reading order still follow the HTML. If "Next" sits before "Back" on screen but after it in the markup, keyboard users go backwards. Change the HTML instead.

`reading-flow` promises to solve this, but in December 2026 only Chromium browsers support it.

## 7. Review checklist

1. Every icon, avatar and button in a row is `flex: none`.
2. Every text item that may truncate or contain wide content has `min-width: 0`, at each nested level.
3. `gap` is used, not child margins with a `:last-child` reset.
4. Tested with the longest real name, an empty value, German or Urdu text, and 200% zoom.
5. At 320 px nothing overflows and no button is thinner than its label.
6. In RTL the row flips by itself. `margin-left: auto` does not, `margin-inline-start: auto` does.

## Report

Name the item that misbehaved, which default caused it (basis, shrink or automatic minimum), the change, and the content and widths tested.
