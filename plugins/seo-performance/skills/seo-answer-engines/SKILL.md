---
name: seo-answer-engines
description: Sets how a site appears in AI search features and answer engines, choosing which crawlers may fetch it, what may be quoted, and how to measure the traffic, without myths such as special markup or chunked text. Use when asked about AI Overviews, AI Mode, llms.txt, GPTBot, PerplexityBot or ClaudeBot in robots.txt, blocking AI training, "optimise for AI search", or traffic from answer engines.
license: MIT
---

# Answer engines and AI search features

Most advice here is guesswork sold as a method: special schema, text split into chunks, `llms.txt` files, "AI-friendly" rewrites. Google's own guidance says the same practices as for normal search apply, and that none of those extras are needed. The real decisions are about access and quoting, and they are made in robots.txt, meta tags and Search Console.

## 1. Learn the current state first

- Read robots.txt and any firewall or bot-management rules. CDN bot protection often blocks answer-engine crawlers without anyone deciding to.
- Grep the access logs for the tokens below over the last 30 days: hits, status codes, top paths.
- Check pages for `noindex`, `nosnippet`, `max-snippet` and `data-nosnippet`.
- In Search Console, open the Performance report and look for the generative AI search appearance data, and check the setting that controls inclusion in Search generative AI features.

```bash
grep -ohE 'GPTBot|OAI-SearchBot|PerplexityBot|ClaudeBot|Google-Extended|GoogleOther|Googlebot|bingbot|CCBot' access.log | sort | uniq -c | sort -rn
```

`Google-Extended` never appears in logs: it is only a robots.txt token. Google crawls with Googlebot and applies the Google-Extended rule afterwards.

## 2. Separate the three kinds of access

| Purpose | Tokens (check each operator's docs for the current list) | Effect of blocking |
| --- | --- | --- |
| Search and answers with links back | Googlebot, bingbot, OAI-SearchBot, PerplexityBot | Pages cannot be shown or cited there |
| Model training | GPTBot, ClaudeBot, CCBot, Google-Extended | Content is not used for future training; no effect on Google Search |
| Fetches triggered by a user's request | Each operator's user agent for this | Often ignore robots.txt, because a person asked for the page |

Operators change token names and meanings. Before writing rules, read each operator's crawler page and note the date you checked it. Some documented behaviours: one operator's search crawler and training crawler are separate tokens, so a site can allow one and block the other; some operators honour `Crawl-delay`, Google does not.

A common choice is to stay visible in search and answers, but opt out of training:

```text
User-agent: OAI-SearchBot
User-agent: PerplexityBot
Allow: /

User-agent: GPTBot
User-agent: ClaudeBot
User-agent: CCBot
User-agent: Google-Extended
Disallow: /

User-agent: *
Allow: /
```

A crawler obeys only its own most specific group, so a named group replaces the `*` rules for it rather than adding to them. Test each token with a robots tester (see seo-robots-sitemaps). Changes take time to apply, often a day or more.

## 3. Google's AI features specifically

- AI Overviews and AI Mode use pages from the normal Google index. There is no separate crawler and no special markup. Structured data is not required to appear.
- To keep a site out of these features without affecting normal ranking, use the Search generative AI control in Search Console.
- Page-level limits: `nosnippet` and `max-snippet` restrict what can be shown or used as direct input; `data-nosnippet` on an element hides that part. These also limit normal snippets, so test the effect.
- `noindex` removes the page from search entirely, including these features.
- Google-Extended controls use for training and grounding in other Google AI products. It is not a ranking signal and does not remove pages from AI Overviews.
- Google Search does not use `llms.txt`. Adding one neither helps nor harms there. Other systems may read it; treat it as optional documentation, not a ranking file.

## 4. What content work actually helps

The same things that help search: pages that answer one question clearly near the top, facts that are specific and current, original data, named authors, clean HTML that renders without scripts. Do not split pages into fragments, rewrite text for machines, or invent FAQ sections. Answer engines cite pages they can reach, parse and trust. No method guarantees a citation.

## 5. Verify crawler identity

User agent strings are trivial to fake. Before allowlisting a crawler in a firewall, verify it: Googlebot by reverse DNS then forward DNS, others by the IP ranges their operators publish. Block impostors by IP behaviour, not by the user agent alone.

## 6. Measure

- Search Console: generative AI performance data (clicks, impressions, click-through rate) for Google's AI features. Data starts in May 2026, so earlier comparisons are not possible.
- Analytics: group sessions by referrer hostname of answer engines, and by `utm_source` values some of them add. Confirm the values in your own data before building reports.
- Logs: crawl hits by token before and after a robots change.

Expect most answer-engine visits to be small in number and to land on deep pages. Do not report it as a ranking.

## Report

List the access decision per token with the reason, the robots.txt and meta changes, the firewall rules found or changed, and the measurement set up. Get the owner's approval before blocking search crawlers, since that removes the site from those products, and before changing Search Console settings. Make no promise about being cited or shown.
