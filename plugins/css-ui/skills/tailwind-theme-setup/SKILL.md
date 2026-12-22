---
name: tailwind-theme-setup
description: Sets up a brand theme in Tailwind CSS 4 with @theme, semantic color tokens, dark mode, fonts and breakpoints, all in CSS. Use when starting a Tailwind 4 project, adding brand colors or a font, making dark mode work with a class or toggle, replacing the default palette, when a theme variable creates no utility, or when bg-primary resolves to the wrong color. For moving from v3 see tailwind-v4-migration.
license: MIT
---

# Tailwind theme setup

In Tailwind 4 the theme lives in CSS, and every variable in `@theme` does two jobs: it becomes a CSS variable and it creates utilities. Most theme bugs come from mixing those two jobs up.

## 1. Decide the structure

Use three kinds of variables:

| Kind | Where | Creates utilities? |
| --- | --- | --- |
| Brand scale (`--color-teal-600`) | `@theme` | Yes, but use them rarely in templates |
| Semantic roles (`--color-surface`, `--color-ink`, `--color-action`) | `@theme inline`, pointing at plain variables | Yes, use these in templates |
| Values that change by theme | Plain `:root` and `.dark` variables | No |

Semantic names are what make dark mode cheap: `bg-surface text-ink` needs no `dark:` class at all.

## 2. Write the theme

```css
@import "tailwindcss";

@custom-variant dark (&:where(.dark, .dark *));

@theme {
  --color-*: initial;
  --color-white: #fff;
  --color-black: #000;
  --color-teal-50: oklch(0.98 0.02 180);
  --color-teal-600: oklch(0.55 0.1 185);
  --color-teal-700: oklch(0.48 0.09 186);
  --color-gray-100: oklch(0.96 0.005 250);
  --color-gray-600: oklch(0.5 0.02 255);
  --color-gray-900: oklch(0.22 0.02 255);

  --font-sans: "Inter", ui-sans-serif, system-ui, sans-serif;
  --text-body: 1rem;
  --text-body--line-height: 1.6;
  --breakpoint-3xl: 112rem;
}

:root {
  --surface: var(--color-white);
  --ink: var(--color-gray-900);
  --muted: var(--color-gray-600);
  --action: var(--color-teal-600);
}
.dark {
  --surface: var(--color-gray-900);
  --ink: var(--color-gray-100);
  --muted: oklch(0.75 0.02 255);
  --action: oklch(0.75 0.1 185);
}

@theme inline {
  --color-surface: var(--surface);
  --color-ink: var(--ink);
  --color-muted: var(--muted);
  --color-action: var(--action);
}
```

Rules that matter here:

- **Reset first.** `--color-*: initial` removes the default palette and also every color defined **before** it, including those in an earlier `@theme inline` block. Put resets at the top.
- **Use `inline` for variables that point to other variables.** Without it, the utility refers to `--color-surface`, which is resolved on `:root` and does not follow `.dark` deeper in the tree.
- **Theme variables must be top level.** `@theme` cannot sit inside a selector or media query. Theme switching goes in plain variables, as above.
- **Namespaces decide the utilities.** `--color-*` gives `bg-`, `text-`, `border-` and more; `--text-*` gives font sizes, with `--text-body--line-height` as its paired line height; `--font-*`, `--radius-*`, `--shadow-*`, `--breakpoint-*`, `--container-*`, `--spacing`. A variable outside a namespace, such as `--brand-blue`, creates no utility.
- **Only used variables are output.** A variable that no class uses is missing from the final CSS. If scripts or inline styles read it, use `@theme static`.
- **Breakpoints in rem.** Mixing `px` and `rem` can sort them wrongly.

## 3. Dark mode toggle

The custom variant above makes `dark:` follow a `dark` class. To follow the system only, leave the variant out. To support system, light and dark, set or remove the class on `<html>` with an inline script in the head before the CSS, and add `color-scheme: dark` to `.dark` so form controls and scrollbars change too. See css-dark-mode for the script and the flash.

## 4. Fonts

`--font-sans` only names the family. Load the font yourself, with `@font-face` and `font-display: swap`, or with the framework's font tool. In Next.js the font loader gives a CSS variable; then use `@theme inline { --font-sans: var(--font-inter), ui-sans-serif, sans-serif; }`. See performance-font-loading for preloading.

## 5. Custom utilities and variants

```css
@utility container-page {
  margin-inline: auto;
  max-inline-size: 80rem;
  padding-inline: clamp(1rem, 4vw, 2.5rem);
}

@utility tab-* {
  tab-size: --value(integer);
}

@custom-variant aria-current (&[aria-current="page"]);
```

Utilities made with `@utility` work with every variant (`md:container-page`). Prefer them over plain classes in `@layer components`, which do not get variants.

## 6. Check the result

1. Build, then search the output for the variables: `grep -c -- '--color-action' dist/app.css`.
2. In the browser, add `bg-action text-surface` to an element and switch `.dark` on `<html>`. Both must change.
3. Check that no default color is still used by accident: `grep -rnoE '\b(bg|text|border)-(red|blue|green|slate|zinc)-[0-9]{2,3}\b' src` should only list intended uses once the palette was reset.
4. Contrast-check every semantic pair in both themes (css-design-tokens has a script).
5. If tailwind-merge is used, register custom names, or it drops classes it does not know. For example `twMerge('text-body text-ink')` removes `text-body`, because both look like text utilities:

```js
import { extendTailwindMerge } from 'tailwind-merge';
export const twMerge = extendTailwindMerge({
  extend: { theme: { text: ['body'], color: ['surface', 'ink', 'muted', 'action'] } },
});
```

## Report

Give the token table (name, light value, dark value, contrast), the namespaces reset, fonts and how they load, custom utilities and variants, and the checks run. Brand colors and fonts need the user's approval.
