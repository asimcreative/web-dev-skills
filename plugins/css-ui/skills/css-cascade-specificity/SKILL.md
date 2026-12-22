---
name: css-cascade-specificity
description: Explains why a CSS rule loses, and restructures styles with cascade layers, :where and @scope so that !important is no longer needed. Use when a style "is not applying", overrides need longer and longer selectors, a plugin or framework beats your CSS, !important fights !important, or adding @layer made a reset win over everything. For deleting dead rules see css-legacy-cleanup.
license: MIT
---

# CSS cascade and specificity

Specificity wars start when someone wins a fight by adding weight instead of changing the order. Specificity is only the fifth thing the browser compares, so learn where the fight is really decided.

## 1. The order the browser uses

1. **Origin and importance:** running transitions, then `!important` rules, then animations, then normal author rules.
2. **Shadow context:** normal page styles beat a web component's own `:host` rules.
3. **Inline `style`** beats normal rules from any layer.
4. **Layers:** for normal rules, later layers win and **unlayered CSS beats every layer**. For `!important` it is the reverse: the first layer wins and unlayered is weakest.
5. **Specificity:** IDs, then classes, then types.
6. **Scope proximity,** for rules inside `@scope`.
7. **Source order.**

Consequences that surprise people:

- A one-class rule outside any layer beats `#a #b .c` inside a layer.
- An animation beats normal rules, whatever their specificity. An element stuck at `opacity: 1` may have `animation-fill-mode: forwards`.
- Putting only your own code in a layer makes it lose to all unlayered plugin CSS.

## 2. Diagnose one losing rule

In the Elements panel, find the property under Computed and open it to see all candidates.

| What you see | Cause |
| --- | --- |
| Rule not listed at all | Selector does not match, file not loaded, or an earlier syntax error swallowed the rule |
| Listed with a warning icon | Invalid value or unsupported property |
| Struck out, winner is in no layer | Your rule is layered, theirs is not |
| Struck out, winner has `!important` | Find out why it is there before answering with another one |
| Applied, but nothing changes | The property has no effect here, for example `width` on an inline element |
| Right after a hard reload, wrong after navigation | Order depends on which style chunk loaded first |

## 3. Specificity facts worth checking

| Selector | Weight |
| --- | --- |
| `:where(...)` | 0, always |
| `:is(...)`, `:not(...)`, `:has(...)` | The heaviest selector in the list, even if another one matched |
| Nested `&` | Like `:is()` of the parent list. `#nav, .menu { & a {} }` gives every `a` the weight of an ID |
| `:nth-child(2 of .x)` | One class, plus the heaviest selector in the list |
| `[id="x"]` | A class, not an ID. Useful against markup you cannot change |

## 4. Set up layers

Declare the order once, first thing in the main stylesheet:

```css
@layer reset, vendor, base, components, utilities;

@import url("vendor/datepicker.css") layer(vendor);

@layer base {
  :where(a) { color: var(--link); }
}

@layer components {
  .card { padding: 1rem; }
}

@layer utilities {
  .hidden { display: none; }
}
```

- Layer order is fixed by **first mention**. If another file or chunk loads earlier and names `components`, your order line comes too late. Put the order in the first stylesheet, or in a small inline `<style>` in the head.
- `@import` must come before all other rules. Only `@charset` and `@layer` order statements may precede it.
- Vendor CSS loaded with `<link>` is unlayered, so it beats your layers. Import it into a layer, or keep the rules that must win outside layers.
- Vendor CSS full of `!important` becomes **stronger** in an early layer. Override it with `!important` in a layer declared even earlier.
- Cascade layers have been widely available since September 2024.

## 5. Remove !important without breakage

1. Count and record: `grep -rnoE '!\s*important' --include='*.css' --include='*.scss' src | wc -l`.
2. Sort them. **Keep** the ones in utilities (`.hidden`), reduced-motion resets, print rules, and overrides of inline styles written by a script you do not own.
3. Import **all** project CSS into one `legacy` layer in a single step, so its internal order stays the same. Then move one component at a time into the new layers after it.
4. In each component, remove `!important` and compare screenshots. If something changes, find the rule it was fighting and fix that one.
5. Shorten selectors: `body .page #sidebar ul li a.link` becomes `.sidebar-link`.
6. Lint so that it stays clean. In stylelint use `declaration-no-important`, `selector-max-id`, and a `selector-max-specificity` that the code passes today. Lower it over time.

Do not leave some project files unlayered during the move. Unlayered CSS wins, so the files you have not touched would suddenly beat the ones you have.

## 6. Scope

`@scope` became available in all major browsers in March 2026. It limits where rules reach and adds proximity:

```css
@scope (.article) to (.embed) {
  a { text-decoration: underline; }
  :scope { max-inline-size: 65ch; }
}
```

Links inside `.embed` are not touched, and with nested themes the nearest scope wins a tie. It is not isolation: outside rules still get in, and inherited values pass the lower limit. Older browsers skip the whole block, so use it for refinement, or keep a build-time tool such as CSS modules.

`all: revert-layer` drops back to the previous layer. It is useful for opting one element out of a component's styles.

## Report

State which step of the cascade decided the case, the smallest change that fixes it, and the pages checked. For a restructuring, give the layer order, the number of `!important` before and after, those kept with reasons, and any vendor file still outside the layers.
