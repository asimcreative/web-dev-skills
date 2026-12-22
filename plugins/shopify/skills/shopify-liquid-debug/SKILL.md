---
name: shopify-liquid-debug
description: Traces why Shopify Liquid prints nothing, the wrong value or a "Liquid error" and fixes the cause instead of the symptom. Use when a variable is empty, a metafield shows raw JSON, an if condition is always true or false, a loop stops at 50 items, a price is 100 times too large, a snippet loses its variables, or the page works in preview but not on the live store.
license: MIT
---

# Shopify Liquid debugging

Liquid rarely stops with an error. It prints an empty string and goes on, so guessing wastes hours. Find the first point where the value is wrong, then fix that point.

## 1. Confirm you are looking at the right thing

Many "Liquid bugs" are a different file or theme. Check in this order:

1. Which theme is served? In the browser console, `Shopify.theme.id` and `Shopify.theme.role`.
2. Which template? Add `<!-- {{ template }} -->`. An alternate template such as `product.preorder` ignores edits to `product.json`.
3. Which section instance? The wrapper `id` looks like `shopify-section-template--123__main`. The type comes from the template JSON, not from the visible heading.
4. Is the setting or value saved? Open the JSON in `templates/` or the resource in the admin.
5. Is it cached or rewritten by JavaScript? Compare "View source" with the element inspector. If the source is right, the problem is a script or an app, not Liquid.

## 2. Look at the value

Test an expression without editing any file:

```bash
shopify theme console --url /products/some-handle
```

Then type `product.metafields.custom.material` or `product.variants.size`. Or print it in a development theme:

```liquid
<pre>{{ product.options_with_values | json | escape }}</pre>
```

- Never leave dumps in a live theme. `product | json` shows more product data than the shop may want public, and it is slow.
- Some objects print only a class name, such as `ProductDrop`. The object is there, and you still need one of its properties.
- Walk from left to right: `product`, then `product.metafields.custom`, then the key. Stop at the first blank step.

## 3. Match the symptom

| Symptom | Likely cause | Fix |
|---|---|---|
| Metafield prints JSON or an ID | Object printed without its value | `.value`, or `metafield_tag` for rich text |
| Metafield is empty | Wrong namespace or key, no value on this product, or draft metaobject entry | Copy namespace and key from the definition |
| `if x` is true for an empty string | Only `nil` and `false` are falsy in Liquid. `''`, `0` and empty arrays are true | Compare with `!= blank`, or check `size > 0` |
| `a and b or c` gives the wrong result | Conditions run right to left, and brackets are not allowed | Nest `if` tags, or assign a flag first |
| Loop stops at 50 | `for` without `paginate` | Add `paginate`, see the limits in the docs |
| Price shows 249900 | Money is in minor units | `money` filter |
| `5 \| divided_by: 2` gives 2 | Whole number division | `divided_by: 2.0` |
| Number compare fails | The value is a string, for example from `split` or a text metafield | `plus: 0` first |
| `contains` never matches | It works on strings and arrays of strings, not objects | `map` to handles first |
| Variable empty in a snippet | `render` has its own scope | Pass it: `render 'card', product: product` |
| Variable empty in a theme block | Blocks do not see variables of the section | `closest.product`, or a static block with parameters |
| Filter on a `render` argument is ignored | Filters are not supported there | `assign` first, then pass the variable |
| `translation missing: en.x` | Key not in the locale file, or in the schema locale file | Add it to `locales/en.default.json` |
| `section.index` is blank | It is `nil` in the editor and in fetched sections | Handle `nil` as its own case |

## 4. Read real errors

- `Liquid error (sections/x line 12)` means a wrong value reached a filter. The line can be inside a file included from there.
- `Could not find asset snippets/x.liquid` means the snippet was not pushed, or its name has a typing mistake.
- A page with a missing piece and no message often has an HTML mistake: an unclosed tag or an unquoted attribute. Run the output through an HTML validator.
- `all_products[handle]` works for 20 different handles per page. Use a product list setting or a collection for more.

Run `shopify theme check` before a long hunt. `UndefinedObject`, `MissingTemplate`, `UnusedAssign` and `TranslationKeyExists` often point straight at the cause.

## 5. Works in one place, not in another

| Works here | Fails there | Compare |
|---|---|---|
| Preview | Live | Theme ID, app blocks and settings are per theme |
| First load | After changing variant or filter | The fetched section has no `section.index`, and scripts did not run again |
| One product | Another | Template suffix, blank metafield, single-variant product, sold-out variant |
| One language | Another | Translated handles, missing locale keys, a string compared with translated text |
| Your account | Guests | `customer` is `nil`, B2B catalogue, market prices |

Never compare against a visible label such as `option.name == 'Size'`. It is translated. Compare the position, or a handle or metafield.

## 6. Bisect when nothing fits

Copy the file on a development theme. Cut it to the smallest part that still fails: one product, one loop, no snippets. Add lines back until it breaks. For "it worked last week", check out older theme versions in Git and repeat.

## 7. Fix and prove

Fix the cause. Do not add `default: ''` or an extra `if` to hide a value that should exist. Check a product with the value, one without it, and one with special characters such as `<`, `&` and quotes. Remove every dump and comment you added.

## Report

Give the cause in one sentence, the file and line, why Liquid stayed silent, the fix, and the cases tested. Say if other files have the same mistake. If the real cause is missing data in the admin, list what must be filled in, and let the user do it or approve it.
