---
name: css-responsive-page
description: Makes an existing page work from 320 px phones to wide desktop screens, and proves it at each width. Use when a site is "not mobile friendly", text is tiny on a phone, buttons are hard to tap, iPhone zooms in when an input is tapped, 100vh is cut off by the browser bar, content looks lost on a wide monitor, or a fixed-width design must become responsive. To hunt one specific overflow use css-layout-debug.
license: MIT
---

# CSS responsive page

Making a page responsive is mostly removing fixed sizes, not adding media queries. A breakpoint added on top of a fixed width only hides it for one more screen size, so work in this order.

## 1. Baseline first

1. Take full-page screenshots at 320, 375, 768, 1024, 1440 and 1920 px before touching anything.
2. Check the head for this tag. Without it, phones lay the page out at about 980 px and shrink the result:

```html
<meta name="viewport" content="width=device-width, initial-scale=1">
```

Remove `maximum-scale=1` and `user-scalable=no` if present. They block zoom for people who need it.

3. Ask which pages and devices matter. Use real analytics if the user has them.

320 px is not an old-phone number. It is also what a 1280 px desktop window becomes at 400% zoom, and WCAG 1.4.10 (Reflow) requires that to work without scrolling in two directions.

## 2. Remove what is rigid

Search the CSS for these and judge each one:

```bash
grep -rnE '(^|[^-])(width|height|min-width):\s*[0-9]{3,}px|100vw|100vh|white-space:\s*nowrap|position:\s*absolute' --include='*.css' --include='*.scss' src
```

| Found | Replace with |
| --- | --- |
| `width: 1200px` | `max-inline-size: 75rem; margin-inline: auto; padding-inline: 1rem` |
| `height: 500px` on a box with text | `min-block-size`, or nothing |
| `width: 100vw` | `width: 100%` |
| `height: 100vh` | `min-height: 100dvh`, or `100svh` for a hero that must not jump |
| Absolutely positioned text over an image | A grid with both items in the same cell |
| Images without limits | `max-inline-size: 100%; height: auto`, keeping the `width` and `height` attributes |
| Wide table | See html-tables-responsive |

`dvh` changes while the browser bar slides, so content sized by it moves during a scroll. `svh` stays still. Use `svh` for heroes, `dvh` for app shells and drawers.

## 3. Let the layout adapt by itself

Use wrap, `auto-fill` grids and `clamp()` before breakpoints. Then widen the browser slowly and add a breakpoint **where the content breaks**, not at device names. Two or three are usually enough for a page.

- Write small-screen styles outside any query and add to them with `(width >= 48rem)`. Mixing `min-width` and `max-width` rules leaves gaps between them.
- Use `rem` or `em` in media queries, so the layout also reacts when a user has a larger default font.
- Media queries add no specificity. A base rule placed later in the file overrides the one inside the query.

## 4. Touch and phone details

- **Tap targets.** WCAG 2.2 AA (2.5.8) asks for 24 by 24 CSS px or enough spacing around the target. Aim for 44 px on main controls. Enlarge with padding, not font size.
- **iPhone zoom on focus.** Safari on iOS zooms in when an input's font is smaller than 16 px. Set inputs to at least `1rem`; do not disable zoom.
- **Hover.** Anything that appears only on hover is unreachable on touch. Show it always, or on focus and tap. Wrap hover-only decoration in `@media (hover: hover)`.
- **Notch.** Only when the page uses `viewport-fit=cover`, pad with `max(1rem, env(safe-area-inset-left))` and so on. Fixed bottom bars then need `env(safe-area-inset-bottom)`.
- **Keyboard.** A fixed footer can cover the field being typed in. Test on a real phone; desktop emulation does not show the keyboard.
- **Landscape.** An 80 px sticky header takes a quarter of a screen that is 320 px tall. Use `position: static` under `(height < 30rem)`.

## 5. Wide screens

Text lines should stay under about 75 characters, but the page around them does not have to sit in a thin strip. Add columns, put navigation or related content beside the text, and let media and tables use the space. If the design does not say, ask the user what they prefer.

## 6. Content decisions

`display: none` on mobile still downloads and parses the content, and users look for what is missing. First try shorter text, a disclosure, or a better order in the HTML. Never build the same content twice, once for mobile and once for desktop: IDs repeat and one copy goes stale.

## 7. Prove it

For each page, at each width from step 1:

- `document.documentElement.scrollWidth === document.documentElement.clientWidth` is true
- Menu, forms, dialogs and the main action work by touch
- Browser zoom at 200% and 400% in a 1280 px window
- A long title, a long email address and an empty list
- One real iPhone and one real Android phone if possible. Say so if you only used emulation

Compare before and after at 1440 px. The desktop view must not have changed by accident.

## Report

List the rigid rules removed, the breakpoints and why each exists, the widths and devices tested, anything only emulated, and content that should be shortened or dropped on small screens. That last part is the user's decision.
