---
name: css-fluid-typography
description: Builds a readable type scale that grows smoothly with the screen using clamp, and keeps browser zoom working. Use when headings are huge on phones or small on desktop, font sizes jump at breakpoints, someone asks for a clamp formula or a type scale, text does not grow at 200% zoom, or line length and line height feel wrong. For loading web fonts see performance-font-loading; for Urdu fonts see urdu-web-typography.
license: MIT
---

# CSS fluid typography

A `clamp()` copied from a generator often fails in one way: the text barely grows when a user zooms. Fluid size is for headings and display text. Body text needs very little of it.

## 1. Set the scale before the formula

Collect what the project uses now:

```bash
grep -rhoE 'font-size:\s*[^;}]+' --include='*.css' --include='*.scss' src | sort | uniq -c | sort -rn
```

Old projects often have twenty or more sizes. Reduce them to 6 to 8 roles: small, body, lead, h4, h3, h2, h1, display. Choose the size of each role at a small and a large viewport.

| Role | At 320 px wide | At 1280 px wide |
| --- | --- | --- |
| small | 0.875rem | 0.875rem |
| body | 1rem | 1.125rem |
| h3 | 1.25rem | 1.5rem |
| h2 | 1.5rem | 2.25rem |
| h1 | 2rem | 3.5rem |

Headings need a gentler ratio on phones. A steep desktop ratio gives a one-word-per-line `h1` at 320 px.

## 2. Compute the middle value

The preferred value is a straight line through the two points: a `rem` part plus a `vw` part.

```js
function fluid(minRem, maxRem, minVw = 20, maxVw = 80) { // viewports in rem: 20rem = 320px
  const slope = (maxRem - minRem) / (maxVw - minVw);
  const base = minRem - slope * minVw;
  const n = (x) => +x.toFixed(4);
  return `clamp(${n(minRem)}rem, ${n(base)}rem + ${n(slope * 100)}vw, ${n(maxRem)}rem)`;
}
console.log(fluid(2, 3.5)); // clamp(2rem, 1.5rem + 2.5vw, 3.5rem)
```

Put the results in tokens, one per role, and use only the tokens:

```css
:root {
  --text-body: clamp(1rem, 0.9583rem + 0.2083vw, 1.125rem);
  --text-h2: clamp(1.5rem, 1.25rem + 1.25vw, 2.25rem);
  --text-h1: clamp(2rem, 1.5rem + 2.5vw, 3.5rem);
}
```

Inside `clamp()` you do not need `calc()`, but `+` and `-` must have spaces on both sides or the declaration is dropped.

## 3. Keep zoom working

Browser zoom enlarges `rem` but not `vw`. WCAG 1.4.4 requires that text can be enlarged to 200% without loss.

- Never use a bare `vw` as the size or as the middle value.
- Do not use `px` for the minimum and maximum. They ignore the user's default font size.
- Keep the largest size at or below 2.5 times the smallest. Then even at 500% zoom, where the minimum applies, the text is at least twice its normal size.
- Do not set `html { font-size: 62.5% }` or a `vw` root size. The first breaks third-party components, the second breaks zoom everywhere.

Fluid text grows by less than 2 times at 200% zoom. That is normal. What must be true is that it reaches 2 times at some zoom level. Check it at a 1280 px window: multiply the computed `h1` size by the zoom factor at 100%, 200%, 300%, 400% and 500%. With the values above that is 56, 80, 104, 128 and 160 px, so it passes at 400%.

## 4. Reading comfort

- **Line length:** `max-inline-size: 65ch` on the text, not on the page. `ch` is the width of "0", so real lines hold a little more than 65 characters.
- **Line height:** unitless. A value in `px` or `%` is inherited as a fixed length by children with other font sizes. Use about 1.5 to 1.7 for body and 1.1 to 1.25 for large headings. Arabic-script and Devanagari text needs more.
- **Letter spacing:** slightly negative on display sizes only. Never on Arabic-script text, where it breaks the joins between letters.
- **Headings:** `text-wrap: balance`. It is widely available, but only acts on short text: up to 6 lines in Chromium and 10 in Firefox.
- **Body:** `text-wrap: pretty` avoids a lone last word. Firefox ignores it as of December 2026, which is harmless. It costs layout time, so keep it to articles.
- **Numbers in tables and prices:** `font-variant-numeric: tabular-nums`.

## 5. Components

A card title in a sidebar should follow the card, not the window. Inside a container use `cqi` instead of `vw`, and keep the `rem` part. Do not use fluid sizes in dense interfaces such as admin tables, forms and menus. Fixed `rem` sizes are easier to scan and to align with icons.

The same function works for spacing, so gaps shrink together with the text. Two or three fluid spaces are enough.

## 6. Test

1. 320, 768, 1280 and 1920 px: does the longest real heading wrap well, with no single long word overflowing? Add `overflow-wrap: break-word` to headings.
2. The zoom check from step 3.
3. Set the browser's default font size to 24 px. Text should grow and nothing should be clipped.
4. Apply the WCAG 1.4.12 spacing test: line height 1.5, letter spacing 0.12em, word spacing 0.16em, paragraph spacing 2em. No text may be cut off or overlap.
5. An `h3` must not look bigger than the `h2` above it at any width.

## Report

Give the table of roles with smallest and largest sizes, the tokens, how many old sizes were merged into each, the zoom results, and any page where the change visibly moves the layout. Changing a brand's type sizes is a design decision, so show before and after images and ask.
