---
name: seo-hreflang
description: Sets up and repairs hreflang for sites with several languages or countries, including URL structure, return links, x-default and canonicals. Use when the wrong country or language version shows in search, for "no return tags" warnings, en-UK or other invalid codes, a multilingual site launch, or when automatic country redirects cause trouble.
license: MIT
---

# hreflang for languages and countries

hreflang does not raise a page in the results. It lets Google swap in the right version of a page that already appears. It fails silently: one missing return link, and that pair is ignored.

## 1. Decide if it is needed

Use it when the **same page** exists for different languages or countries. That includes US and UK pages in English with different prices.

Do not use it between pages that are not equivalents, for a site in one language, or to point all countries at the home page. If a page has no French version, leave French out of its set.

Do not create a country version unless something really differs: currency, stock, delivery, law or language. Ten English copies with only a flag changed are duplicates, and Google may fold them together.

## 2. Choose the URL structure

| Structure | Good when | Cost |
| --- | --- | --- |
| `example.com/de/` | Default for most sites | Weaker country signal |
| `de.example.com` | Separate teams or hosting | More setup |
| `example.de` | Strong local brand | Each domain builds its own reputation |
| `?lang=de` | Avoid | Hard to segment, easily lost |

Each version needs its own URL. A page that changes language by cookie, IP address or `Accept-Language` at one URL can be indexed in one language only, because Googlebot crawls mostly from the United States and does not send that header.

So **do not redirect by IP or browser language.** Show a banner with a normal link: "You are on the UK site. Go to the German site". Remember the choice in a cookie.

## 3. Write the codes

Language first (ISO 639-1), then an optional country (ISO 3166-1 alpha-2).

| Wrong | Right | Reason |
| --- | --- | --- |
| `en-UK` | `en-GB` | The country code is GB |
| `es-419`, `en-EU` | `es`, `en` | Groups of countries are not supported |
| `be` for Belgium | `nl-BE`, `fr-BE` | `be` is Belarusian |
| `jp`, `cz`, `dk`, `se` | `ja`, `cs`, `da`, `sv` | Country code used as a language |
| `zh-CN` for all simplified Chinese | `zh-Hans` | Script codes are supported |

Give a language-only version (`en`) as well as `en-GB` and `en-US`, so other English speakers have a match. Add `x-default` for everyone else, usually the international page or the country selector. One URL may serve two codes.

## 4. Pick one method

HTML tags, HTTP headers (for PDFs) and the sitemap count the same. Use **one**. The sitemap suits large sets, because tags for 30 languages add weight to every page.

Every page in the set carries the identical full list, including itself:

```html
<link rel="canonical" href="https://www.example.com/en-gb/boots">
<link rel="alternate" hreflang="en-GB" href="https://www.example.com/en-gb/boots">
<link rel="alternate" hreflang="en-US" href="https://www.example.com/en-us/boots">
<link rel="alternate" hreflang="de" href="https://www.example.com/de/stiefel">
<link rel="alternate" hreflang="x-default" href="https://www.example.com/boots">
```

Rules that break most setups:

- Each version has a canonical to **itself**. A German page with a canonical to the English one removes itself from the set.
- Absolute URLs that return 200, are indexable, and are not redirected.
- Links go both ways. If A lists B and B does not list A, the pair is ignored.
- Do not combine `hreflang` with `media` on one tag, and keep the tags inside a valid `<head>`.

Store the link between translations in the data, with a shared group ID on each version, and print the set from published members only. Building it by swapping `/en/` for `/de/` in the URL creates 404s as soon as slugs are translated or a page has no translation.

## 5. Check it

[scripts/check-hreflang.mjs](scripts/check-hreflang.mjs) follows every alternate once and reports missing return links, bad codes, redirects, `noindex` and canonicals that point elsewhere:

```bash
node check-hreflang.mjs https://www.example.com/en-gb/boots https://www.example.com/de/
```

It reads HTML tags only, not headers or sitemaps. Test one URL per template, plus a page with a missing translation, an unpublished one, and page 2 of a list. In URL Inspection confirm that each version is chosen as its own canonical.

Also check what hreflang cannot do for you:

- Text, title, currency and structured data are really in that language.
- `<html lang>` is set for browsers and screen readers. Google detects language from the text, not from this attribute.
- The language switcher uses crawlable links to the same page, not to the home page.

## 6. If the wrong version still ranks

1. The right page is not indexed at all. Solve that first.
2. The pages were not recrawled yet. A pair works only after Google has seen both.
3. Same-language pages are too alike, so Google folds them and shows one. Add real local content, or accept one page.
4. The search is really for the other country, or the other version is much better known. hreflang is a hint.

Machine translation published in bulk, without review or added value, can fall under Google's scaled content abuse policy.

## Report

Give the list of versions with codes and URLs, the chosen method and where it is generated, checker output before and after, pages without translations, and any country version you advise merging. Ask before removing automatic redirects or merging country sites, because prices and legal text may depend on them.
