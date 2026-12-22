---
name: shopify-store-launch
description: Runs the full launch check for a Shopify store, covering payments, shipping, taxes, emails, domain, content, tracking, access and a rehearsed opening. Use when a store is about to go live, when asked for a Shopify launch checklist, before removing private mode or the store password, when switching a domain to Shopify, or when a new store gets visitors but no completed orders. For moving data and old URLs from another platform use shopify-store-migration first.
license: MIT
---

# Shopify store launch

The storefront is what everyone looks at before launch, and it is rarely what fails. Launches fail on a country without a shipping rate, a gateway still in test mode, or an order email in the spam folder. Check from the money outwards.

## 1. Agree on the opening

- The date and hour, who is reachable, and who can decide to stop.
- What must work on day one and what may wait. Write the second list, or it comes back at midnight.
- No design changes in the last two days. Duplicate the live theme and name the copy with the date.
- What the user must supply: legal texts, tax registration, bank details, business address. Without a plan, an address and a payment method, Shopify does not let the store open.

## 2. Blockers

Do not open while one of these fails:

| Area | Proof, not opinion |
| --- | --- |
| Payment | A real card payment went through and was refunded. Test mode is off. Payouts have no open identity check |
| Each other method | One completed order each: wallet, instalments, bank transfer, cash on delivery. Manual methods show their instructions |
| Shipping | For every country in an active market, one address gives a rate. Heavy, small and free shipping carts give sensible rates |
| Tax | Registrations entered, and prices with or without tax as the country expects. Confirmed by the user's accountant, not by you |
| Stock | Quantities loaded at the right location. "Continue selling when out of stock" is off, except where intended |
| Policies | Refund, privacy, terms, shipping and contact pages exist, are linked in the footer and hold no template text |
| Emails | The order confirmation arrives in two different mail services, in the inbox, from the store's own address |
| Access | The business owns the account, the domain and the payment account, not a freelancer. Two-step login is on for all staff |

## 3. Place orders like a customer

Use the test gateway or a test session for the many cases, and a real card for the last one. Store-wide test mode refuses real cards, so on an open store switch it on only for a planned moment.

1. Phone, guest, normal product, home country.
2. Desktop, signed in, discount code, several variants.
3. Foreign address in another currency or language, if sold there.
4. A declined card. The message must be clear, and no order may appear.
5. An express button on the product page, which skips the cart. Check that cart notes, terms boxes and minimum order rules are not needed there.
6. The last piece in stock, bought in two windows.
7. Leave a checkout with an email address and wait for the reminder, if it is on.

Follow one order to the end: staff notification, packing, tracking number, delivery email, partial refund, return. Stock must be right at the end. Cancel all test orders and remove the test customers.

## 4. Domain and email

- Connect the domain, set it as primary and wait until the certificate is active. `www` and the plain domain must both arrive at one address.
- Before changing DNS, copy the existing zone. Keep the `MX` records, or the company's mail stops at the moment of launch.
- Authenticate the sender domain with the CNAME records that Shopify shows. Keep exactly one DMARC record; two are as bad as none. If mails come from an address at `shopifyemail.com`, this step is not finished.
- A free mail address as sender can't be authenticated. Use one on the store's domain.

## 5. Content and theme

```bash
curl -sL --max-time 20 https://example-store.test/sitemap.xml | head -5
grep -rniE 'lorem|your (store|brand) name|example\.com|coming soon|placeholder' templates sections config locales
```

- Remove sample products, the default blog post, empty collections and preview links. Search the content for the old brand name.
- Every menu link, footer link and button opens a page. The 404 and empty search pages offer a way on.
- Each product has a price above zero, an image, a description, a weight if rates use weight, and a barcode if feeds need it.
- Phone first: header, menu, variant picker, cart and checkout with the keyboard open. Then a keyboard-only run through a purchase.
- Titles and descriptions for the home page and main collections, a favicon and a social sharing image.
- Remove unused apps completely, and check that no code of theirs stays in the theme.

## 6. Tracking and privacy

One purchase event per order in each platform, after consent where that is needed. The cookie banner shows in the regions that require it, and refusing it really stops marketing tags. Exclude staff visits if the tool allows it. Note the launch date in the analytics tool.

## 7. Open

1. Turn off test mode. Read the payment page once more.
2. Import redirects if there was an older site.
3. Under **Online Store**, change the access from **Private** to **Public**. This replaces the former password page.
4. In a private window on mobile data, not on the office network: home, product, cart, checkout.
5. Place one real order for a small product and refund it. The gateway may keep its fee.
6. Submit the sitemap in Search Console and request indexing of the home page. Private mode blocked it until now.
7. Turn on ads and newsletters **after** step 5, not at the same time. An hour of broken checkout is cheap without traffic.

**If checkout breaks:** go back to private mode or show a notice, publish the saved theme copy if the theme is the cause, and stop the ads. Decide after 30 minutes, not after three hours.

## 8. The first week

| When | Look at |
| --- | --- |
| First hours | Payment failures, orders without a shipping method, support messages |
| Every day | Abandoned checkouts by step and by country. Many stops at shipping mean a missing or surprising rate |
| Day 2 | Payout started, tax lines correct on real orders |
| Day 3 | 404 list, mail delivery, stock against the shelf |
| Day 7 | Orders in Shopify against purchases in analytics, speed from real users, open items from step 1 |

Visitors but no orders: check in this order whether checkout works in the visitors' country, whether shipping cost appears late, whether the payment methods are the local ones, and whether the traffic is real people.

## Report

Give a table of all checks with result and proof, the blockers that are still open, the test order numbers with refunds, the "after launch" list with owners, and the way back. Say what you could not check, such as tax and legal texts. The user decides on opening. Get approval before turning off private mode, changing DNS, placing a real payment, or starting any campaign or customer email.
