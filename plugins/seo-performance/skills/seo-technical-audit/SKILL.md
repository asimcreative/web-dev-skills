---
name: seo-technical-audit
description: Audits a whole website for crawling, indexing, rendering and duplicate problems, then ranks the findings by the pages and traffic they affect. Use when someone asks for an SEO audit, a site health check, a pre-launch SEO review, or why a site is "not SEO friendly". For one group of pages missing from search use seo-indexing-problems, and for a sudden fall use seo-traffic-drop.
license: MIT
---

# Technical SEO audit

Most audits fail by listing 200 small warnings and hiding the one that blocks a template. Work from "can it be fetched" to "can it be understood", and stop to fix anything that breaks an earlier layer. A missing alt text does not matter on a page that returns `noindex`.

## 1. Set the scope

- What the site sells or publishes, and which page types earn money or leads. Get 5 to 10 example URLs per type.
- Access to Search Console, analytics, server logs and the code. Say in the report which of these you did not have.
- Known events: a redesign, platform change, new firewall, plugin update.
- Approximate number of real pages. Compare it later with three other counts: URLs in the sitemap, URLs found by crawling, URLs indexed. **The gaps between these four numbers point to the main problem.**

| Pattern | Likely cause |
| --- | --- |
| Crawled far above real pages | Filters, sort orders, session IDs, calendar pages |
| Sitemap far above crawled | Orphan pages, or links that only work with JavaScript |
| Real pages far above indexed | Thin or duplicate templates, blocked paths, weak internal links |
| Indexed far above real pages | Staging copy, search result pages, hacked pages |

## 2. Test one URL per template by hand first

A template fault repeats on every page, so ten careful checks beat a large crawl.

```bash
URL="https://www.example.com/category/shoes"
curl -sS -o /dev/null -D - "$URL"                       # status, X-Robots-Tag, Link canonical, cache headers
curl -sS "$URL" | grep -ioE '<title>[^<]*|<link[^>]*(canonical|hreflang)[^>]*>|<meta[^>]*robots[^>]*>'
curl -sS -o /dev/null -w '%{http_code} %{redirect_url}\n' "http://example.com/category/shoes"
curl -sS -o /dev/null -w '%{http_code}\n' "https://www.example.com/this-does-not-exist-91"   # must be 404 or 410
```

Check for each template: final status 200, one self-referencing canonical, no `noindex` in HTML **or** headers, one clear main heading, main text and links in the HTML.

Compare raw HTML with rendered HTML, because some tools see only one of them:

```bash
chrome --headless --virtual-time-budget=10000 --dump-dom "$URL" > rendered.html
curl -sS "$URL" > raw.html
```

If titles, canonicals, prices, body text or links exist only in `rendered.html`, record it. Google renders JavaScript for pages that return 200, but later and not always, and many other crawlers do not run it at all.

## 3. Crawl the site

Use the crawler the user already has. Obey robots.txt, limit the rate, and ask before crawling a large live shop. Collect status, canonical, robots directives, title, depth from the home page, and inbound internal links per URL. Then group by URL pattern, never page by page.

## 4. Work through the layers in order

1. **Reachable:** robots.txt, 5xx and 429 errors, timeouts, a firewall that challenges crawlers. Test the firewall in URL Inspection, because a copied user agent from your own IP proves nothing.
2. **Indexable:** `noindex`, wrong canonicals, soft 404s, login walls.
3. **Discoverable:** real `<a href>` links, pagination, orphans, sitemap accuracy.
4. **Not duplicated:** http/https, www, trailing slash, letter case, parameters, staging hosts.
5. **Understandable:** titles, headings, structured data that matches the page, language tags.
6. **Usable:** Core Web Vitals field data, mobile layout, intrusive pop-ups.

Facts that change priorities:

- Google indexes the **mobile** version. Content or links missing on mobile are missing, full stop.
- Googlebot reads the first **2 MB** of an HTML file (uncompressed). Large inlined JSON or base64 images can push links and content past that point.
- Crawl budget is a concern for very large or fast-changing sites (roughly a million pages, or 10,000 that change daily). On a 300-page site it is almost never the reason.
- Google ignores `changefreq`, `priority`, `crawl-delay`, `noarchive` and `rel="next"/"prev"`. Do not report them as errors.
- A 404 for a page that is really gone is correct. Do not raise it as a fault unless the site still links to it or the URL moved.

## 5. Rank findings

Score each finding on three facts, not on the colour a tool gave it:

- **Reach:** how many indexable, valuable URLs it affects. Use Search Console clicks or revenue per template if available.
- **Harm:** blocks indexing, splits signals, weakens display, or cosmetic.
- **Effort:** one template or setting, or a rebuild.

Put anything that blocks valuable pages first. Merge symptoms that share a cause: "4,000 duplicate titles" and "4,000 canonicals to page 1" are one pagination bug.

## 6. Verify before you report

- Reproduce every high finding with a command or a URL Inspection result, and save the output.
- Check the live page, not only the crawl file, which may be days old.
- Drop tool scores. No search engine uses them.

## Report

For each finding give: the problem in one sentence, two or three example URLs, how many URLs are affected and how you counted, the evidence, the exact fix with file or setting name, and how to confirm it worked. Keep the list to what is worth doing, with a short "checked and fine" section so nobody repeats the work.

State what you could not check. Do not promise rankings or a date for recovery; recrawling takes days to months. Get approval before changing robots.txt, redirects, canonicals or `noindex` on a live site.
