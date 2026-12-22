---
name: tailwind-v4-migration
description: Moves a project from Tailwind CSS 3 to Tailwind 4 with the official upgrade tool, then finds what the tool missed or changed wrongly. Use when upgrading to Tailwind 4, after running npx @tailwindcss/upgrade, when borders turned black, shadows or rounding got smaller, dark mode classes stopped working, safelist or corePlugins are ignored, @apply fails in Vue or Svelte styles, or Sass stopped compiling with Tailwind. For new theme setup see tailwind-theme-setup.
license: MIT
---

# Tailwind v4 migration

The upgrade tool rewrites most class names, but it reports success even when it skipped things. It leaves some old utilities untouched, keeps the JavaScript config with options v4 silently ignores, and can rename words in scripts that were never classes. Plan for a review of its diff, not just a run.

## 1. Check the blockers first

| Question | If yes |
| --- | --- |
| Must the site work in browsers older than Safari 16.4, Chrome 111 or Firefox 128? | Stay on 3.4. v4 depends on `@property` and `color-mix()` |
| Are styles written in Sass, Less or Stylus with Tailwind inside? | v4 does not support preprocessors. Move those files to plain CSS first |
| Do plugins from other authors matter? | Check each one for v4 support |
| Is Node older than 20? | The upgrade tool needs 20 or newer |
| Is there a component library built on Tailwind 3? | Check its v4 release before starting |

At the time of writing the latest release is 4.3.5 (November 2026). Run `npm view tailwindcss version` to see the current one.

## 2. Run the tool on a clean branch

```bash
git switch -c tailwind-v4
npx @tailwindcss/upgrade
git diff --stat
```

The tool refuses to run on a dirty tree; do not force it. Run it **once**. It updates packages, converts `@tailwind` lines to `@import "tailwindcss"`, moves `@layer components` rules to `@utility`, updates PostCSS or adds the CLI package, and renames classes in templates.

When it cannot convert the JavaScript config (plugins, functions, `require`), it keeps the file and adds `@config "../tailwind.config.js";` to the CSS. The site still builds, but read step 3.

## 3. Review what the tool leaves behind

**Config options that v4 ignores without warning:** `safelist`, `corePlugins` and `separator`. Replace safelists with `@source inline(...)`:

```css
@import "tailwindcss";
@source inline("{hover:,}bg-{red,green,blue}-500");
```

There is no replacement for `corePlugins`. Remove the classes from templates instead.

**Old utilities it may not rewrite.** Search for them after the run:

```bash
grep -rnE '\b(bg|text|border|divide|ring|placeholder)-opacity-[0-9]+|\bflex-(grow|shrink)(-0)?\b|\boverflow-ellipsis\b|\bdecoration-(slice|clone)\b|transition-\[[^]]*transform' --include='*.html' --include='*.php' --include='*.js' --include='*.jsx' --include='*.tsx' --include='*.vue' src
```

`bg-black bg-opacity-50` must become `bg-black/50`. `transition-[opacity,transform]` no longer animates `scale-*` or `translate-*`, because those now use the separate `scale` and `translate` properties. Write `transition-[opacity,scale]`.

**False renames in scripts.** The tool renames `shadow`, `rounded`, `blur` and similar words in any string it finds. Check the diff of every `.js` and `.ts` file. A constant such as `const mode = 'blur'` may have become `'blur-sm'`.

**Dynamic class names.** `bg-${color}-500` was never safe and is still not. The tool cannot see these, so renamed scales (`shadow-sm` to `shadow-xs`) inside such code stay old. Map props to full class names.

## 4. Visual changes to check

| v3 behavior | v4 behavior | Fix |
| --- | --- | --- |
| `border` was gray-200 | `currentColor` | Tool adds a compatibility base rule. Better: add colors to each `border` |
| `ring` was 3px blue | 1px `currentColor` | `ring-3 ring-blue-500` |
| `shadow-sm`, `shadow` | Now `shadow-xs`, `shadow-sm` | Same for `rounded`, `blur`, `drop-shadow` |
| `outline-none` hid the outline but kept it in forced colors | Removes it fully | `outline-hidden` keeps the old behavior |
| Buttons had `cursor: pointer` | Browser default | Add a base rule if the design needs it |
| `hover:` applied on touch | Only where hover exists | Do not hide actions behind hover |
| `space-y-*` used sibling selector | Uses `:not(:last-child)` | Prefer `flex flex-col gap-*` |
| Variants stacked right to left | Left to right | Reverse stacks such as `first:*:pt-0` |
| `!p-4` | `p-4!` | Old form still works but is deprecated |
| `bg-[--brand]` | `bg-(--brand)` | |
| `grid-cols-[a,b]` | `grid-cols-[a_b]` | |
| `darkMode: 'class'` | `prefers-color-scheme` by default | `@custom-variant dark (&:where(.dark, .dark *));` when the config is removed |

## 5. Move the config into CSS

When you remove `@config`, port each part, then build and compare:

```css
@import "tailwindcss";
@plugin "@tailwindcss/typography";
@custom-variant dark (&:where(.dark, .dark *));
@custom-variant hocus (&:hover, &:focus-visible);

@theme {
  --color-brand: #0f766e;
  --breakpoint-3xl: 112.5rem;
  --spacing-18: 4.5rem;
}

@utility container {
  margin-inline: auto;
  padding-inline: 1rem;
}
```

- Write breakpoints in `rem` like the defaults. A breakpoint in `px` mixed with `rem` ones can be sorted in the wrong order, so `3xl:` rules come before `md:` rules and lose.
- `theme('colors.brand')` becomes `var(--color-brand)`. In media queries, where variables do not work, use `--theme(--breakpoint-md)`.
- `resolveConfig()` is gone. Read values in scripts with `getComputedStyle(document.documentElement).getPropertyValue('--color-brand')`.
- Colors defined as `rgb(var(--x) / <alpha-value>)` keep working, but new ones can be plain colors; opacity modifiers use `color-mix()`.

## 6. Framework details

- **Vite:** use `@tailwindcss/vite` instead of PostCSS.
- **PostCSS (Next.js, Laravel Mix and others):** plugin `@tailwindcss/postcss`. Remove `autoprefixer` and `postcss-import`; v4 does both.
- **Next.js with Turbopack:** version 4.3.4 added `@tailwindcss/turbopack`. Read its README for the current `next.config` setup before switching.
- **Vue, Svelte, Astro style blocks and CSS modules** are built separately. Add `@reference "../app.css";` at the top before using `@apply` or `@variant`, or use the CSS variables directly.
- **Monorepos:** set the scan root with `@import "tailwindcss" source("../src");` and add packages with `@source`. Folders in `.gitignore` are not scanned.

## 7. Prove it

1. Build, and compare the size of the output CSS. A much smaller file usually means missing sources.
2. Screenshot every page type at phone and desktop width, before and after, light and dark. Look closely at borders, focus rings, shadows, rounded corners and spacing in stacks.
3. Test hover-only features on a touch device.
4. Click through dialogs, menus and forms: Preflight changed `dialog` margins and the `hidden` attribute now wins over `flex` or `block`.

## Report

List what the tool changed, what you fixed by hand (with the search used), config options that were dropped and how they were replaced, the visual differences found and accepted, and any plugin or browser that blocks the move. Deploying needs the user's approval after they have seen the screenshots.
