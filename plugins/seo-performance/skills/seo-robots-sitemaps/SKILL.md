---
name: seo-robots-sitemaps
description: Writes, reviews and tests robots.txt rules and XML sitemaps so the right URLs are crawled and submitted. Use when creating or changing robots.txt or sitemap.xml, when a robots rule blocks too much, or for Search Console errors such as "Couldn't fetch", "Sitemap is HTML", "Submitted URL marked noindex" or robots.txt unreachable. For rules about AI crawlers use seo-answer-engines.
license: MIT
---

# robots.txt and XML sitemaps

One wrong character in robots.txt can stop crawling of a whole site, and nothing on the site looks broken. A sitemap has the opposite problem: it fills with URLs that should not be there and stops being useful.

## 1. Know what each one does

| Goal | Right tool | Wrong tool |
| --- | --- | --- |
| Keep a page out of results | `noindex`, with crawling allowed | robots.txt |
| Keep content private | Login | robots.txt, which is public |
| Stop crawling of endless URLs | robots.txt | `noindex`, since each page is still fetched |
| Keep a PDF or image out | `X-Robots-Tag: noindex` header | Meta tag |
| Help new pages be found | Internal links, then sitemap | Submitting the same sitemap daily |

A blocked URL can still appear in results, without a description. To remove a page that is blocked now: unblock it, serve `noindex`, wait until it has dropped out, and only then block it again if needed.

## 2. How rules are matched

- A crawler obeys **one** set of rules: the groups that name it most specifically. A `Googlebot` group does not inherit from `*`. When you add one, copy every shared rule into it.
- The **longest** matching path wins, not the first. On a tie, `Allow` wins.
- Paths match from the start: `/cart` also blocks `/cartoons`. Use `/cart/` or `/cart$` when you mean one thing.
- Paths are case-sensitive. `*` matches anything and `$` marks the end.
- For one parameter in any position use both `/*?sort=` and `/*&sort=`.
- An empty `Disallow:` blocks nothing. `Disallow: /` blocks everything.
- The file covers one host, protocol and port. `shop.example.com` needs its own.
- Google reads the first 500 KiB, caches the file for up to about 24 hours, and ignores `Crawl-delay` and `Noindex` lines.

The status code matters as much as the text. A 404 means "no limits". A **5xx or 429 makes Google stop crawling the site at first**, then use its last good copy for up to 30 days. A maintenance page or server error at `/robots.txt` is a serious fault.

## 3. Write the file

```text
User-agent: *
Disallow: /cart/
Disallow: /checkout/
Disallow: /search
Disallow: /*?sort=
Disallow: /*&sort=

Sitemap: https://www.example.com/sitemap.xml
```

- Never block CSS, JavaScript or API paths that the page needs to render.
- Do not list secret paths. Anyone can read the file.
- Keep a separate file per environment. The classic disaster is the staging file with `Disallow: /` shipped to live.
- Check whether the file is on disk or made by the CMS or CDN. A real file hides the generated one.

## 4. Test before deploying

[scripts/robots-test.mjs](scripts/robots-test.mjs) prints the group and rule that decide each URL. Pass full URLs, since Git Bash on Windows rewrites arguments that start with `/`:

```bash
node robots-test.mjs ./robots.txt Googlebot https://www.example.com/shoes "https://www.example.com/shoes?sort=price"
node robots-test.mjs https://www.example.com/robots.txt Bingbot https://www.example.com/assets/app.css
```

Exit code 1 means at least one URL is blocked. Keep a list of URLs that must stay open (home, each template, CSS and JS files, images, sitemap) and one that must be blocked. Run the first list in CI.

After release, open the robots.txt report in Search Console, read the fetched version, and request a recrawl if the fix is urgent.

## 5. Sitemap content

Include a URL only if it returns 200, is indexable, is its own canonical, and is allowed by robots.txt.

- Limits: 50,000 URLs **and** 50 MB uncompressed per file. Beyond that use an index file. An index may not point to another index.
- Split by type (`products`, `categories`, `posts`). Search Console can filter indexing by sitemap, so the split shows which template has a problem.
- `lastmod` helps only if it is consistently true. Set it from the last real content change, not from the build time. With a time you must give a zone: `2026-02-21T18:00:15+00:00`.
- Google ignores `priority` and `changefreq`. Leave them out.
- Full absolute URLs on the preferred host, UTF-8, with `&` written as `&amp;`.

## 6. Generate and check it

Prefer what the platform already makes (WordPress serves `/wp-sitemap.xml`; SEO plugins replace it) and check that only one is active. In custom code, stream rows from the database, write to a temporary file and rename it, so a crash cannot leave half a file live.

```bash
S=https://www.example.com/sitemap.xml
curl -sS -D - -o s.xml "$S" | grep -iE '^HTTP|content-type|x-robots-tag'
python -c "import xml.dom.minidom as m; print('valid XML, entries:', len(m.parse('s.xml').getElementsByTagName('loc')))"
grep -oE '<loc>[^<]+' s.xml | sed 's/<loc>//; s/&amp;/\&/g' | shuf -n 25 | while read -r u; do
  curl -sS -o /dev/null -w '%{http_code} %{url_effective}\n' "$u"
done
```

"Couldn't fetch" or "Sitemap is HTML" usually means a redirect to a login or error page, a firewall challenge, blank lines before `<?xml`, or a CMS route that needs its permalinks saved again.

Submitting a sitemap does not cause indexing. It is a suggestion.

## Report

Show the old and new robots.txt with a reason for each rule, the test results for both lists, the sitemap URL count by type, and which URLs were removed from it and why. Get approval before publishing a robots.txt change on a live site, and keep the previous version for a quick rollback.
