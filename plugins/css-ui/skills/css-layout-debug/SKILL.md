---
name: css-layout-debug
description: Finds the exact element and rule behind a broken CSS layout, then fixes the cause instead of hiding it. Use when a page scrolls sideways, there is white space on the right on mobile, an element overflows, a box has zero height, position sticky does not stick, z-index does nothing, a fixed element moves with the page, or things look fine on desktop and broken on a phone.
license: MIT
---

# CSS layout debug

Most bad layout fixes treat the symptom: `overflow-x: hidden` on `body`, a bigger `z-index`, a magic margin. They hide the fault and break something else, usually sticky headers. Find the one element and the one rule first, then change that.

## 1. Reproduce it exactly

Get the URL, viewport width, browser, language direction and login state. Then drag the width slowly from 320 px upward and note the exact width where it breaks and where it recovers. If it breaks at 768 px and recovers at 769 px, two media queries overlap or leave a gap.

Test with real content. A long name, an unbroken order number or a wide table is often the whole bug.

## 2. Find the element that is too wide

Run this in the console at the broken width:

```js
(() => {
  const limit = document.documentElement.clientWidth;
  const insideScroller = (el) => {
    for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
      if (getComputedStyle(p).overflowX !== 'visible') return true;
    }
    return false;
  };
  const rows = [];
  for (const el of document.body.querySelectorAll('*')) {
    const r = el.getBoundingClientRect();
    if (!r.width || insideScroller(el)) continue;
    const past = Math.max(r.right - limit, -r.left);
    const spill = el.clientWidth ? el.scrollWidth - el.clientWidth : 0;
    if (past > 1 || spill > 1) rows.push({ el, past: Math.round(past), spill: Math.round(spill) });
  }
  console.table(rows.map(({ el, ...n }) => ({ tag: el.tagName, cls: String(el.getAttribute('class') ?? '').slice(0, 60), ...n })));
  return rows.map((row) => row.el);
})();
```

- `past` means the box crosses the viewport edge. `spill` means its content is wider than the box.
- The culprit is usually the **deepest** element with `spill`. Its parents are only stretched by it.
- Off-canvas menus parked with `transform` also show up. They cause a scrollbar only on the end side of the page.
- Pseudo-elements are not listed. If nothing shows, check `::before` and `::after` in the Elements panel.

## 3. Match symptom to cause

| Symptom | Usual cause | Fix |
| --- | --- | --- |
| Column wider than its `1fr` share | A track's minimum is `auto`, so content sets it | `minmax(0, 1fr)` |
| Flex child pushes the page wide | `min-width: auto` on a flex item | `min-width: 0` on every flex item down to the scroller |
| Long URL or code runs out | No break opportunity | `overflow-wrap: anywhere`; it also shrinks the minimum size, `break-word` does not |
| Sideways scroll only on Windows | `100vw` includes a classic scrollbar | `width: 100%` |
| Fieldset ignores its parent width | `fieldset` has `min-inline-size: min-content` | `min-width: 0` on the fieldset |
| Sticky never sticks | An ancestor has `overflow: hidden`, `auto` or `scroll` | Remove it, or use `overflow: clip` |
| Sticky sidebar in a grid does nothing | The item is stretched to the full row height | `align-self: start` |
| Fixed element moves with a section | An ancestor has `transform`, `translate`, `filter`, `backdrop-filter`, `perspective`, `will-change: transform` or `contain: layout` | Move the element out, or use `dialog` or `popover` (top layer) |
| `z-index: 9999` loses | An ancestor made a stacking context | Raise that ancestor, or use the top layer |
| `height: 100%` is ignored | Parent height is `auto` or only `min-height` | Make the parent a grid or flex box |
| Box has zero width | `container-type: inline-size` on a shrink-to-fit box | Give it a width or `flex: 1` |
| Centered content cut off at the start | `justify-content: center` in a scroller | `justify-content: safe center` |
| Thin gap under an image | The image is inline and sits on the baseline | `display: block` |
| Gap above a section | Child margin collapses through the parent | `display: flow-root` or padding |

`overflow-x: hidden` also turns `overflow-y` into `auto`, so the box becomes a scroll container in both directions. `overflow-x: clip` does not. That is why `clip` keeps sticky working.

## 4. When the table does not help

1. In the Computed panel, look at the property that is wrong and follow it to the rule that won. A struck-out rule is a cascade problem, not a layout problem.
2. Turn on the grid and flex overlays. They show real tracks, gaps and free space.
3. Halve the page: delete half of the siblings in the Elements panel, see whether the bug remains, repeat. This finds the culprit in a few steps on any page.
4. Remove ancestors' `overflow`, `transform` and `position` one at a time.
5. If it fails in one browser only, check that every property used is supported there before hunting for an engine bug.

## 5. Fix and prove it

Change the smallest rule at the cause. Do not add `!important`, fixed heights or negative margins to make it look right.

Then check again:

- The console script returns nothing unexpected at 320, 375, 768, 1024 and 1440 px, and at the exact width that was broken.
- Sticky headers, dropdowns and focus outlines still work, because overflow changes clip them.
- The same component is fine on the other pages that use it. Search for the class name before editing a shared rule.
- For an RTL site, repeat with `dir="rtl"`.

`overflow-x: clip` on a wrapper is right for decoration meant to bleed off the edge. It is wrong for hiding text or controls that users can no longer reach.

## Report

Tell the user the element, the rule and why it broke, in one or two sentences. List the changed lines, the widths and browsers checked, and any other page that shares the rule.
