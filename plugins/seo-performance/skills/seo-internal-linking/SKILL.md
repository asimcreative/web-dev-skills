---
name: seo-internal-linking
description: Maps how pages link to each other, finds orphan and deeply buried pages, and adds links that help readers and crawlers reach the pages that matter. Use when important pages get little traffic, for orphan pages, click depth, "Discovered - currently not indexed", navigation or breadcrumb changes, related-post blocks, anchor text, or after a redesign removed menus and footer links.
license: MIT
---

# Internal linking

Sites rarely lack links. They have hundreds of links to the same twenty pages from menus and footers, and none to the pages that earn money. Fix the structure before adding links inside articles.

## 1. Build the link graph

Crawl the site from the home page and export every internal link with: source URL, target URL, anchor text, and whether it sits in navigation, footer or main content. Also get the list of pages that **should** exist, from the sitemap or the database, and Search Console clicks per URL.

From that compute per URL:

- **Inbound links from main content**, not counting menus repeated on every page.
- **Click depth** from the home page.
- **Orphans:** in the sitemap or database, but no crawlable link points to them.
- Links that point to redirects, 404s, `noindex` pages or non-canonical URLs.

```bash
# links.csv: source,target,anchor,area   (area = nav, footer or content)
awk -F, '$4=="content"{n[$2]++} END{for (u in n) print n[u]","u}' links.csv | sort -t, -k1,1n > inbound.csv
comm -23 <(sort sitemap-urls.txt) <(cut -d, -f2 links.csv | sort -u) > orphans.txt
```

The second line needs Bash (it uses process substitution). Normalise URLs first (host, trailing slash, no fragment), or every page looks orphaned.

## 2. Check that links are links

Google follows `<a href="...">` with a real URL. It does not click buttons or run `onclick` handlers to find pages. Check the rendered HTML for:

- Menus or "load more" buttons that add products only after a click. Give the list plain paginated `<a href>` links as well.
- `href="#"` or `href="javascript:..."` with routing in a click handler.
- Links that exist on desktop only. Google indexes the mobile version, so a desktop mega menu replaced by a short mobile menu removes those links from the graph.
- Links in the first 2 MB of HTML. Huge inline scripts can push the footer past the cut.

`rel="nofollow"` on your own internal links wastes them. Leave it off, except on links to login, cart or other actions.

## 3. Decide which pages need links

Rank pages by value: revenue, leads, or how well they answer what people search. Then look at the gap:

| Pattern | Action |
| --- | --- |
| High-value page, few content links | Add links from related, already strong pages |
| Depth 4 or more for a key page | Add a hub or category link; shorten the path |
| Orphan that should rank | Link it from its category or hub, then from related pages |
| Orphan nobody needs | Remove it, or leave it out of the sitemap |
| Many links to a redirect or 404 | Point them at the final URL |
| Two pages with the same anchor text and topic | They compete; merge them or choose one target (see seo-content-refresh) |

## 4. Add structure first, then contextual links

1. **Hubs and categories.** Each topic or category page links to all its children in plain HTML, with pagination for long lists.
2. **Breadcrumbs** on every page below the home page, linking upward. Mark them up with `BreadcrumbList` if wanted.
3. **Related links** generated from data: same category, shared tags, products bought together. Cap them at a few relevant items and exclude out-of-stock or `noindex` targets.
4. **Links inside text**, written by a person, where a reader would want the next step.

Anchor text should say what the target is: "boiler service checklist", not "click here" or "read more". Vary it naturally. Exact-match keyword anchors on every link look manipulative and read badly. If an image is the link, its `alt` text is the anchor.

There is no ideal number of links per page. A link is worth adding when it helps the reader of that page.

## 5. Automation traps

- An auto-linker that turns every mention of a word into a link creates dozens of links to one page from irrelevant text. Limit it to one link per target per page and review the list of terms.
- Related-post widgets loaded with JavaScript after a click or scroll may never be crawled. Render them on the server.
- Tag pages with one or two posts dilute the graph. Show tags only with a minimum number of posts, or mark them `noindex` and stop linking to them.
- Do not hide links with CSS or put them where readers cannot see them.

## 6. Verify

Crawl again and compare: depth and content inbound links for the target pages, number of orphans, links to redirects. In URL Inspection the **Referring page** of a once-orphaned URL should now be one of your pages. Changes to crawling and ranking take weeks, so judge by the crawl first and by traffic later.

## Report

Give the before and after numbers (orphans, depth of key pages, content links to key pages), the template changes, the list of added contextual links with source, target and anchor, and the orphans you chose to remove. Ask before removing pages or changing the main navigation, since both affect visitors and sales.
