---
name: analytics-ga4-setup
description: Sets up or repairs Google Analytics 4 so its numbers can be trusted, covering consent mode, a short list of key events, ecommerce purchases without duplicates, cross-domain and referral settings, data retention and checks in DebugView. Use when installing GA4 or gtag, purchases double count or are missing, conversions or key events are wrong, consent banners break tracking, or Measurement Protocol server events are needed.
license: MIT
---

# GA4 setup that can be trusted

The typical GA4 property was created in a hurry: every click marked as a key event, purchases counted twice on page reloads, payment providers showing as the top referrer, data deleted after two months, and consent wired so that either nothing or everything is tracked. Plan the events first, then implement and prove each one.

## 1. Agree the measurement plan

With the owner, list the few actions that matter: purchase, lead form sent, sign-up, booking. For each: event name, when exactly it fires (after the server confirms, not on button click), parameters and where their values come from. Use Google's recommended event names where they fit (`purchase`, `generate_lead`, `sign_up`, `add_to_cart`, `begin_checkout`), because reports and integrations expect them.

Limits to design around (check the current list in the GA4 docs): event names up to 40 characters, 25 parameters per event, parameter values up to 100 characters, 25 user properties. Custom parameters must be registered as custom dimensions to appear in reports.

## 2. Property settings first

- **Data retention:** raise from 2 months to 14 months for standard properties, or exploration reports lose history.
- **Unwanted referrals:** add payment providers and your own other domains, or sessions restart at the return from payment and credit it.
- **Cross-domain measurement** if a journey spans domains.
- **Internal traffic** rule for office IPs, and filter it once verified.
- **Enhanced measurement:** check which events it already sends (page views on history changes for single page apps, scrolls, outbound clicks, form interactions). Turn off what duplicates your own events.
- **Data redaction** for email addresses and query parameters that can hold personal data.

## 3. Consent mode

In regions that need consent, set defaults before any tag sends data, then update from the banner:

```js
window.dataLayer = window.dataLayer || [];
function gtag() { dataLayer.push(arguments); }
gtag('consent', 'default', {
  ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied',
  analytics_storage: 'denied', wait_for_update: 500,
});
gtag('js', new Date());
gtag('config', 'G-XXXXXXXXXX');

// called by the consent banner when the user accepts analytics
function onAnalyticsConsent() {
  gtag('consent', 'update', { analytics_storage: 'granted' });
}
```

The `default` call must come before `config`. Use the consent tool's integration if it provides one rather than hand-wiring, and set defaults per region if rules differ. Whether to run with tags blocked until consent or with cookieless pings before consent is a legal choice for the owner; do not decide it alone.

## 4. Purchases without duplicates

```js
gtag('event', 'purchase', {
  transaction_id: order.id,
  value: order.itemsTotal,
  currency: order.currency,
  tax: order.tax,
  shipping: order.shipping,
  items: order.items.map((i) => ({ item_id: i.sku, item_name: i.name, price: i.price, quantity: i.qty })),
});
```

- Fire on the confirmation page only once per order: mark the order as tracked on the server and do not print the event again on reload.
- Always send `transaction_id`; GA4 drops repeated purchases with the same ID from the same user, but not across users or devices.
- `currency` is required whenever `value` is sent. Google defines `value` as the item total without tax and shipping; send those in their own parameters.
- Payments confirmed later (bank transfer, webhooks) need a server-side event.

## 5. Server-side events

Measurement Protocol sends events from your server:

```bash
curl -sS --max-time 10 -X POST "https://www.google-analytics.com/debug/mp/collect?measurement_id=G-XXXXXXXXXX&api_secret=$GA_API_SECRET" \
  -H 'Content-Type: application/json' \
  -d '{"client_id":"123456.7654321","events":[{"name":"purchase","params":{"transaction_id":"T-1001","value":49.0,"currency":"EUR"}}]}'
```

The `/debug/` endpoint validates without recording; remove it for real sends. Send the `client_id` from the user's `_ga` cookie so the event joins their session. Keep the API secret on the server only. Google also offers the newer Data Manager API for server-to-server data; read the current docs before choosing.

## 6. Key events and privacy

Mark only the agreed actions as key events. Never send personal data (email, name, phone, full addresses) in event parameters, page URLs or titles; it breaks Google's terms and privacy law. Check form pages that put emails in the URL.

## 7. Verify

Use DebugView with Tag Assistant or the debug flag, then:

1. Accept and reject consent and check what is sent in each case (DevTools Network, `collect` requests).
2. Complete a real test purchase, reload the confirmation page, and confirm one purchase.
3. Pass through the payment provider and check the session source stays the same.
4. After 24 to 48 hours compare GA4 purchases and revenue with the shop's orders for the same days. Expect some gap from consent and blockers; a big or growing gap is a bug.

## Report

Deliver the measurement plan, the settings changed, the code added, test results per event, and the reconciliation with order data. Consent behaviour, retention and data sharing settings need the owner's approval, and privacy decisions belong to whoever is responsible for compliance. Never paste the API secret into tickets or chat.
