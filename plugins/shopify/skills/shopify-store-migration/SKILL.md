---
name: shopify-store-migration
description: Moves a live store from WooCommerce, Magento, BigCommerce or a custom platform to Shopify in the right order, with a URL inventory, checked redirects, customers, past orders and a planned domain switch. Use when planning a migration, when traffic or rankings fell after a move to Shopify, when old links give 404, when redirects "do not work", or when customers cannot sign in after the switch. For the CSV format itself see shopify-product-csv.
license: MIT
---

# Shopify store migration

Products are the easy part. Migrations fail on what nobody listed: old URLs with traffic, customers who cannot sign in, past orders that support still needs, and orders placed on the old site during the switch.

## 1. Inventory the old store before promising anything

| Item | Collect | Question to settle |
| --- | --- | --- |
| URLs | Sitemap, a crawl, Search Console pages, analytics landing pages, backlinks | Which ones earn traffic or money? |
| Products | Counts, variants, options, bundles, custom fields, files | Anything with more options or variants than Shopify allows? |
| Customers | Count, consent for email and SMS, groups, store credit | Is the consent recorded per channel? |
| Orders | Years, open orders, refunds in progress | How far back do support and tax rules need them? |
| Money | Gift card balances, subscriptions, loyalty points | Who holds the payment tokens? |
| Content | Pages, posts, reviews, forms, downloads | What is dropped on purpose? |
| Connections | ERP, stock, shipping, email, feeds, tracking | Which ID do they key on? |

Take the crawl and the Search Console export **now**. After the switch the old site is gone, and so is the evidence.

Check payment support for the business country first. Shopify Payments is not offered everywhere, and local currency selling depends on it.

## 2. Map the URLs

Shopify's prefixes are fixed: `/products/`, `/collections/`, `/pages/`, `/blogs/{blog}/`, `/policies/`. Almost every URL changes, so build the map as a file with `Redirect from` and `Redirect to`.

- Keep the old slug as the new handle wherever possible. The map can then be generated and checked by a rule.
- Send each old page to its closest equal. A removed product goes to its collection, not to the home page.
- Some paths can't be redirected at all, among them everything under `/shop`, `/cart`, `/orders`, `/apps` and `/tools`. The default WooCommerce shop page is one of them. Change menus, ads and strong backlinks for those by hand.
- Query strings are unreliable in redirects. For old URLs such as `index.php?product_id=12`, plan a rule at a proxy or accept the loss, and tell the user which.
- `page.html` to `page` can't be a redirect, because Shopify treats both as one URL.
- A redirect works only while the old path gives a 404 on Shopify. If a page exists there, the page wins. Publishing such a page later deletes the redirect.

```bash
node scripts/check-redirects.mjs redirects.csv old-urls.txt
```

It reports loops, chains, duplicates, blocked paths, tag filter paths, and every old URL that has no redirect. See [check-redirects.mjs](scripts/check-redirects.mjs). Import in the admin under **Content > Menus > URL redirects**. The limit is 100,000 below the Plus plan.

## 3. Import in this order

1. **Settings first:** locations, currencies, taxes, metafield definitions. Later data refers to them. Changing the store currency after sales exist is not simple.
2. **Products and images**, a sample first. Save the old ID in a metafield on every product. All later joins depend on it.
3. **Collections, menus, pages, blog posts.** Rewrite internal links in the body text, because old image and page addresses hide there.
4. **Customers.** Passwords can't be moved. Import consent exactly as it was given, never as "yes for all". Overwriting an existing customer also replaces their tags.
5. **Past orders**, last, by an app or the `orderCreate` mutation. The CSV files do not cover orders.

Before step 5:

- Turn off staff order notifications, and pause Flow workflows, order webhooks, fulfilment and accounting apps. Thousands of old orders look like new ones to them.
- Leave `sendReceipt` and `sendFulfillmentReceipt` at `false`. A mistake here emails every past customer.
- Set `processedAt` to the original date. Without it reports show all history as sales of today.
- Keep `inventoryBehaviour` at `BYPASS`, or old sales reduce today's stock.
- Give each order a tag such as `imported`, and store the old order number.
- Trial and development stores accept only five new orders a minute, so time the full import on the real plan.

## 4. Rehearse

Run the whole import twice on a test store with fresh exports. Note the time of each step. Compare by script, not by eye:

| Compare | How |
| --- | --- |
| Counts | Products, variants, images, customers, orders per year |
| Sums | Order totals per month, gift card balances |
| Samples | 20 records of each type, field by field, including the oldest and the strangest |
| Redirects | Request every old URL on the new store and expect one 301 and then a 200 |

```bash
while IFS= read -r path; do
  curl -s -o /dev/null -L --max-redirs 5 --max-time 20 \
    -w "%{http_code} %{num_redirects} $path %{url_effective}\n" "https://example-store.test$path"
  sleep 0.5
done < old-paths.txt
```

A store in private mode answers with its password page, so run this from a browser session with access, or right after opening.

## 5. Switch

1. Lower the DNS time to live a day before. Choose the quietest hour of the week.
2. Put the old store in maintenance mode, so no order comes in on both sides.
3. Export the products, customers and orders that changed since the last import, and load them. Update stock last.
4. Import the redirects, open the store, connect the domain, and wait for the certificate. Remove the domain from the old platform or proxy, because this blocks the certificate.
5. Place a real order with each payment method and refund it.
6. Request the top 100 old URLs again on the real domain.
7. Submit the new sitemap in Search Console. Keep the old property and its data.
8. Turn notifications, workflows and integrations on again, one at a time.

Keep the old store readable by staff for some months. Do not cancel its plan on the day of the switch.

**Rollback:** decide the limit before you start, for example "no working checkout after 60 minutes". Going back means changing DNS and entering the new orders by hand, so it gets harder with each order.

## 6. After the switch

- Read the 404 report and Search Console daily for two weeks, and add redirects for real addresses.
- Invite customers to the new sign-in in one planned email, with an explanation. An unexpected account email looks like fraud.
- Some ranking movement is normal after a large URL change. A fall that lasts points to missing redirects, thinner content, or pages that were left out.

## Report

Give the counts and sums on both sides, the differences with reasons, the redirect coverage as a number, what was not migrated, the switch plan with times and owners, and the rollback limit. Get approval before the order import, before any customer email, before the DNS change, and before the old store is closed.
