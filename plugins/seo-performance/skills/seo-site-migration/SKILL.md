---
name: seo-site-migration
description: Plans and checks a website move that changes URLs or domain, such as a rebrand, HTTP to HTTPS, a new CMS or shop platform, or merging sites, so search traffic and links carry over. Use before launch of a redesign with new URLs, when changing domain name, or when traffic fell after a migration. Covers the order of work, launch day and monitoring; for building the redirect list itself use seo-redirect-map.
license: MIT
---

# Site migration

Traffic is lost in migrations for ordinary reasons: a forgotten `noindex`, redirects to the home page, pages nobody listed, and a domain, design and content change all on one day. The work is mostly done before launch.

## 1. Decide what is changing

| Change | Change of Address tool | Main risk |
| --- | --- | --- |
| New domain or subdomain | Yes, for every old variant | Old host switched off too early |
| HTTP to HTTPS, or www to non-www | No | Mixed content, redirect chains |
| New paths on the same domain | No | Missing redirects |
| New CMS or design, same URLs | No | Lost content, links and tags |
| Same URLs, new server only | No | DNS, firewall, speed |

Change one thing at a time where the business allows it. If design, content and domain all change together, nobody can tell which one caused a drop. Avoid the busy season.

## 2. Save the "before" picture

You cannot recreate this after launch.

- Full crawl of the old site: status, title, canonical, robots tag, main heading, inbound links.
- Search Console: top pages and queries for 16 months, and the Links report. The screen export stops at 1,000 rows, so use the API for larger sites.
- Analytics: landing pages with revenue or leads.
- Server logs for old URLs that still get visits. These include URLs that no crawl will find.
- Current rich results, hreflang sets and Core Web Vitals.

Merge all sources into one list of old URLs. This list drives the redirect map and the after-launch test.

## 3. Prepare the new site

- Keep URLs that work. A new URL needs a reason.
- Carry over titles, body text, structured data, image alt text and **internal links**. New designs often drop the text on category pages and cut the footer or related links.
- Protect staging with a password rather than only `noindex` or robots.txt. A staging rule copied to live is the most common launch accident.
- Canonicals, hreflang, sitemap and `og:url` must contain the new live host. Search the rendered HTML for the staging host name.
- Move images and PDFs as well, with redirects.
- Verify old and new hosts in Search Console now, all variants, with the same account. DNS verification survives a rebuild; an HTML file may not. If the new domain had an earlier owner, check it for manual actions and leftover removal requests.

Test the redirect map on staging and fix it until it passes.

## 4. Launch day, in this order

1. Lower the DNS time to live a day or more before.
2. Put the new site live. Check that `noindex`, robots blocks and passwords are gone.
3. Switch on 301 or 308 redirects at the server or CDN. One hop, old URL to its closest match.
4. Run the redirect test on the whole old URL list, then crawl the new site.
5. Check ten key pages by hand: status 200, self canonical, content present, forms and checkout working, analytics receiving.
6. Submit the new sitemap. Keep a sitemap of the **old** URLs submitted for some weeks, so you can watch its indexed count fall. Warnings about redirects in it are expected.
7. For a domain change, run Change of Address for each verified old variant, including www, non-www and unused subdomains. It checks for a 301 from the old home page. It does not include subdomains by itself, and it works on whole hosts, not folders.
8. Update ads, email templates, the business profile, social links, and payment or login callback URLs.

Launch early in the week with the developers present. Agree the rollback rule beforehand: which failure, seen by whom, within how many hours.

## 5. Watch

| When | Look at |
| --- | --- |
| First hours | 404 and 5xx in server logs, orders and leads |
| Daily for two weeks | Top 100 old URLs still redirecting, new URLs being crawled |
| Weekly for three months | Indexed count falling on old and rising on new, clicks for both added together |

Some movement for a few weeks is normal, and longer for a large site. A fall that is limited to one template, or that keeps growing after a month, is a fault to investigate:

- Pages missing from the map, or sent to the home page (Google treats these as soft 404s).
- Redirects sent as 302, or made by JavaScript.
- Content, internal links or structured data lost in the new templates.
- Old and new site both live with no redirect.
- A robots rule on the new host, or on the old one, where it hides the redirects.

## 6. Keep the old domain

Keep redirects at least one year, and longer if any still get visits. The Change of Address link lasts 180 days, after which the old site is treated as unrelated. Renew the old domain for years: an expired one can be bought and filled with spam under your old name. Do not start a second move while the first is settling.

## Report

Hand over the change list, the old URL list with its sources, redirect test results, the launch checklist with names, and the watch dates. Say which losses are possible, and do not promise that traffic will hold. DNS changes, redirects on the live host, Change of Address and switching off the old server each need the user's clear approval.
