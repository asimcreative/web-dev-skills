---
name: shopify-liquid-performance
description: Finds and removes slow Liquid in a Shopify theme, such as nested loops, repeated metafield reads and oversized collection queries, so the server answers sooner. Use when time to first byte is high, collection or home pages render slowly, theme profile shows a hot snippet, or Theme Check reports LiquidComplexity or a deep nesting warning. For images, scripts and Core Web Vitals, use the theme speed skill.
license: MIT
---

# Shopify Liquid performance

Slow Liquid is almost always work multiplied by a loop: a cheap line that runs 2,000 times. Measure first, because the file that looks ugly is often not the slow one.

## 1. Confirm that Liquid is the problem

- Measure server time on the real page: product with many variants, largest collection, home page. Load each at least five times and take the median, since cached responses hide the cost.
- If server time is fine and the page still feels slow, stop here. The cause is images, scripts or fonts.
- Pages from JSON templates may stream the document head first. Then time to first byte covers only the head, and looks good while the body is slow. Check when the full document finishes, not only its first byte.

## 2. Profile

```bash
shopify theme profile --url /collections/all
shopify theme profile --url /collections/all --json > profile.json
```

The first command opens a flame graph. Look for:

- a snippet with a small cost and a large count, which means move work out of a loop
- one wide bar, which means a big query or a large nested loop
- app snippets, which means talk to the app vendor or remove the app

Write down the total and the top five entries. You need the same numbers after the fix. Profile a theme that has the real settings and products. An empty development store proves nothing.

## 3. Fix in this order

1. **Delete work nobody sees.** Hidden sections still render. So do closed drawers, mega menus and quick-view dialogs. Fetch that content with the Section Rendering API when it opens.
2. **Ask for fewer items.** See the next section.
3. **Move work out of loops.** Read settings, translations and metafields once, above the loop.
4. **Remove nested loops.** Most of them search for one item inside a list.
5. **Reduce `render` calls inside loops.** One product card snippet per product is fine. Five more snippets inside each card are not.

```liquid
{%- liquid
  assign show_vendor = section.settings.show_vendor
  assign sale_label = 'products.product.on_sale' | t
-%}

{%- for product in collection.products limit: 8 -%}
  {% render 'card', product: product, show_vendor: show_vendor, sale_label: sale_label %}
{%- endfor -%}
```

## 4. Limit the query, not only the loop

| Object | `limit` alone reduces the work | Otherwise |
|---|---|---|
| `collection.products` | Yes | Fetches a page of 50 |
| `collections` | Yes | Fetches up to 1,000 |
| `product.variants`, `blog.articles`, `search.results`, `customer.orders` | No | Wrap in `paginate` and add `limit` |

- Do not use `paginate` for a fixed row such as "Related products" on a page with real pagination. `paginate` reads `?page=2` from the URL, so the row changes when the buyer goes to page 2 of the main list.
- 24 to 50 products per page is a sensible range. A setting that allows 250 is a slow page waiting to be chosen.
- `break` stops the loop but not the fetch that already happened.
- `where` on a full list still loads the list first.

## 5. Common replacements

| Slow | Better |
|---|---|
| Loop over all variants to find the available values | `product.options_with_values`, which already knows `selected` and `available` |
| Loop over variants to find a price range | `product.price_min`, `product.price_max`, `product.price_varies` |
| `product \| json` in the page for scripts | Output only the fields that the script reads |
| `all_products[handle]` in a loop | A `product_list` setting or a product reference list metafield |
| Metafield on each variant, read in a loop | One product metafield, or load it when the variant is chosen |
| Loop over collections to find one | `collections[handle]` |
| Building a string with `append` in a loop, then `split` | `map`, `where`, `sort` and `uniq` on the array |
| Mega menu that reads products for every link | Collection images, or fetch the panel on open |
| Whole menu rendered twice for desktop and mobile | One menu, styled with CSS |

A metaobject read inside a product loop counts for each product. If all products share the entry, read it once above the loop.

## 6. Traps

- Variants: a product can have up to 2,048, and `product.variants` returns at most 250. Code that loops over them is slow and also wrong for large products.
- `capture` does not cache anything between requests. It only stores a string for this render.
- Removing whitespace makes a file smaller, not Liquid faster.
- Splitting one file into ten snippets makes the profile easier to read, not the page faster.
- `{% comment %}` costs nothing at run time. HTML comments are sent to the buyer.
- Moving loops into JavaScript shifts the cost to the buyer's phone. Do that only for content that is not needed at first paint.

## 7. Prove it

Profile again with the same URL, theme and settings, and compare the median. Then check that the output did not change:

```bash
curl -sL -m 30 -c old.jar -b old.jar -o before.html "https://example.com/collections/all?preview_theme_id=OLD_ID"
curl -sL -m 30 -c new.jar -b new.jar -o after.html "https://example.com/collections/all?preview_theme_id=NEW_ID"
diff <(grep -o 'href="/products/[^"]*"' before.html) <(grep -o 'href="/products/[^"]*"' after.html)
```

If the two files are the same in every byte, check that the preview really switched theme. Test one large product, one empty collection, and a filtered page. Run `shopify theme check` again for `LiquidComplexity`, `LiquidNestingDepth` and `PaginationSize`.

## Report

Show before and after times with the URL, the number of runs, what was changed in each file, and what stayed slow and why (often an app). Do not promise a ranking or sales gain from the change. Removing an app or lowering products per page changes what buyers see, so ask the user first.
