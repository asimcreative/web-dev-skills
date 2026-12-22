---
name: css-modern-features
description: Decides whether a newer CSS or HTML feature can be used in a project, based on Baseline status and the project's real browser list, and writes the fallback when needed. Use when someone asks "can I use" anchor positioning, :has, @scope, view transitions, popover, subgrid or similar, when a feature works in Chrome but not Safari or Firefox, when choosing a browserslist, or when replacing a JavaScript library with native CSS. Includes a Baseline lookup script.
license: MIT
---

# CSS modern features

The usual mistake is deciding from memory or from one browser. Support changes monthly, "works in Chrome" says nothing about Safari on iPhones, and a missing feature can either fail quietly or break the page. Look it up, then decide by what happens without it.

## 1. Know the audience

Ask for the browser list before deciding:

- Analytics for the last 90 days: share of Safari on iOS, Samsung Internet, Firefox, and anything older than two years.
- A `browserslist` entry in `package.json` or `.browserslistrc`, if there is one. Check what it resolves to: `npx browserslist`.
- Contract rules: some public sector or enterprise clients name exact versions.
- Embedded browsers: in-app browsers of social apps, kiosks, smart TVs, and the WebView inside a mobile app are often older.

Without data, the safe default is Baseline widely available, which means supported in all major browsers for at least 30 months.

## 2. Look up the status

[scripts/baseline.mjs](scripts/baseline.mjs) reads the web-features data, the same data the Baseline labels on MDN come from:

```bash
node scripts/baseline.mjs anchor-positioning scope subgrid
node scripts/baseline.mjs --search popover
```

It prints the status, the first version of each browser and which browsers are missing. [references/support-2026-12.md](references/support-2026-12.md) has a snapshot of about 50 features. It is a starting point only; rerun the script for anything you will depend on.

Then read the MDN compatibility table for the exact **value** you need. A property can be Baseline while one of its values is not. Examples from December 2026: `text-wrap` is widely available but `pretty` is not in Firefox; `overscroll-behavior` works, but its newer `chain` value is missing in Safari.

## 3. Decide by failure mode

| Without the feature | Example | Decision |
| --- | --- | --- |
| Nothing visible is lost | `text-wrap: pretty`, `scrollbar-gutter`, view transitions | Use it freely |
| Slightly worse look, still usable | `:has()` for a nicer focus style, `@starting-style` | Use it with a plain default |
| Layout or content breaks | Anchor positioning for a menu, `@container` for the only layout | Use only if the audience has it, or ship a fallback |
| Function lost (cannot open, submit, read) | Popover as the only way to open navigation, `dialog closedby` for closing | Needs a tested fallback or a polyfill |

Content and actions must never depend on a newly available feature without a fallback, unless the audience data says everyone has it.

## 4. Write fallbacks that work

- **Order of declarations.** For values, write the old one first and the new one second. Browsers drop what they do not understand:

```css
.panel {
  inline-size: 90%;
  inline-size: min(90%, 40rem);
  background: #f2f4f7;
  background: light-dark(#f2f4f7, #1e242b);
}
```

- **`@supports` for groups.** Use it when several rules only make sense together:

```css
.menu { position: absolute; inset-block-start: 100%; inset-inline-start: 0; }

@supports (position-area: block-end) {
  .menu {
    inset: auto;
    margin: 0;
    position-anchor: --menu-button;
    position-area: block-end span-inline-end;
    position-try-fallbacks: flip-block;
  }
}
```

The `inset: auto` reset matters. Without it the fallback's `inset-block-start: 100%` still applies inside the anchored area and pushes the menu away, which only shows in the newest browsers.

- **Selectors.** `@supports selector(:has(a))` tests a selector. A selector list that contains one unknown selector is dropped entirely, so never put `:has()` and old selectors in the same list. `:is()` and `:where()` are forgiving and do not have this problem.
- **At-rules.** An unknown at-rule is skipped with all its content. For example a whole `@scope` block disappears in an old browser. Keep the base styles outside it.
- **Scripts.** Test the API, not the browser: `if ('showPopover' in HTMLElement.prototype)`. Never read the user agent string to choose features.
- **Polyfills.** Load them only when the test fails, and only for function, not looks. Check that the polyfill is maintained and covers the parts you use.

## 5. Use the build tools carefully

- PostCSS tools and Lightning CSS can lower nesting, color functions and media query ranges for older browsers, using the browserslist. They cannot lower layout features such as container queries, anchor positioning or `:has()`.
- Tailwind 4 needs Safari 16.4, Chrome 111 and Firefox 128 or newer, because it relies on `@property` and `color-mix()`. That is a fixed floor for any Tailwind 4 project.
- Stylelint with a compatibility plugin can warn when a feature is newer than the chosen target. Check which plugin is maintained before adding one.

## 6. Replace a script library with native features

Good candidates today: modal dialogs (`dialog`), menus and toggletips (`popover`, with anchor positioning where supported), accordions (`details` with `name`), sticky headers, scroll snapping for simple carousels, smooth page transitions. Before removing the library, list what it did beyond looks: focus return, scroll locking, escape handling, outside-click closing, announcements. Each must have a native or written replacement. See html-native-dialogs.

## 7. Test without the feature

Test in the oldest browser in the agreed list. To see a fallback in a current browser, temporarily break the new code, for example rename `position-area` to `x-position-area` or the `@supports` condition to a property that does not exist. Also test Safari on a real iPhone, since iOS browsers all use Safari's engine.

## Report

For each feature give the Baseline status with the date checked, the user's audience share without it, what those users see, and the fallback. When analytics are missing, say so and state the default you assumed.
