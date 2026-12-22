---
name: tailwind-component-design
description: Builds reusable Tailwind components with variants, sizes and states that stay readable and overridable, without @apply sprawl or class soup. Use when buttons, badges or cards are copy-pasted with slightly different classes, a className prop does not override a default, classes built with template strings are missing in production, conditional classes are a mess, or someone asks for cva, tailwind-merge or a component API. For theme tokens see tailwind-theme-setup.
license: MIT
---

# Tailwind component design

Long class lists are not the problem; duplicated and conflicting ones are. Put each design decision in one place, keep class names complete so the scanner finds them, and decide how callers may override.

## 1. Choose where the component lives

| Situation | Use |
| --- | --- |
| React, Vue, Svelte, Blade or Twig components available | A template component with class maps |
| A few repeated pieces in plain HTML or a CMS | `@utility` or a class in `@layer components` |
| Third-party markup you cannot change | `@apply` on their selectors |
| One-off layout | Utilities in place, no component |

Do not make `@apply` your component system. It hides the design behind names, cannot take variants from the caller, and in Vue or Svelte style blocks needs `@reference` in every file.

## 2. Keep class names complete

The scanner reads files as plain text. It never runs code.

```jsx
// Wrong: bg-red-600 never appears in the source, so it is not generated.
<span className={`bg-${tone}-600`} />

// Right: every full class is written out.
const tones = { danger: 'bg-red-600 text-white', success: 'bg-green-700 text-white' };
<span className={tones[tone]} />
```

Classes coming from a CMS or database are also invisible. List them with `@source inline(...)`, or map stored values like `danger` to classes in code.

## 3. Variants with a class map

`class-variance-authority` (`cva`) is a small helper for this. The structure is what matters:

```js
import { cva } from 'class-variance-authority';

export const button = cva(
  'inline-flex items-center justify-center gap-2 rounded-md font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 disabled:pointer-events-none disabled:opacity-50',
  {
    variants: {
      intent: {
        primary: 'bg-action text-on-action hover:bg-action-hover focus-visible:outline-action',
        secondary: 'border border-line bg-surface text-ink hover:bg-surface-raised',
        danger: 'bg-danger text-white hover:bg-danger-hover',
      },
      size: { sm: 'h-8 px-3 text-sm', md: 'h-10 px-4', lg: 'h-12 px-6 text-lg' },
    },
    defaultVariants: { intent: 'primary', size: 'md' },
  },
);
```

- Variants describe meaning (`danger`), not looks (`red`).
- Each property should come from one place. If both base and variant set padding, the result depends on stylesheet order, not class order.
- States live with the variant: hover, focus, disabled, `aria-invalid:`, `aria-expanded:`. Styling by ARIA state keeps the visual and the accessible state in sync.
- Do not use `disabled:pointer-events-none` on links styled as buttons. A disabled link should not be a link.

## 4. Let callers override safely

In CSS, the class written later in the HTML does **not** win; the rule later in the stylesheet wins. `px-4 px-6` gives whichever Tailwind outputs last. To let a `className` prop override defaults, merge:

```js
import { twMerge } from 'tailwind-merge';
export const cn = (...parts) => twMerge(parts.filter(Boolean).join(' '));
// cn(button({ size: 'sm' }), className)
```

- tailwind-merge only knows the default theme. Register your own names with `extendTailwindMerge`, or it removes classes it thinks conflict, such as a custom `text-body` next to `text-ink`. See tailwind-theme-setup.
- Decide what callers may change. Spacing and width from outside are fine. Colors usually should come from a variant, so the design stays consistent.
- Margin belongs to the parent layout, not the component. A button with built-in `mt-4` is wrong everywhere else.

## 5. Readable markup

- Order classes the same way everywhere. The official Prettier plugin `prettier-plugin-tailwindcss` sorts them; add it once and stop discussing order.
- Group long lists by concern on several lines in a class map, not inline in JSX.
- Repeated parent-driven styles go on the parent: `*:` and `has-` variants, or `group-*` and `peer-*`, instead of the same five classes on every child.
- Extract a component when markup repeats three times or carries behavior. Do not extract a component for every `div`.

## 6. Accessibility built in

- A component that looks like a button must be a `<button type="button">`, or an `<a href>` when it navigates.
- Focus styles on every interactive variant, visible in both themes: `focus-visible:outline-2`. Never only `outline-none`.
- Icon-only buttons take a required label prop and render it as `aria-label` or hidden text.
- Text inside fixed heights (`h-10`) clips at 200% zoom or with long translations. Prefer `min-h-10` with vertical padding.

## 7. Check

1. Build for production and confirm every variant appears in the CSS: render a page that shows all combinations, with long text, an icon, disabled and loading states.
2. Search for leftovers: `grep -rnE 'className=\{`[^`]*\$\{' src` finds template-string classes.
3. Tab through the variant page in light and dark mode.
4. Try overrides: `<Button className="w-full px-8">` must give full width and the new padding.

## Report

Describe the component API (variants, sizes, allowed overrides), where the class maps live, what was removed or merged, and the test page. Changing how existing buttons look needs the user's approval.
