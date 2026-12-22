---
name: css-dark-mode
description: Adds a dark theme with system, light and dark choices, color tokens and no white flash on load. Use when a site needs dark mode or a theme toggle, the page flashes white before turning dark, the choice is lost on reload, form fields or scrollbars stay light, React reports a hydration mismatch on the html element, or logos and shadows disappear on dark. For Tailwind 4 setup see tailwind-theme-setup.
license: MIT
---

# CSS dark mode

The palette is the smaller part. Dark modes fail on the first paint, on browser-drawn parts such as inputs and scrollbars, and on images that were made for white.

## 1. Look at what you have

Count the colors written directly in styles and templates:

```bash
grep -rnoiE '#[0-9a-f]{3,8}\b|(rgb|hsl)a?\(' --include='*.css' --include='*.scss' --include='*.html' --include='*.php' --include='*.jsx' --include='*.tsx' --exclude-dir=node_modules --exclude-dir=vendor . | wc -l
```

If components use raw colors, move them to semantic tokens first (css-design-tokens). A dark mode built from hundreds of overrides is never finished.

## 2. Define tokens by role

`light-dark()` has been widely available since November 2026. It picks a side from the element's `color-scheme`:

```css
:root {
  color-scheme: light dark;
  --surface: light-dark(#ffffff, #14181d);
  --surface-raised: light-dark(#ffffff, #1e242b);
  --text: light-dark(#1c2127, #e6e9ed);
  --text-muted: light-dark(#59636e, #a3adb8);
  --border: light-dark(#d5dae0, #353d47);
  --link: light-dark(#0b5cad, #7db8f5);
}
:root[data-theme="light"] { color-scheme: light; }
:root[data-theme="dark"] { color-scheme: dark; }

body { background: var(--surface); color: var(--text); }
```

- `color-scheme` also darkens inputs, scrollbars, the page canvas and system colors. Forgetting it is why form fields stay white.
- One section can be forced dark with `color-scheme: dark` alone, because the token is resolved where it is used. Set `color` again on that section too, since the inherited text color was already resolved. This stops working if a token is registered with `@property` as a `<color>`: it is then resolved once, on the root.
- `light-dark()` takes colors. Image values reached all major browsers only in September 2026.
- To support browsers from before mid-2024, use plain variables in a `prefers-color-scheme` block plus a `[data-theme]` block instead.

## 3. Stop the flash

The stored choice must be on `<html>` before the first paint. Put this inline in the `<head>`, above the stylesheets, not in a bundle and not with `defer`:

```html
<script>
  try {
    const t = localStorage.getItem('theme');
    if (t === 'light' || t === 'dark') document.documentElement.dataset.theme = t;
  } catch {}
</script>
```

- Accept only the two known values. Storage can throw in private or embedded pages, so keep the `try`.
- With a Content Security Policy, give this script a nonce or hash. Do not add `unsafe-inline`.
- A cookie read on the server also works, but a full-page cache must then vary on it, or every visitor gets the same theme.
- In React, add `suppressHydrationWarning` to `<html>` only. Do not render the toggle's state on the server; it cannot know it.

## 4. The toggle

Offer three states: system, light, dark. "System" removes the key and the attribute, so later changes in the operating system still apply.

```js
const root = document.documentElement;
function setTheme(choice) {
  if (choice === 'light' || choice === 'dark') {
    root.dataset.theme = choice;
    try { localStorage.setItem('theme', choice); } catch {}
  } else {
    delete root.dataset.theme;
    try { localStorage.removeItem('theme'); } catch {}
  }
}
addEventListener('storage', (e) => { if (e.key === 'theme') setTheme(e.newValue); });
```

Use radio buttons or a select with visible names. An icon-only button needs a stable label such as "Dark theme" with `aria-pressed`.

## 5. Choose the dark colors, do not invert

- Use a dark gray surface, not pure black, and slightly off-white text. Pure white on pure black blurs for many readers.
- Raise surfaces by making them **lighter**. Shadows are almost invisible on dark, so add a border as well.
- Brand colors made for white are often too dark or too strong. Use a lighter, less saturated step for text and links.
- Check contrast for every pair in both themes: 4.5:1 for text, 3:1 for large text, icons and field borders. Passing in light says nothing about dark.

## 6. The parts people forget

| Part | What to do |
| --- | --- |
| Logo with dark text | A light version, or an inline SVG with `currentColor` |
| Transparent PNG, signature, QR code | Give it a light background plate |
| Charts, maps, code blocks, editors | They need their own theme setting. List them |
| Third-party iframes (payment, captcha) | Usually a theme option in their script. If the frame's `color-scheme` differs from the page, the browser paints an opaque background behind it |
| Browser bar on phones | Two `theme-color` metas with `media`, updated by the toggle |
| `<source media="(prefers-color-scheme: dark)">` | Follows the system, not your toggle. Swap with CSS instead |
| Print | Force `color-scheme: light` in `@media print` |

Do not put a color transition on every element for the switch. Nested elements animate at different times and it looks broken.

## 7. Prove it

Test all six combinations: system light and dark, times three choices. For each, reload with CPU and network throttled and watch for a flash. Then check a disabled button, an error field, a focused field, autofilled fields (the browser paints its own background), selected text, visited links, an open select, a dialog and an empty state. Look at the page in forced-colors mode as well.

## Report

List the tokens with both values and contrast ratios, how the choice is stored, pages and widgets checked, and third-party parts that cannot follow the theme. The dark brand colors need the user's approval.
