---
name: shopify-seo-setup
description: Sets up and repairs search basics on a Shopify store, including titles, descriptions, canonicals, duplicate product URLs, tag and filter pages, noindex, robots.txt.liquid and the sitemap. Use when Search Console says "Duplicate without user-selected canonical", "Crawled, currently not indexed" or "Indexed, though blocked by robots.txt", when a product is missing from Google, or when the wrong pages rank. For JSON-LD markup use shopify-structured-data.
license: MIT
---

# Shopify SEO setup

Shopify already handles sitemaps, canonicals and most blocking. Harm usually comes from "fixes" added on top: a second canonical from an app, a broad `noindex`, or a robots file copied from a blog post. Find out what the store outputs before adding anything.

## 1. Read the live output

For the home page, one collection, page 2 of it, one filtered collection, one product, one article and the search page, fetch the HTML and note four things:

```bash
curl -sL --max-time 20 "https://example-store.test/collections/all?page=2" | tr '\n' ' ' \
  | grep -oiE '<title>[^<]*|<link[^>]*rel="canonical"[^>]*>|<meta[^>]*name="(robots|description)"[^>]*>|<link[^>]*hreflang[^>]*>'
```

- More than one title, canonical or robots tag means that an app or an old snippet also writes them. Remove one source.
- Tags added by JavaScript do not appear here. Compare with the rendered HTML in Search Console's URL inspection.
- Also check that the store is public. In private mode nothing can be indexed, and the sitemap is not reachable.

## 2. Titles and descriptions

The admin fields fill `page_title` and `page_description`. The theme decides how they appear:

```liquid
<title>
  {{- page_title | escape -}}
  {%- if current_tags %} | {{ current_tags | join: ', ' | escape }}{% endif -%}
  {%- if current_page != 1 %} | Page {{ current_page }}{% endif -%}
  {%- unless page_title contains shop.name %} | {{ shop.name | escape }}{% endunless -%}
</title>
<link rel="canonical" href="{{ canonical_url }}">
{%- if page_description %}
  <meta name="description" content="{{ page_description | escape }}">
{%- endif %}
```

Work in order of value: home, the ten best collections, the products with the most impressions, then the rest. For thousands of products a pattern such as "name, key property, category" filled from real data beats a generated paragraph. Set collection texts first, because collections match what people search for more often than single products do.

If the admin field is empty, Shopify uses the title and the start of the description. That is acceptable for the long tail. An empty product description is not.

## 3. Duplicates: what to leave and what to fix

| URL | What Shopify does | Your work |
| --- | --- | --- |
| `/collections/x/products/y` | Canonical points to `/products/y` | Link to `product.url` in the grid, without `within: collection`, so internal links agree with the canonical |
| `?variant=123` | Canonical is the plain product | Nothing |
| `?filter.` and `?sort_by=` | Canonical and default robots rules handle them | Nothing. Give an important filter its own collection |
| `/collections/x/tag` | A page of its own that repeats the collection's text | Do not link to tag pages from menus. Use collections |
| `?page=2` | Own canonical, which is right | Do not point page 2 to page 1, or deep products are lost |
| Same product as several handles | Two real pages | Merge into one with variants, and redirect the others |
| Same text on `myshopify.com` and the domain | Redirect to the primary domain | Check that the primary domain is set |
| Supplier text used by many shops | Nothing | Rewrite for the products that matter |

"Duplicate without user-selected canonical" for the first three rows is normal and needs no action. Look only at URLs that you want in the index.

## 4. Hide pages the right way

| Goal | Use |
| --- | --- |
| Product reachable by link only | Status **Unlisted** |
| Out of Google, the sitemap and store search, but still in collections | Metafield `seo.hidden` with the integer value `1` |
| One page or template out of Google | `noindex` in `theme.liquid`, with an exact comparison |
| Save crawling of endless URLs | A rule in `robots.txt.liquid` |

```liquid
{%- if template.name == 'page' and page.handle == 'wholesale-terms' -%}
  <meta name="robots" content="noindex">
{%- endif -%}
```

- Compare with `==`. `handle contains 'sale'` also hides `wholesale` and every sale collection.
- **Never combine `noindex` with a robots block on the same URL.** A crawler that may not open the page cannot see the tag, and the result is "Indexed, though blocked by robots.txt".
- `seo.hidden` applies to every market. It also removes the product from the store's own search.
- A sold-out product should stay online if it returns. If it is gone for good, delete it and redirect to the closest match.

## 5. robots.txt.liquid

Leave it out unless a named problem needs it. A wrong rule can remove the store from search. If you must add one:

1. Save the current output: `curl -s https://example-store.test/robots.txt > robots-before.txt`.
2. Create `templates/robots.txt.liquid` from the default groups, so that later changes by Shopify still arrive. Do not paste a fixed text.

```liquid
{% for group in robots.default_groups %}
  {{- group.user_agent }}
  {%- for rule in group.rules -%}
    {{ rule }}
  {%- endfor -%}
  {%- if group.user_agent.value == '*' -%}
    {{ 'Disallow: /*?utm_ref=*' }}
  {%- endif -%}
  {%- if group.sitemap != blank -%}
    {{ group.sitemap }}
  {%- endif -%}
{% endfor %}
```

3. Compare the new output with the saved file. Only your line may differ. Then test three URLs that must stay open.

## 6. Sitemap, Search Console and links

- `/sitemap.xml` is automatic and cannot be edited. A page is missing because it is a draft, hidden, unlisted, or not published to the online store.
- Verify the **domain** property in Search Console and submit the sitemap once. Each extra domain has its own sitemap.
- Every collection that should rank needs a link from the menu, the home page or another collection. A collection found only in the sitemap ranks poorly.
- One `h1` per page. Many themes also give the logo an `h1` on the home page.
- After a handle change, tick the redirect box in the admin. In the API set `redirectNewHandle` to `true`. In a CSV, a new handle makes a second product instead.

## 7. When a page is not in Google

Check in this order and stop at the first hit: store private, product not on the online store channel, `noindex` in the rendered HTML, a robots block, a canonical to another URL, no internal link, thin or copied content. The URL inspection tool answers the first five. "Crawled, currently not indexed" is about value and duplication, and asking for indexing again does not fix it.

## Report

Give a table of the checked templates with title, canonical and robots before and after, the pages now hidden or opened, the redirects added, and what you left alone on purpose. Say that ranking changes take weeks and are not guaranteed. Get approval before editing the live theme's head, changing robots rules, or hiding, merging or deleting products.
