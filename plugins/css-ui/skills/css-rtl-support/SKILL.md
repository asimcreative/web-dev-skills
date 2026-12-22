---
name: css-rtl-support
description: Makes an existing left-to-right site also work right-to-left by replacing physical CSS with logical properties and fixing icons, scripts and mixed text. Use when adding Arabic, Urdu, Hebrew or Persian, when dir="rtl" breaks the layout, arrows point the wrong way, phone numbers or prices appear scrambled, or a slider moves backwards. For Urdu fonts and wording see urdu-web-typography and urdu-rtl-interface.
license: MIT
---

# CSS RTL support

Flex, grid and text flip by themselves once `dir="rtl"` is set. What breaks is everything written with "left" and "right", everything moved with `translateX`, and lines that mix two scripts. Do not build a second stylesheet of overrides; make one stylesheet neutral.

## 1. Set direction in HTML

```html
<html lang="ur" dir="rtl">
```

- Use the `dir` attribute, not the CSS `direction` property. The `:dir()` selector and assistive tools only see the attribute.
- Take `lang` and `dir` from the active locale on the server. Setting them in JavaScript shows a flipped page for a moment.
- User content of unknown language gets `dir="auto"` on its own element. The browser then decides from the first strong letter.

## 2. Find the physical rules

```bash
grep -rnE '(margin|padding|border)-(left|right)|(^|[^-a-z])(left|right):|text-align:\s*(left|right)|float:\s*(left|right)|border-(top|bottom)-(left|right)-radius|translate(X|3d)?\(|background-position|linear-gradient\(\s*(to (left|right)|-?[0-9.]+deg)' --include='*.css' --include='*.scss' src
grep -rnE '(^|[ "\x27])-?(m[lr]|p[lr]|left|right|border-[lr]|rounded-[lr]|rounded-[tb][lr])(-[^ "\x27]+)?([ "\x27]|$)|\b(text|float)-(left|right)\b' --include='*.html' --include='*.php' --include='*.jsx' --include='*.tsx' src | head -100
```

The second line is for utility-class projects.

| Physical | Logical | Tailwind |
| --- | --- | --- |
| `margin-left` | `margin-inline-start` | `ms-*` |
| `padding-right` | `padding-inline-end` | `pe-*` |
| `left: 0` | `inset-inline-start: 0` | `inset-s-0` (4.2 and later, before that `start-0`) |
| `text-align: left` | `text-align: start` | `text-start` |
| `float: right` | `float: inline-end` | `float-end` |
| `border-left` | `border-inline-start` | `border-s` |
| `border-top-left-radius` | `border-start-start-radius` | `rounded-ss-*` |

The logical box properties have been widely available for years. Two warnings:

- **Mixed physical and logical** on one element is unpredictable to read: the later rule wins only if both map to the same side. Convert a component completely.
- **Four-value shorthands** (`margin: 0 1rem 0 2rem`) are physical. Split them.

Leave `left` and `right` in place when they mean a real side, for example a map control or a physical diagram.

## 3. Things with no logical version

`transform`, `background-position`, `box-shadow` offsets, gradient angles, `object-position` and `clip-path` stay physical. Flip them with one variable:

```css
:root { --dir: 1; }
[dir="rtl"] { --dir: -1; }
[dir="ltr"] { --dir: 1; }

.drawer { inset-inline-start: 0; transform: translateX(calc(-100% * var(--dir))); }
.drawer.is-open { transform: none; }
.icon-directional { scale: var(--dir) 1; }
```

Mirror icons that show direction in reading or movement: back, next, breadcrumbs, reply, indent, list bullets, progress. Do **not** mirror clocks, media play buttons, checkmarks, logos, numbers, or pictures of real objects.

## 4. Mixed text

The browser orders neutral characters (spaces, brackets, `+`, `-`) by the letters around them. That is why `+92 300 1234567` shows with the plus on the wrong side inside an Urdu line.

- Phone numbers, card numbers, order codes, emails, URLs and code: wrap in an element with `dir="ltr"`. Use `<bdi>` for a name or title of unknown script inside a sentence.
- Form fields for those values: `dir="ltr"` on the input, and `text-align: end` if the design wants it on the right. Free text fields: `dir="auto"`.
- Translate whole sentences with placeholders. Joining pieces such as `count + " items"` gives the wrong word order.
- Never store invisible direction marks in the database to fix display. They break search and comparison.
- `letter-spacing` breaks joined scripts. Reset it: `:lang(ar), :lang(ur), :lang(fa) { letter-spacing: 0; }`. `text-transform: uppercase` and italics have no meaning there either.

## 5. JavaScript

- `element.scrollLeft` starts at 0 in RTL and becomes **negative** as you scroll. Code that compares with 0 or scrolls by a positive number stops working. Use `scrollBy({ left: step * dir })` and `Math.abs()`.
- Arrow keys in tabs, sliders and carousels: the right arrow should go to the **previous** item in RTL.
- `getBoundingClientRect().left` used for menus and drag must be compared from the inline-start edge.
- Sliders, date pickers, charts and rich editors have their own RTL option. List every library and turn it on.

```js
const isRtl = (el) => getComputedStyle(el).direction === 'rtl';
```

## 6. Prove it

1. Set `document.documentElement.dir = 'rtl'` on the English page first. Layout faults show at once, with text you can read.
2. Use the overflow check from css-layout-debug. In RTL, content runs off the **left** edge.
3. Then check real translated text for line height, clipped letters and wrapping.
4. Walk through: header, menu, breadcrumbs, forms with errors, tables, pagination, dialogs, toasts, the cart or main flow, printed pages.
5. Check a nested switch: an English quote inside an Arabic page.
6. Compare the left-to-right version with screenshots from before the change. It must look the same.

A quick lint rule keeps new physical properties out. Check which stylelint plugin for logical properties is maintained before adding one.

## Report

List the files converted, physical rules kept on purpose, icons mirrored and not mirrored, libraries with an RTL switch, and pages checked in both directions. Name the screens that a native reader should review. The agent cannot judge translation quality from layout.
