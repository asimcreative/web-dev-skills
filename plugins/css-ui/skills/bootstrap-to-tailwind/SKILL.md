---
name: bootstrap-to-tailwind
description: Replaces Bootstrap with Tailwind CSS 4 page by page, running both side by side without style clashes, and replaces Bootstrap's JavaScript components. Use when moving a Bootstrap 4 or 5 site, Laravel or WordPress theme to Tailwind, when Tailwind classes lose to Bootstrap, the layout jumps after adding Tailwind's Preflight, or modals, dropdowns and collapses stop working after Bootstrap JS is removed.
license: MIT
---

# Bootstrap to Tailwind

A full rewrite in one go stalls halfway. A gradual move fails differently: two resets fight, Bootstrap's unlayered CSS beats Tailwind's layered utilities, and the breakpoints do not match. Set up the coexistence carefully, then convert one page or component at a time.

## 1. Inventory

- Bootstrap version (`npm ls bootstrap`, or the comment at the top of the CSS file) and whether it is customized through Sass variables.
- Bootstrap JavaScript in use: search for `data-bs-` (v5) or `data-toggle` (v4), and for `new bootstrap.` in scripts.
- Third-party plugins that expect Bootstrap markup: date pickers, select boxes, table plugins.
- Page types and their traffic, to choose the order.

```bash
grep -rhoE 'data-bs-(toggle|target|dismiss)="[a-z]+"' --include='*.html' --include='*.php' --include='*.blade.php' . | sort | uniq -c
grep -rhoE 'class="[^"]*"' --include='*.html' --include='*.php' --include='*.blade.php' . | tr ' "' '\n\n' | grep -E '^(col|row|container|btn|card|nav|modal|form|d|m[trblxy]?|p[trblxy]?)-?' | sort | uniq -c | sort -rn | head -50
```

## 2. Run both without clashes

Load Tailwind **without Preflight** and with a prefix while Bootstrap is present. Bootstrap's Reboot already resets the page, and two resets shift spacing everywhere.

```css
@layer theme, base, bootstrap, components, utilities;
@import "bootstrap/dist/css/bootstrap.min.css" layer(bootstrap);
@import "tailwindcss/theme.css" layer(theme) prefix(tw);
@import "tailwindcss/utilities.css" layer(utilities) prefix(tw);
```

- Classes are then written `tw:flex tw:md:grid`. Prefixes stop name clashes such as `container`, `collapse`, `hidden`, `invisible` and `visible`, which exist in both.
- **Put Bootstrap in a layer.** Loaded with `<link>`, it is unlayered and beats every Tailwind utility, so `tw:p-4` loses to `.btn` padding.
- Bootstrap's own utilities use `!important`. In an early layer they become stronger than important rules in later layers. Remove Bootstrap utility classes from an element when you convert it, do not fight them.
- When the last Bootstrap page is gone, switch to `@import "tailwindcss";` and remove the prefix with a search and replace.

## 3. Match the breakpoints

| Bootstrap 5 | Width | Tailwind 4 default | Width |
| --- | --- | --- | --- |
| `sm` | 576px | `sm` | 40rem (640px) |
| `md` | 768px | `md` | 48rem (768px) |
| `lg` | 992px | `lg` | 64rem (1024px) |
| `xl` | 1200px | `xl` | 80rem (1280px) |
| `xxl` | 1400px | `2xl` | 96rem (1536px) |

Mixed pages look broken between 992 and 1024 px if the names are mapped one to one. During the move, set Tailwind's breakpoints to Bootstrap's values in `@theme` (`--breakpoint-sm: 36rem; --breakpoint-lg: 62rem; --breakpoint-xl: 75rem; --breakpoint-2xl: 87.5rem;`). Change them later in one step, with screenshots.

## 4. Translate patterns, not classes

| Bootstrap | Tailwind approach |
| --- | --- |
| `.container` | `mx-auto max-w-7xl px-4` (choose one width, not five steps) |
| `.row` with `.col-md-4` | `grid gap-6 md:grid-cols-3`. No negative margins, no gutters on columns |
| `.d-flex .justify-content-between` | `flex justify-between` |
| `.mt-3` (1rem) | `mt-4`. Bootstrap's spacing steps 1 to 5 are 0.25, 0.5, 1, 1.5 and 3rem |
| `.btn .btn-primary` | One button component with variants; see tailwind-component-design |
| `.form-control`, `.is-invalid` | Styled inputs with `aria-invalid:` variants, or the `@tailwindcss/forms` plugin |
| `.visually-hidden` | `sr-only` |
| `.text-truncate` | `truncate` |
| `.table-responsive` | `overflow-x-auto` wrapper; see html-tables-responsive |

Convert the grid to real grid, not to a 12-column imitation. Most pages need two or three column patterns.

## 5. Replace Bootstrap JavaScript

| Bootstrap | Native replacement |
| --- | --- |
| Modal | `<dialog>` with `showModal()`; see html-native-dialogs |
| Dropdown | `popover` with a button, anchor positioning where supported |
| Collapse, accordion | `<details>` and `<summary>`, with `name` for one-at-a-time |
| Offcanvas | `<dialog>` styled as a side panel |
| Tooltip | Visible text or a toggletip with `popover`; tooltips on hover alone fail on touch |
| Toast | A live region (`role="status"`) |
| Carousel | Scroll snap with buttons, or remove the carousel |
| Scrollspy | IntersectionObserver |

Keep Bootstrap JS loaded until the last `data-bs-` attribute is gone. Removing it early breaks every page that still uses it, often only on mobile menus. Check plugins that call `$.fn.modal` or `bootstrap.Modal`.

## 6. Order of work

1. Shared shell first: header, footer, navigation. They appear on every page, so mixed styles show at once.
2. Then one page type at a time, starting with simple, high-traffic pages.
3. Forms and checkout last, with extra testing, because validation states and plugins are tied to Bootstrap markup.
4. After each step, screenshot the converted pages and two unconverted ones at 375, 768, 1024 and 1440 px.
5. Finally remove Bootstrap CSS and JS, Sass build steps for it, and the prefix. Compare the bundle sizes.

## Report

Show the inventory, the coexistence setup, the order of pages, the JavaScript replacements with their keyboard behavior, and screenshots per step. Give the CSS and JS size before and after. Removing Bootstrap from production needs the user's approval after the last page is checked.
