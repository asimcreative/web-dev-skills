---
name: shopify-script-migration
description: Finds and replaces retired Shopify checkout customizations, namely Shopify Scripts (line item, shipping and payment), checkout.liquid, additional scripts and script tags, with native settings, Functions, checkout extensions and pixels. Use when Scripts stopped running, discounts or hidden shipping and payment rules silently vanished from checkout, Thank you page tracking broke, or a Plus store asks what replaces its Ruby scripts.
license: MIT
---

# Replace retired checkout customizations

Shopify Scripts could no longer be edited from April 15, 2026, and stopped running on June 30, 2026. Nothing showed an error. Checkout simply went on without the rule, so a store can have charged full price or shown the wrong shipping rates for months. Find what each old customization did before choosing a replacement.

## 1. Collect what existed

The Ruby code is the specification. Get every piece of it:

- The Scripts report in the admin, if the store still has it, with its export. Read the current help page for where it is now.
- Copies in the agency's repository, old tickets, and the store's handover notes.
- Old `checkout.liquid` and the "additional scripts" box content, from theme backups or the agency.
- Script tags and tracking snippets that ran on the Thank you and Order status pages.

If no code survived, rebuild the rules from evidence: order discounts from before the cut-off date, support tickets, and the promotion calendar. Mark any rule rebuilt this way as a guess for the merchant to confirm.

## 2. Write each rule down in plain words

| Script | Rule in words | Still wanted? | Replacement |
|---|---|---|---|
| Line item | 10% off 3+ items tagged "bundle" for VIP customers | Yes | Native discount with segment, or Discount Function |
| Shipping | Hide express for PO boxes | Yes | Delivery customization function |
| Shipping | Free standard shipping over a threshold | Yes | Native free shipping discount |
| Payment | Hide cash on delivery above an amount | Yes | Payment customization function |

Ask the merchant to confirm the "still wanted" column. Old scripts often encode a sale that ended years ago.

## 3. Map to the replacement

| Old behaviour | Use |
|---|---|
| Percentage, fixed, buy X get Y, tiered by amount | Native discount first |
| Discount based on tags, metafields, attributes, quantity per line | Discount Function |
| Change line price for bundles, merge or expand lines | Cart Transform function |
| Hide, rename or reorder shipping rates | Delivery customization function |
| Lower a shipping rate | Delivery discount (native or function). Delivery customization cannot change a price |
| Hide, rename or reorder payment methods | Payment customization function |
| Block checkout (quantity limits, address rules) | Cart and checkout validation function |
| Fields, notes, banners in checkout | Checkout UI extension |
| Tracking on the Thank you page | Web pixel or the platform's own channel apps |
| Order status page content | Thank you and Order status UI extensions |

Then decide who provides each one:

- An App Store app that already does the job. Works on any plan, no code to maintain. Check that it does exactly the rule, not "almost".
- A custom app with functions. Needs a Plus store, which most Scripts stores were.
- Native settings. Always the first choice when they fit.

## 4. Know the differences from Scripts

- Function discounts run side by side and do not see each other's result. A Script could look at the cart after earlier changes. Rules that depended on order now depend on combination settings.
- Up to 25 functions per Function API can be active on a store (raised from 5 in 2025).
- Functions cannot fetch data during checkout. Put the data they need in metafields before the buyer arrives.
- Delivery and payment customizations act on what Shopify offers. They hide, rename and sort. They cannot invent a new rate or method.
- PO box detection from address text is never perfect. Tell the merchant.
- A function that fails lets checkout go on without it, like the old silent failure. Validation can be set to block when it fails. Choose that for rules that protect money or law.
- Functions run in the buyer's cart and checkout. Whether a given function also applies to draft orders, POS, orders created by API or orders edited in the admin differs by function API and changes over time, so check the current docs for each one before promising staff that the rule covers those orders.

## 5. Build and test in order

1. Native discounts and settings first. They are quick, and they reduce what is left.
2. Validation rules next, because they protect against losses.
3. Delivery and payment customizations.
4. Discount Functions and Cart Transform last, since they have the most cases.

For each function, write fixtures from the old rule table: the case that triggers it, the edge just under it, and a case that must not trigger. Run `shopify app function run` with each fixture and keep them in the repository. See the Discount Functions skill for the build steps.

Then test on a dev or staging store, and compare with orders from before the cut-off: same cart, same customer type, same address. The total, the visible rates and the payment methods must match the rule table, not your memory.

## 6. Turn on in the live store

- Create the customizations in the admin (**Settings > Payments** or **Shipping and delivery**, or the discount pages) and note each ID.
- Turn them on at a quiet time, one group at a time, and place a test order after each group.
- Watch function logs for failures in the first days: `shopify app logs --type function --status failure`.
- Tell support which rules are back, so they can answer buyers.

## 7. Size what was lost

If rules were missing for a period, the merchant may want to know the cost. Query orders in that period that would have matched, and show counts and amounts. Do not refund or contact buyers without the user's decision.

## Report

Give the rule table with each rule's replacement and status, what is now different from the old behaviour, plan limits that blocked a rule, the test results, and the IDs of everything created. Creating or activating discounts, payment and delivery customizations on the live store, installing apps, and any refund need the user's approval.
