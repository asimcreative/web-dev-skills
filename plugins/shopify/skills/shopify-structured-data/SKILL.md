---
name: shopify-structured-data
description: Adds valid Product, ProductGroup and BreadcrumbList JSON-LD to a Shopify theme in Liquid and removes conflicting markup from themes and apps. Use when price, stock or stars are missing in Google results, when the Rich Results Test reports a missing "offers", "priceCurrency" or "hasMerchantReturnPolicy", "Duplicate field" or "Parsing error", when a merchant listing shows the wrong price, or when a review app and the theme both output Product data.
license: MIT
---

# Shopify structured data

Most stores have two or three Product blocks that disagree, not zero. The theme prints one, a review app prints another, and an SEO app adds a third with an old price. Count them first, then keep a single source.

## 1. Inventory

```bash
curl -sL --max-time 20 https://example-store.test/products/lamp \
  | grep -ciE 'application/ld\+json|itemtype="https?://schema.org/product'
```

That finds server output. Apps often inject theirs with JavaScript, so also run the live URL through the Rich Results Test and list every item found. For each block note who writes it: the theme, an app embed or a snippet.

| Found | Do |
| --- | --- |
| Theme only, all correct | Leave it |
| Theme plus review app | Let one of them print the whole product. Switch off the other in its settings |
| Old microdata (`itemprop`) plus JSON-LD | Remove the microdata |
| Leftover from a removed app | Delete the snippet and its `render` line |

## 2. Choose the source

`{{ product | structured_data }}` prints a `Product`, or a `ProductGroup` when there are variants, from the admin data. It takes no parameters and has no ratings, shipping or return data.

- **Use the filter** when you only need price, stock and basic product data. Shopify maintains it.
- **Write it by hand** when you need ratings, shipping, return policy or custom properties in the same item.
- Never print both for one product.

```liquid
<script type="application/ld+json">
  {{ product | structured_data }}
</script>
```

## 3. A hand-written ProductGroup

Put this in the main product section only. Quick view and featured product sections must not repeat it.

Start from the full snippet in [product-group.md](references/product-group.md). The part that breaks most often is the offer:

```liquid
"offers": {
  "@type": "Offer",
  "url": {{ request.origin | append: variant.url | json }},
  "priceCurrency": {{ cart.currency.iso_code | json }},
  "price": {{ variant.price | divided_by: 100.0 | json }},
  "availability": "https://schema.org/{% if variant.available %}InStock{% else %}OutOfStock{% endif %}"
}
```

Details that cause real failures:

- **`json` adds the quotes.** `"name": "{{ product.title | json }}"` prints them twice. Without the filter, one inch mark in a title breaks the whole block.
- **Do not use money filters for the price.** `money_without_currency` can print `1.999,00`, and Google reads another number or none. Divide the raw value.
- **The currency is `cart.currency.iso_code`**, not `shop.currency`. Price and currency must both be those of the page's market.
- **A trailing comma kills the block.** Test a product with one variant, no SKU, no image and no vendor.
- **A product without real options** has one variant named "Default Title". Print a plain `Product` with one offer for it, using `product.has_only_default_variant`.
- **Very large products:** Liquid may not loop over all variants without pagination, and the block gets heavy. Check the count in the output, and use the filter if it is short.
- **Test the option names of this store.** A custom name in `variesBy` is only text and helps less than a schema.org property.

## 4. Offers, ratings and policies

- Add `aggregateRating` only when the same rating and count are visible on the page and come from real reviews. Leave it out when the count is zero. `"ratingValue": 0` is an error.
- Return and shipping information can come from Merchant Center or from the shop's `Organization` markup, so there is no need to repeat it on every variant. A warning about an optional field is not an error.
- Show a sale price by giving the old price as a `priceSpecification` with the strikethrough price type from Google's docs, and only if `compare_at_price` is higher than the price. Do not set an invented `priceValidUntil`.
- Markup must match the visible page. Hidden prices, reviews or stock are a policy violation, and a manual action can remove all rich results.

## 5. Breadcrumbs

```liquid
{%- if collection and product -%}
<script type="application/ld+json">
{
  "@context": "https://schema.org",
  "@type": "BreadcrumbList",
  "itemListElement": [
    { "@type": "ListItem", "position": 1, "name": {{ collection.title | json }}, "item": {{ request.origin | append: collection.url | json }} },
    { "@type": "ListItem", "position": 2, "name": {{ product.title | json }} }
  ]
}
</script>
{%- endif -%}
```

`collection` is empty on a direct `/products/...` address, which is the version Google indexes. So choose a main collection in a product metafield and use it in both the visible trail and the markup. Google needs at least two items, and the last may leave out `item`.

## 6. Test

1. Rich Results Test on the live URL for five cases: one variant, many variants, sold out, on sale, and a second market or currency.
2. Compare price, currency and stock in the result with the page by eye.
3. Use validator.schema.org for syntax that Google does not report.
4. Search the page source again. Exactly one product item may remain.
5. After release, watch the Merchant listings and Product snippets reports in Search Console for two weeks.

## Report

Give the sources found and which were removed, the final source of product data, the test results for the five cases, and the optional warnings you left with reasons. Say that valid markup makes a page eligible but does not guarantee stars or prices in results. Work on a theme copy, and get approval before publishing or before switching off markup in an app that the user pays for.
