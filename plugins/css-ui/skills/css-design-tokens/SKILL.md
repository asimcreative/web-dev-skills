---
name: css-design-tokens
description: Extracts and names color, spacing, type, radius and shadow tokens for a project, and replaces scattered values with CSS custom properties. Use when a codebase has dozens of near-identical grays or paddings, a rebrand needs one place to change, designers and code use different names, a Figma palette must become variables, or token contrast must be checked. Includes a contrast script. For Tailwind 4 @theme syntax see tailwind-theme-setup.
license: MIT
---

# CSS design tokens

Tokens fail in two ways. They copy every old value into a variable, so nothing is simpler, or they are named after looks (`--light-blue`), so the first rebrand makes the names lie. Count first, then decide.

## 1. Take inventory

```bash
grep -rhoiE '#[0-9a-f]{3,8}\b|(rgb|hsl|oklch)a?\([^)]*\)' --include='*.css' --include='*.scss' src | tr 'A-F' 'a-f' | sort | uniq -c | sort -rn | head -60
grep -rhoE '(padding|margin|gap)[a-z-]*:\s*[^;}]+' --include='*.css' --include='*.scss' src | sort | uniq -c | sort -rn | head -60
grep -rhoE '(border-radius|box-shadow|font-size|z-index):\s*[^;}]+' --include='*.css' --include='*.scss' src | sort | uniq -c | sort -rn | head -60
```

Search templates too, for inline styles and arbitrary utility values. Show the user the list in groups, such as "14 grays, 9 of them used fewer than 5 times". Agree which values merge **before** editing, because merging colors changes how the product looks.

## 2. Use layers of names

| Layer | Example | Who uses it |
| --- | --- | --- |
| Base: raw values | `--blue-600`, `--gray-600` | Only other tokens |
| Role: meaning | `--color-action`, `--color-text-muted` | Components |
| Component: exceptions | `--button-radius` | One component, only when needed |

Components never touch base colors. That single rule is what makes dark mode or a rebrand a change in one file.

Pair every surface with its text: `--color-action` and `--color-on-action`. A pair can be contrast-checked; a lone color cannot. Name states as suffixes (`-hover`, `-disabled`). Avoid names tied to a place, such as `--homepage-title-color`.

## 3. Write them

```css
:root {
  --blue-600: oklch(0.51 0.16 255);
  --blue-700: oklch(0.44 0.15 255);
  --gray-600: oklch(0.5 0.02 255);

  --color-action: var(--blue-600);
  --color-action-hover: var(--blue-700);
  --color-on-action: #fff;
  --color-text-muted: var(--gray-600);

  --space-1: 0.25rem;
  --space-2: 0.5rem;
  --space-4: 1rem;
  --space-8: 2rem;

  --radius-control: 0.375rem;
  --z-dropdown: 10;
  --z-sticky: 20;
  --z-toast: 30;
}
```

- In `oklch`, the same lightness number looks about equally light across hues, which makes scales easier. Some values lie outside sRGB and are mapped to a nearby color, so check what is really displayed.
- Seven to ten spacing steps cover most products. Use `rem` for type and spacing, `px` for hairlines.
- Derive only small variations, such as `color-mix(in oklab, var(--color-action) 12%, transparent)` for a tint. Text colors should be fixed and checked.

## 4. Traps

- **Aliases resolve early.** `--color-action: var(--blue-600)` on `:root` is computed on `:root`. Redefining `--blue-600` on `.theme-b` changes nothing below it. Redefine the role token in the theme block.
- **A typo gives no error.** `var(--colr-action)` is invalid only when the value is computed. The property then takes its inherited or initial value, not the value of an earlier rule. Lint for unknown names.
- **Not allowed in media queries.** `@media (width >= var(--bp-md))` never matches. Keep breakpoints in the build tool or as documented numbers.
- **Unitless zero.** `calc(100% - var(--gap))` is invalid if `--gap` is `0`. Write `0px`.
- **No smooth change.** A custom property switches abruptly in an animation unless it is registered with `@property`.
- **Sass functions need real values.** `darken(var(--x), 10%)` fails at build time. Use `color-mix()`.

## 5. Check contrast

[scripts/contrast.mjs](scripts/contrast.mjs) reads pairs of hex colors, text first, and exits with code 1 if any fail:

```bash
node scripts/contrast.mjs "#59636e/#ffffff" "#a3adb8/#14181d" "#8a94a0/#ffffff@3"
```

The default minimum is 4.5. Add `@3` for large text (24 px, or 18.66 px bold), icons and control borders. When tokens use `oklch`, get the displayed hex value from the browser's color picker.

## 6. Replace in safe steps

1. Add the token file. Nothing uses it yet, so nothing changes.
2. Replace exact matches only, one property type at a time. Screenshots must be identical.
3. Merge near values in a separate commit, with before and after images for approval.
4. Add a lint rule so raw values do not return. In stylelint, `color-no-hex` with the token file excluded is a good start.
5. Delete tokens nobody uses.

If tokens come from a design tool, choose one source of truth and generate the other side. The Design Tokens Community Group format (JSON with `$value` and `$type`) is the common exchange format. Check its current version and what the user's tool really exports.

## Report

Give the counts before and after, the token table with roles and contrast results, the values that were merged and where that shows, what was left alone, and how to add a new token. Get approval for every merge that changes a visible color or size.
