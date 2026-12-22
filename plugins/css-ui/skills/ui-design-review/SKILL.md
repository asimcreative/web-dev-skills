---
name: ui-design-review
description: Reviews the visual design of a live page, screenshot or component and returns specific, prioritized fixes for hierarchy, spacing, alignment, typography, color, consistency and responsive behavior, with the CSS to apply. Use when someone asks whether a page looks good, says it looks amateur, cluttered or off, wants a UI critique or polish pass before launch, or shares a screenshot for feedback. For a WCAG audit see ui-accessibility-audit.
license: MIT
---

# UI design review

Design feedback like "make it pop" or "cleaner" cannot be acted on. A useful review names the element, the problem, why it matters, and the exact change. Look at the page the way a visitor does first, then measure.

## 1. Set the frame

- What the page is for and the one action that matters. Judge everything against that.
- Brand rules that exist: colors, fonts, logo use. Do not review against your own taste.
- Viewports and states to review: phone, desktop, dark mode, logged in, empty and error states.
- Whether to change code or only report.

Capture screenshots at 375 and 1440 px (and the user's own common size) before starting, so later fixes can be compared.

## 2. First look, five seconds

Look at the desktop screenshot for five seconds, then away. Note what you remember: the first, second and third thing the eye went to. If the primary action or the main message is not in those three, hierarchy is the top problem. Blur the screenshot (or squint): the strongest shapes should be the headline and the primary action, not a decoration or a banner.

## 3. Measure

Inspect rather than eyeball:

| Area | Check | Typical fix |
| --- | --- | --- |
| Spacing | Collect margins and gaps with developer tools; count distinct values | Map to a scale of 4 to 8 steps; more space between groups than inside them |
| Alignment | Turn on grid overlays; do edges line up across sections? | One content grid; align text to the same left edge (start edge in RTL) |
| Type | Count font sizes, weights and families in use | 5 to 7 sizes, 2 or 3 weights, 1 or 2 families; see css-fluid-typography |
| Line length | Characters per line in body text | 60 to 75 with `max-inline-size: 65ch` on text |
| Color | List all colors used; check each text pair's contrast | Tokens with roles; one accent for actions; see css-design-tokens |
| Components | Buttons, inputs, cards: how many variants exist? | One style per meaning; remove near duplicates |
| Imagery | Sizes, crops, quality, consistent style | Same aspect ratio in a set; `object-fit: cover`; no stretched logos |
| Density | Empty space vs crowding | Group related items; remove what does not support the goal |

A quick spacing census in the console:

```js
const counts = {};
for (const el of document.querySelectorAll('main *')) {
  const s = getComputedStyle(el);
  for (const v of [s.marginTop, s.marginBottom, s.paddingTop, s.paddingBottom, s.rowGap, s.columnGap]) {
    if (v && v !== '0px' && v !== 'normal') counts[v] = (counts[v] ?? 0) + 1;
  }
}
console.table(Object.entries(counts).sort((a, b) => b[1] - a[1]));
```

## 4. Responsive and states

Review the phone view as its own design, not a squeezed desktop: order of content, size of tap targets, whether the main action is visible without long scrolling, text size. Then check hover, focus, active and disabled states of interactive elements, and the empty, loading and error states. Missing focus styles are both a design and an accessibility defect.

## 5. Write the findings

Each finding has:

1. **Where:** page, section, element, viewport.
2. **What:** the observed problem, measured where possible ("Section gaps vary between 18, 24, 40 and 64 px").
3. **Why it matters** for the page goal or the user.
4. **Fix:** the specific change, with CSS or class changes.
5. **Priority:** high (hurts the goal or usability), medium (noticeably unpolished), low (refinement).

Order findings by priority, and group repeated issues into one finding with all locations. Include what works well and should stay; it prevents good parts being changed in the fix round.

Avoid vague words ("modern", "clean", "pop") and personal taste ("I would use blue"). If a brand choice causes a real problem, such as a brand color failing contrast, say so with the measurement and offer an alternative within the brand.

## 6. Apply and compare

If asked to fix, change shared tokens and components first, then page-specific rules. Compare before and after screenshots at the same viewports. Keep content unchanged unless the user asked for copy changes; layout fixes should not quietly rewrite text.

## Report

Deliver the prioritized findings list, screenshots with annotations or before and after pairs, the changes made, and the open decisions for the user, such as brand color adjustments or removing content. Visual changes to brand elements need the user's approval.
