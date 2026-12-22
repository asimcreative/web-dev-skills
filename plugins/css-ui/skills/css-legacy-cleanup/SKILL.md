---
name: css-legacy-cleanup
description: Finds and safely removes unused, duplicated and overridden CSS in an old stylesheet, theme or framework build, with proof that nothing visible changed. Use when a CSS file is hundreds of kilobytes, nobody dares delete a rule, coverage shows most CSS unused, the same color or button is defined ten times, or a site still ships a full framework for a few components. For specificity fights see css-cascade-specificity.
license: MIT
---

# CSS legacy cleanup

Coverage tools say a rule is unused on the pages you opened, in the states you clicked. Error messages, print, empty carts, admin-only screens and rules matched by classes built in JavaScript are all "unused" until the day they are needed. Gather evidence from several sources and delete in small steps.

## 1. Measure the starting point

- Size of each stylesheet, raw and compressed, and how many pages load it.
- Number of rules and of `!important`. Stylelint or a simple count works:

```bash
for f in $(find public -name '*.css' -not -path '*/vendor/*'); do printf '%8s %6s %s\n' "$(wc -c < "$f")" "$(grep -o '{' "$f" | wc -l)" "$f"; done | sort -rn | head -20
```

- A list of the page types and states that matter. Ask the user for them, including admin, email preview and print views.
- Before screenshots of every item on that list, at a phone and a desktop width.

## 2. Collect evidence of use

Use at least two sources. Each one misses things the other finds.

1. **Coverage** in developer tools (More tools, Coverage). Record while you go through the page list and open menus, dialogs, errors and empty states. Export the result. Treat it as "used for sure" and "maybe unused", never "unused".
2. **Static search.** For each class from the "maybe" list, search all templates, scripts, CMS content and the database:

```bash
grep -rnF 'promo-banner' --include='*.php' --include='*.html' --include='*.twig' --include='*.blade.php' --include='*.js' --include='*.ts' --include='*.jsx' --include='*.tsx' --include='*.vue' . --exclude-dir=node_modules --exclude-dir=vendor
```

Also search for the **prefix**. Code such as `'status-' + state` builds class names that a full-name search never finds. Search stored content too: editors paste classes into posts and page builders save them in the database.

3. **Live probes,** for doubtful rules on a busy site. Add a tiny background image to the rule and watch the access log for a few weeks:

```css
.promo-banner { background-image: url("/css-probe/promo-banner.gif"); }
```

Browsers fetch it only when an element actually matches and is shown. No request in a month of real traffic is strong evidence. Remove the probes afterwards.

4. **PurgeCSS or a similar tool** in report mode only, with every template path in `content`. Read its list, do not let it write the production file until you have reviewed the safelist: dynamic classes, state classes added by libraries (`is-open`, `swiper-*`, `select2-*`), and CMS classes.

## 3. Find duplicates and dead overrides

- Stylelint rules `no-duplicate-selectors`, `declaration-block-no-duplicate-properties` and `declaration-block-no-shorthand-property-overrides` find exact duplicates.
- Values repeated many times become tokens; see css-design-tokens.
- A rule that is always overridden shows struck out in the Styles panel on every page where its selector matches. Note it with the page, then check the other pages that use the class.
- Several versions of the same component (`.btn`, `.button`, `.btn-new`) usually mean the team did not trust the old one. Pick one, map the others to it, and change templates later.

## 4. Remove in safe steps

1. Move doubtful rules to a separate file loaded **after** the main one, so their order does not change. Ship it. Nothing should change.
2. Delete one group at a time, such as one component or one old page section. One commit per group, with the evidence in the message.
3. After each group, compare screenshots for the whole page list. Tools such as Playwright's `toHaveScreenshot` or BackstopJS make this repeatable; at minimum compare by eye.
4. Keep the deleted CSS findable in version control. If a page breaks later, the commit tells you what to restore.
5. Leave anything you cannot prove in place, and list it.

Never delete rules from a vendor or framework file in place. The next update brings them back. Instead remove the import of unused parts, or build a smaller bundle from the framework's own sources.

## 5. Typical big wins

- A full framework loaded for a few components. Import only the needed parts, or replace them; see bootstrap-to-tailwind.
- Icon fonts with hundreds of glyphs for twenty icons. Use inline SVG or a subset.
- Page-builder or plugin CSS loaded on every page. In WordPress, dequeue it where it is not used, and test the pages that do use it.
- Old browser hacks: `-webkit-box`, `-ms-` prefixes, `zoom: 1`, `*property` and `_property` hacks, filters for old Internet Explorer. They are safe to remove for any browser list from the last five years.
- `@font-face` rules for weights no rule uses. Each one may be a download.

## 6. Do not break performance

Moving rules between files changes what is render-blocking. Keep critical styles where they were, compare Largest Contentful Paint and layout shift before and after, and check the first paint on a slow connection. A smaller file that loads later can be worse.

## Report

Give sizes and rule counts before and after, which evidence each deletion relied on, the pages and states checked, the safelist, and everything left because it could not be proven unused. Deleting probe rules, vendor files or CMS classes on a live site needs the user's approval.
