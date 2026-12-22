---
name: seo-ecommerce-categories
description: Decides how shop category, filter, sort, pagination and out-of-stock pages are crawled and indexed, so useful filtered pages can rank and the rest do not flood the crawl. Use for faceted navigation, layered navigation, too many filter URLs, thin category pages, "load more" or infinite scroll, discontinued or sold-out products, or a shop where crawlers waste time on parameter URLs.
license: MIT
---

# Category, filter and stock pages

Filters create more URLs than any other feature: five filters with ten values each give millions of combinations. Either they all get crawled and the real products wait, or everything is blocked and useful pages like "waterproof women's running shoes" never rank. The answer is a short allow-list.

## 1. Measure the problem

- Count URLs with parameters in a crawl, in server logs for Googlebot, and in Search Console's Crawl stats. Compare with the number of products and categories.
- List every filter and sort parameter and how the URL is built: query string, path segments, or fragment.
- In Search Console, find filtered URLs that already earn clicks. Do not block those.

## 2. Pick the few filtered pages worth indexing

A filtered page deserves its own indexable URL only if all three are true:

1. People search for it (search data or Search Console queries show demand).
2. It has enough products, and they stay in stock.
3. It can have a unique title, heading and a short text that differs from the parent.

Typical winners: one attribute that changes the product type (brand, gender, material, use). Typical losers: price ranges, sizes, colours combined with other filters, sort orders, items per page, any combination of two or more filters.

Give winners clean static URLs (`/running-shoes/womens/waterproof/`), linked from the category page, listed in the sitemap, with a self canonical. Everything else is a plain filter.

## 3. Handle everything else

| URL kind | Treatment |
| --- | --- |
| Sort, view, items per page | Canonical to the unsorted URL; block in robots.txt if there are many |
| Multi-filter combinations | robots.txt block on the parameter pattern, or filters applied without changing the URL |
| Filters with no results | Return 404, not an empty page with 200 |
| Internal search results | Block in robots.txt and keep them out of the sitemap |
| Session or tracking IDs | Remove from URLs entirely |

```text
User-agent: *
Disallow: /*?*sort=
Disallow: /*?*price=
Disallow: /*?*size=
```

Notes:

- Robots.txt is the reliable way to stop crawling at scale. `noindex` and canonicals still cost a fetch per URL, and canonicals between different product lists are often ignored.
- Do not block a parameter that your allowed pages also use. Test with a robots tester (see seo-robots-sitemaps).
- Keep the order of parameters and path segments fixed, and do not allow the same filter twice.
- Filters in a URL fragment (`#color=red`) are ignored by crawlers, which is fine for filters you never want indexed.
- `rel="nofollow"` on filter links helps only if every link to that URL has it. Do not rely on it alone.

## 4. Pagination

- Each page has its own URL (`?page=2`) and a **self canonical**. A canonical to page 1 hides products listed later.
- Link pages with plain `<a href>` links. Crawlers do not click "load more" and do not scroll. For infinite scroll, also provide paginated URLs that the script loads and updates in the address bar.
- Google no longer uses `rel="next"` and `rel="prev"`. They do no harm and other engines may read them.
- A page number beyond the last returns 404.
- Pages 2 and later can share the title of page 1.

## 5. Category page content

A category page ranks on its products plus a little text that helps choose: what types exist, how to pick a size, delivery notes. Put the product grid first. Long keyword text pushed below the products helps nobody. Every product in the grid links to its single canonical product URL, not a URL that includes the category path.

## 6. Out of stock and discontinued products

| Situation | Do |
| --- | --- |
| Temporarily out of stock | Keep the page at 200; show a restock date or alternatives; set `availability` to `OutOfStock` in markup |
| Discontinued, direct successor exists | 301 to the successor |
| Discontinued, still searched for, with useful content | Keep at 200 with a clear notice and alternatives |
| Discontinued, no value | 410 or 404 and remove it from the sitemap |
| Seasonal product | Keep the URL from year to year |

Do not redirect every removed product to the home page or the category. That is a soft 404.

## 7. Verify

- Crawl the shop with filters clicked and check the count of crawlable URLs fell to the expected size.
- Test allowed and blocked sample URLs against robots.txt.
- Check that winning filtered pages have unique titles, are in the sitemap, and are linked.
- Watch Crawl stats and Googlebot hits in logs over the following weeks. Crawling shifts gradually.

## Report

Provide the filter table (parameter, decision, reason, method), the list of indexable filtered pages with titles, the robots and canonical changes, and stock rules. Warn the user that blocking a pattern that currently brings clicks will lose that traffic, and get approval before deploying robots.txt or redirect changes on the live shop.
