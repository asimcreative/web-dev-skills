---
name: seo-traffic-drop
description: Diagnoses a fall in organic search traffic by first proving the drop is real, then splitting it by date, page, query, device and country until one cause fits, such as tracking, technical, a core update, a manual action or seasonality. Use when the user says traffic dropped, "we lost rankings", clicks fell after an update, a deploy or a migration, or the analytics and Search Console numbers disagree.
license: MIT
---

# Search traffic drop

Under pressure, teams guess: an update, a competitor, "the algorithm". Then they change titles everywhere and make it impossible to see what worked. The fix is to locate the drop precisely before touching anything. Most drops trace to a date and to a set of pages.

## 1. Confirm the drop is in search, not in the measuring

Compare the analytics organic sessions with Search Console clicks for the same days.

| Analytics | Search Console | Likely cause |
| --- | --- | --- |
| Down | Flat | Tracking: tag removed, consent banner change, filter, redirect stripping parameters |
| Down | Down | Real search change: continue below |
| Flat | Down | Usually reporting delay or a Search Console data anomaly; check Search Console's data anomalies list |

Also rule out: a seasonal dip (compare with the same weeks last year, Search Console keeps 16 months), a brand campaign that ended, a news spike the year before.

## 2. Find the date

Plot daily clicks and impressions for 16 months. Note the first day of the fall and its shape:

- **Cliff in one day:** deploy, robots.txt, `noindex`, server errors, manual action, hacked content.
- **Slope over one to two weeks:** algorithmic, often a core or spam update rolling out.
- **Slow decline over months:** content ageing, competitors, changed results layout taking clicks.

Line the date up with your deploy log, CMS changes, hosting incidents, and the Google Search Status Dashboard list of ranking updates.

## 3. Split the loss

In Search Console, compare the period after the drop with the same length before. Look at it by:

1. **Page:** is the loss concentrated in a template (all product pages), a folder, or a few URLs?
2. **Query:** branded or non-branded (use the branded queries filter)? A brand loss points to something other than ranking.
3. **Device and country:** a mobile-only drop suggests mobile rendering or mobile usability.
4. **Search type and appearance:** web, image, video, news, Discover; loss of a rich result type after markup changes.
5. **Impressions versus position versus click-through rate:** impressions down means fewer appearances; position steady but clicks down means the results page changed (more ads, AI features, other features above you).

Export the page-level comparison and sort by lost clicks. The top 20 URLs usually explain most of the drop.

## 4. Check the causes that need action first

- **Manual actions** and **Security issues** reports in Search Console. Both are rare but decisive.
- **Page indexing report:** jump in "Excluded by noindex", "Blocked by robots.txt", "Server error (5xx)" or "Not found (404)" on the drop date.
- **Crawl stats:** fall in requests, rise in response time or errors, host problems.
- **URL Inspection** on three lost pages: indexed, chosen canonical, rendered HTML still holds the content.
- robots.txt history, redirects after a migration (see seo-site-migration), and hacked pages (search `site:` plus spam words).

## 5. If it lines up with a core or spam update

Wait until the update has finished rolling out, then about a week more, before judging. Compare a week after with a week before.

- A small drop in position (for example from 2 to 4) across many pages is a relative reassessment. There may be nothing to "fix" technically.
- A large drop across a whole section points to a quality judgment of that content. Read the affected pages as a stranger: are they helpful, original, written by someone who knows, or made mainly to rank?
- Check Google's spam policies against what the site does: scaled content abuse, site reputation abuse (third-party content hosted for ranking), expired domain abuse, doorway pages, link schemes.

Improvements are judged over months, often only at a later update. Say this to the user; do not promise a recovery date.

## 6. Act narrowly

Fix the confirmed cause, on the pages that lost, and log the date. Do not rewrite unaffected pages at the same time. If the cause is unclear, improve the worst-hit pages for readers and keep monitoring rather than making site-wide changes.

## Report

State whether the drop is real, the date and shape, how much of the loss comes from which pages, queries and devices, the cause with the evidence for it, the causes ruled out, and the actions with dates for checking again. Get approval before deploying fixes on production, and before filing any reconsideration request.
