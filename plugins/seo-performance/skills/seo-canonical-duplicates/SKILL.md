---
name: seo-canonical-duplicates
description: Finds duplicate URLs and picks the right fix among redirect, canonical, noindex, robots.txt or a link change. Use when the same page opens at several addresses, for http and https or www copies, trailing slashes, tracking or sort parameters, print pages, product variants, syndicated content, or Search Console messages such as "Duplicate without user-selected canonical" and "Alternate page with proper canonical tag".
license: MIT
---

# Duplicate URLs and canonicals

Duplicates do not bring a penalty. They split signals, waste crawling and make Google choose the URL for you. The damage usually comes from the cure: a canonical, a `noindex` and a robots block on the same page, which cancel each other.

## 1. List how many ways one page can open

Take one URL per template and test the variations:

```bash
for u in "http://example.com/shoes" "https://example.com/shoes" "https://www.example.com/shoes" \
         "https://www.example.com/shoes/" "https://www.example.com/Shoes" "https://www.example.com/shoes?utm_source=x" \
         "https://www.example.com/shoes?sort=price" "https://www.example.com/index.php/shoes"; do
  printf '%s -> ' "$u"
  curl -sS -o page.html -w '%{http_code} %{redirect_url} ' "$u"
  tr '\n' ' ' < page.html | grep -oiE '<link[^>]*canonical[^>]*>' || echo '(no canonical)'
done
```

Every line should either redirect in one hop to the preferred URL, or return 200 with a canonical to it. Also look for the site answering on the server's IP address or the hosting company's temporary name, a public staging copy, session IDs in URLs, and the same product under several category paths.

## 2. Choose one fix per case

| Case | Fix |
| --- | --- |
| http, www, slash, letter case, `index.php` | 301 to one form; nobody needs the others |
| Tracking parameters | Canonical without the parameter; the URL must keep working |
| Sort order, view mode | Canonical to the unsorted page; robots block if there are very many |
| Filters | Decide per filter, see seo-ecommerce-categories |
| Product in several categories | One product URL, or canonical to it |
| Variants (size, colour) | Canonical to the parent, or separate pages if people search for them |
| Page 2, 3, 4 of a list | **Self canonical on each.** A canonical to page 1 hides the items on later pages |
| PDF or print copy | Canonical; for files use the HTTP header |
| Country copies in one language | hreflang, each with a self canonical |
| Your article on partner sites | Ask partners for `noindex`; a canonical between different-looking pages is often ignored |
| Staging or internal copies | Password |
| Old page merged into another | 301 |

## 3. Methods that must not be mixed

- **robots.txt with canonical or noindex:** a blocked page is never read, so its tags are never seen. The bare URL can still be listed.
- **noindex with a canonical to another page:** contradictory. One says drop me, the other says I am a copy of that one. Within one site, choose the canonical.
- **Two canonicals** with different values, from theme plus plugin or tag plus HTTP header. The result is unpredictable.
- **Canonical to a redirect, a 404 or a `noindex` page:** the signal is lost. Point to the final URL.
- **Canonical changed by JavaScript** to another value than the raw HTML. Set it in the HTML, or only in JavaScript, never both.
- The Removals tool hides **every** version of a URL for about six months. It does not choose a canonical.

A canonical is a strong hint, not an order. It works when the two pages really are nearly the same and the other signals agree: internal links, sitemap, hreflang and redirects should all name the same URL.

## 4. Print the canonical correctly

- Absolute, with scheme and preferred host, inside a valid `<head>`. A stray `<div>` or `<img>` in the head ends it early, and the canonical is ignored.
- Build it from configuration and the matched route, not from the request. A canonical made from `$_SERVER['HTTP_HOST']` and the full request URI repeats the duplicate, and a forged host header can poison it in a cache.

```php
$page = max(1, (int) ($_GET['page'] ?? 1));
$query = $page > 1 ? '?' . http_build_query(['page' => $page]) : '';
$canonical = rtrim($siteUrl, '/') . $routePath . $query;
echo '<link rel="canonical" href="' . htmlspecialchars($canonical, ENT_QUOTES, 'UTF-8') . '">';
```

Here `$siteUrl` is a setting and `$routePath` the clean path of the matched route. Only parameters on your allow-list, those that change content, may appear.

For a PDF or other file, send a header:

```text
Link: <https://www.example.com/guides/boiler-care>; rel="canonical"
```

## 5. Stop making new duplicates

Fix the source. Link to the preferred URL everywhere, build links from route names, and keep parameters in one fixed order. Track internal clicks with analytics events: `utm_` tags on internal links create duplicates and also overwrite the visit's real source.

## 6. Verify

Run the loop from step 1 again. Then in URL Inspection compare **User-declared canonical** with **Google-selected canonical** for five to ten URLs. Use the indexed result, because the live test does not evaluate duplicates. Changes take days, and a page can stay in its old group for about two weeks. "Alternate page with proper canonical tag" is the wanted result, not an error.

## Report

Show a table: duplicate pattern, number of URLs, chosen fix, file or rule changed, test result. Note any case where Google's choice was better than the user's and you kept it. Get approval before site-wide redirects or `noindex`, because either can remove pages that earn traffic.
