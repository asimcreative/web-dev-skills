---
name: freelance-website-care-plan
description: Designs a monthly website maintenance offer with clear limits, a price based on real time, a working routine and an honest monthly report. Use when a client asks what maintenance costs, when offering a care plan after launch, when support is unlimited and unpaid, when taking over a neglected WordPress, Shopify or Laravel site, or when a client asks what they pay for each month.
license: MIT
---

# Freelance website care plan

A care plan fails in two ways: "unlimited support" which eats the month, or a fee for which nothing visible happens until the client cancels. Sell a fixed routine, a limited amount of time, and proof.

## 1. Look before you quote

Taking over an unknown site at a standard price is a gamble. Do a paid first check, and give the result to the client whether they sign or not:

- versions of core, plugins, theme, packages, PHP, database; what is abandoned,
- backups: do they exist, where, and **has a restore ever worked**?
- admin accounts, old staff, shared passwords,
- signs of a past hack, unknown files, spam pages in search results,
- who owns domain, hosting, licences, analytics, payment account,
- custom code inside a parent theme or edited plugins,
- forms, checkout and email: do they work today?

Repairs found here are a separate project. Without it, the first month is unpaid clean-up.

## 2. What goes in

| Part | Be exact about |
| --- | --- |
| Updates | What, how often, tested where, what happens if one breaks the site |
| Backups | How often, how many kept, stored away from the server, restore test every quarter |
| Monitoring | What is checked (home page, checkout, certificate, domain expiry), how often, who gets the alarm |
| Security | Updates and hardening. **Not** "guaranteed safe" |
| Small changes | Hours per month, smallest unit, whether unused hours expire |
| Reaction time | First answer, not the solution. In which hours and time zone |
| Report | Monthly, one page |

Not included, in writing: new features, content writing, SEO growth, repairs after others changed something, faults of the host or outside services, hacks through stolen passwords, emergencies outside the hours, licence costs.

Do not promise uptime. You do not control the server. Promise what you do when it goes down.

## 3. Levels which differ in a real way

```text
              Basic                Shop                  Shop plus
For           Small company site   Shop, 1 to 20 orders  Shop, sales campaigns
Updates       Monthly              Weekly, on staging    Weekly, on staging
Backups       Daily, 30 days       Daily plus before     Hourly database
                                   each update
Checks        Home page, form      Plus a test order     Plus speed
Changes       0.5 hours            2 hours               5 hours
First answer  2 working days       1 working day         4 working hours
```

A shop on a monthly update rhythm carries more risk than a small company site. Recommend the level that fits the damage of a bad day, not the most expensive one. Two levels are enough for most freelancers.

## 4. The price

```text
monthly time = updates + checks + report + messages + average of small changes
               + one bad incident per year / 12
price        = monthly time x rate + tools + licences + reserve
```

Measure the time for three months on real sites. Typical mistakes: messages are not counted, and a break after an update is "bad luck" though it comes every year. Shared tools can be spread over all clients.

Compare it for the client with their own numbers: orders per day, and what one day offline costs them. Do not frighten them with invented hacker statistics.

Agree: paid in advance, start date, one month's notice, price changes once a year with notice, and what happens when the payment stops (the plan ends, backups are handed over, and the site is not touched).

## 5. The routine

Weekly, or as agreed:

1. Backup, and check that the file is complete and not zero bytes.
2. Read the change notes for major versions. Security releases do not wait for the weekly day.
3. Update on staging. Check the main path: home, product, cart, checkout, form, login, email.
4. Update live at a quiet hour, never on Friday evening or before a sale.
5. Repeat the short check on live. Look at the error log after an hour.
6. Write one line into the log: date, what, result.

If an update breaks something: go back first, search second.

Quarterly: restore a backup to another place and open it. Review admin accounts, licences and expiry dates. Remove unused plugins. Compare speed with the last quarter.

```bash
wp core check-update && wp plugin list --update=available --fields=name,version,update_version
wp db export "before-$(date +%F).sql" && ls -lh before-*.sql
```

Store the export outside the public folder, and delete old ones. A database dump in the web root is a data leak.

Use one checklist per client. Do not press "update all" for twenty sites at once. A faulty release would break them all together.

## 6. The monthly report

One page, true in every line:

```text
Example Store, May
Updates: 14 (3 security). One returned to the older version: the shipping plugin
  4.2 calculated wrong prices. The maker knows, I check again in June.
Backups: 31 of 31. Last restore test: 3 April, successful.
Offline: 22 minutes on 11 May, fault at the host.
Small changes: 1.5 of 2 hours (banner, opening times).
Please decide: the domain ends on 2 July. Your card there has expired.
Recommendation: PHP 8.2 gets no more security fixes after the end of this year. The move takes about
  4 hours, separate price.
```

Check every support date against the maker's page before it goes into a report. Nothing happened? Say what was checked. Never invent blocked attacks or copy big numbers from a security plugin without context.

## 7. Hours and limits

- Tell the client at 80 percent of the hours, not after 120.
- Carrying hours over: none, or one month. Saved hours turn into a project nobody planned.
- A new feature is a quote, also when there are hours left, if it needs design or testing.
- Holidays: name a real replacement, or say plainly that only emergencies are handled. One person cannot sell 24/7.

## 8. Ending well

Hand over the last backup, licences, access, log and open points. Remove your own accounts and tokens. A client who leaves without trouble comes back or recommends you.

## Report

Give the check result, the proposed level with reasons, the text of the offer with limits, the time and price calculation (for the user only), the checklist and a sample report with example data marked as such. Ask for approval before you update, restore or delete anything on a live site, buy licences, or send the offer.
