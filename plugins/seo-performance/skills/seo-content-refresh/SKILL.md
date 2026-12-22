---
name: seo-content-refresh
description: Reviews existing content page by page and decides to keep, update, merge, redirect or remove each one, then carries out the change without losing traffic or links. Use for a content audit, content pruning, outdated or thin posts, keyword cannibalisation, two pages competing for the same search, falling traffic on old articles, or a blog with hundreds of low-value posts.
license: MIT
---

# Content refresh, merge or remove

Two opposite mistakes are common: deleting hundreds of "low traffic" pages that still earn links and conversions, and "refreshing" a post by changing the date and a few words. Decide from data, then make real changes.

## 1. Build the inventory

One row per indexable URL with:

- Search Console clicks and impressions for the last 12 months and the previous 12, plus the top queries.
- Analytics conversions or assisted conversions, if available.
- External links pointing to it (Search Console Links report or another backlink source).
- Internal links pointing to it, word count, publish and last real update dates.
- Topic or main intent, assigned by a person or by grouping top queries.

Compare full years so seasonal pages are not judged in their off season.

## 2. Find overlaps

Two pages compete when they share the same main queries. From a Search Console export with `query,page,clicks,impressions`:

```bash
awk -F, 'NR>1 && $4>=50 {print $1"\t"$2}' gsc.csv | sort -u | cut -f1 | uniq -c | awk '$1>1{print $2}' > shared-queries.txt
grep -Ff shared-queries.txt gsc.csv | sort -t, -k1,1 -k4,4nr | head -100
```

This assumes no commas inside queries; export as tab-separated if needed. Overlap is a problem only when the pages answer the same intent and neither is clearly ahead. A guide and a product page sharing a query is normal.

## 3. Decide per page

| Situation | Action |
| --- | --- |
| Earns traffic, still correct | Keep. Do not touch it for the sake of it |
| Earns traffic, facts or prices out of date | Update the facts, keep the URL |
| Was strong, falling, competitors fresher | Real rewrite: new information, better structure, new examples |
| Two or more pages on one intent | Merge into the strongest URL, 301 the others to it |
| No traffic, no links, no purpose, but correct | Improve if the topic matters, otherwise remove |
| Thin, wrong or embarrassing | Remove with 410, or redirect if an equivalent exists |
| No search value but needed by customers or legal | Keep; `noindex` only if it really should not appear |

Signals that a page is worth keeping despite low traffic: external links, conversions, support use, legal requirement, seasonality.

## 4. Do a real update

- Check every fact, price, screenshot, version number, law and link. Replace broken links.
- Answer what searchers now ask (from Search Console queries) that the page skips.
- Add first-hand material: results, photos, data from the business.
- Remove sections that no longer help; shorter is often better.
- Change the visible "updated" date and `dateModified` only when the content really changed. Showing today's date on an unchanged page misleads readers and is not a ranking trick.
- Keep the URL. Changing it to add a year or a keyword throws away its history.

## 5. Merge without loss

1. Choose the target: usually the URL with most clicks and links.
2. Move over the parts of the other pages that add value, not everything.
3. Publish the merged page, then 301 each old URL to it in one hop.
4. Update internal links to point straight at the target, remove old URLs from the sitemap.
5. Check that the merged page now covers the queries each old page had.

## 6. Remove safely

- Return 410 or 404 for removed pages that have no equivalent. Do not redirect them all to the home page or blog index; Google treats that as a soft 404.
- Remove internal links to them and drop them from the sitemap.
- Do not block removed URLs in robots.txt; crawlers must see the status code.
- Large removals: do them in batches by section, so effects can be traced.

Deleting a section that exists only for search engines can help the rest of the site, but Google calls deletion a last resort for pages that cannot be improved.

## 7. Measure

Note the date of each change. Compare 4 to 8 weeks later against the same weeks a year before, for the changed URLs and for the target of each merge. Expect a dip during recrawling after merges. A clear rise on the merged URL while the old ones fall to zero is the wanted pattern.

## Report

Deliver the inventory with the decision and reason per URL, the merge and redirect list, the pages updated with a summary of what changed, and the measurement dates. Get approval before removing or redirecting pages, and keep an export of removed content so it can be restored.
