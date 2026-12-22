---
name: seo-indexing-problems
description: Finds out why specific pages are missing from Google and fixes the real cause, starting from the reason shown in Search Console. Use when a page is not showing in search, or for "Crawled - currently not indexed", "Discovered - currently not indexed", "Duplicate, Google chose different canonical than user", "Soft 404", "Blocked by robots.txt", "Excluded by noindex" or "Indexed, though blocked by robots.txt".
license: MIT
---

# Pages that are not indexed

The usual mistake is pressing "Request indexing" again and again. It cannot fix a page that is blocked, duplicated or not worth a place in the index. Find the exact reason first.

## 1. Check that the page should be indexed

Filter pages, thank-you pages, tag archives, old redirects and removed products belong in the "not indexed" list. Ask for the list of URLs that matter, and work only on those. The Page indexing report shows at most 1,000 example URLs per reason, so use a sitemap filter to see your important ones.

## 2. Inspect one affected URL

In URL Inspection, read the **indexed** result and then run the **live test**. They answer different questions: the first shows what Google saw at the last crawl, the second what it would see now. The live test does not check duplicates or canonicals.

Write down: last crawl date, crawl allowed, indexing allowed, user-declared canonical, Google-selected canonical, referring page, and the rendered HTML.

If an issue is already fixed but the last crawl is older than the fix, there is nothing to repair. Request indexing once and wait.

## 3. Go by the reported reason

| Reason | What it really means | Do this |
| --- | --- | --- |
| URL marked "noindex" | Tag or header found | Search HTML **and** `X-Robots-Tag`. Look for a staging flag, an SEO plugin, a CDN rule |
| Blocked by robots.txt | Not crawled | Remove the rule, or leave it if the block is wanted |
| Indexed, though blocked by robots.txt | Google knows the URL but cannot read the `noindex` | **Allow crawling**, then serve `noindex` |
| Soft 404 | Status 200, but the page looks empty or like an error | View the rendered page. Fix the failed API call, or return 404 |
| Blocked, 401 or 403 | Firewall or login | Allow verified crawlers; the user agent alone can be faked |
| Server error 5xx | Host failed during the crawl | Match the Crawl stats time with server logs |
| Redirect error | Loop, long chain, bad URL | Point straight to the final URL |
| Duplicate without user-selected canonical | Copy of another page | Add a canonical, or make the page different |
| Google chose different canonical | Signals disagree, or pages are too alike | See step 4 |
| Discovered, not indexed | Known but never crawled | See step 5 |
| Crawled, not indexed | Read and not chosen | See step 6 |

A redirect to a URL that robots.txt blocks is reported against the **first** URL. Test every hop.

## 4. Google chose another canonical

List what each signal says for the two URLs: redirects, `rel="canonical"`, internal links, sitemap, hreflang, HTTPS. Redirects and canonicals are strong signals; a sitemap entry is weak. Common causes:

- Canonical printed by both the theme and a plugin, with different values.
- Canonical in the raw HTML changed by JavaScript. Keep both the same, or leave it out of the raw HTML.
- `<head>` closed early by an invalid tag, so the canonical is parsed as body and ignored.
- Same-language country pages with only the currency changed.
- Another host answering with your content, or a hacked page that adds a foreign canonical.

After the content is made different, a page can stay in its old duplicate group for about two weeks.

## 5. Discovered, currently not indexed

Google postponed the crawl. Check in this order:

1. Response time and 5xx or 429 rates in Crawl stats. Slow hosts are crawled less.
2. Internal links. A page that appears only in the sitemap looks unimportant. Link to it from a page that is crawled often.
3. Thousands of low-value URLs competing for the same crawl (filters, search pages, calendars). Stop generating links to them.

## 6. Crawled, currently not indexed

There is no technical switch for this one. Compare the page with the ones that do rank:

- Does it add anything the category page, the manufacturer's text or another page here does not?
- Is the main text in the rendered HTML, or behind a click, a login or a failed script?
- Is it one of hundreds of near-identical pages (city names, tags, variants)? Merge them into fewer, better pages.
- Is it an orphan or six clicks deep?

Improve, merge or remove. Do not rewrite a page only to change words. A new page on a new site can also need several weeks, so check its age before calling it a fault.

## 7. Confirm the fix

```bash
URL="https://www.example.com/guide/"
curl -sS -D - -o page.html "$URL" | grep -iE '^HTTP|x-robots-tag|^link:|location'
grep -ioE '<meta[^>]*(robots|googlebot)[^>]*>|<link[^>]*canonical[^>]*>' page.html
```

Then run the live test, click **Validate fix** once per reason, and request indexing for only a few important URLs (there is a daily quota). Validation often takes about two weeks.

Do not use the Indexing API for normal pages. It is only for job postings and livestream videos, and misuse can cost access. The `site:` operator is a quick look, not proof that a page is missing.

## Report

Group the URLs by cause, not by Search Console label. For each group: the evidence, what was changed, what should stay unindexed and why, and the date to look again. Say clearly that indexing is never guaranteed, even when nothing is wrong. Ask before removing `noindex` or robots rules, in case they protect private or unfinished pages.
