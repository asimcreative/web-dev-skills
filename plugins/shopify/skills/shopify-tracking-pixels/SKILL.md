---
name: shopify-tracking-pixels
description: Moves Shopify tracking into web pixels with correct consent, one purchase event per order and matched browser and server events. Use when purchases are counted twice or missing in GA4, Meta or Google Ads, when scripts in theme.liquid or Additional scripts stopped firing at checkout, when a custom pixel shows no events, when Tag Manager preview does not connect, or when consent must be respected in Europe.
license: MIT
---

# Shopify tracking pixels

Checkout no longer runs theme scripts, so tracking code was moved one piece at a time and often left running in two places. The usual result is purchases counted twice and page views without consent. List what is firing before you add anything.

## 1. Inventory every sender

| Place | Look for |
| --- | --- |
| **Settings > Customer events** | App pixels and custom pixels, and their status |
| Sales channel apps (Google, Meta, TikTok) | They send browser events, and often server events too |
| `theme.liquid`, snippets and app embeds | `gtag(`, `fbq(`, `GTM-`, `ttq.` |
| Old post-purchase and Additional scripts boxes | Purchase code that may still be there |
| Script tags from old apps | These stop loading on storefronts on 1 March 2027 |
| Tag Manager container | Tags that repeat something from the list above |
| Server | Conversion API or Measurement Protocol jobs |

Then place one test order with the network panel open and count the purchase requests per platform. Write the number down. The target is one, or one browser and one server event with the same ID.

## 2. Choose one route per platform

| Situation | Choose |
| --- | --- |
| The platform has an official channel app that covers the events | The app. It handles consent and server events, and somebody maintains it |
| You need an event or field that the app lacks | A custom pixel for that platform, with the app's tracking turned off |
| You build an app | A web pixel extension, activated with `webPixelCreate` |
| Many small tags | Tag Manager inside one custom pixel, knowing the limits below |
| Heatmaps, session recording, A/B tools | Not possible in a pixel, because it cannot see the page. Use an app embed on the storefront; checkout stays out of reach |

## 3. Know the sandbox

- App pixels run in a web worker and have no DOM. Custom pixels run in a sandboxed frame. Neither can read the page, the theme's variables or its `dataLayer`.
- A custom pixel is **JavaScript only**. Remove the `<script>` and `<noscript>` tags from the vendor's code.
- `window.location` is the address of the frame. Use `event.context.document.location.href`, or every page is reported as a strange sandbox URL.
- Theme code can pass its own event with `Shopify.analytics.publish('size_guide_opened', { product: 'lamp' })`. The pixel reads it in `event.customData`.
- Never put a secret key or a customer list in a pixel. Every visitor can read the code.

## 4. Write the pixel

This GA4 example shows the parts that are usually wrong: consent from the visitor, the real page address, and an order ID.

```js
const TAG_ID = 'G-XXXXXXX';
const state = (allowed) => (allowed ? 'granted' : 'denied');
const toConsent = (privacy) => ({
  analytics_storage: state(privacy.analyticsProcessingAllowed),
  ad_storage: state(privacy.marketingAllowed),
  ad_user_data: state(privacy.marketingAllowed),
  ad_personalization: state(privacy.marketingAllowed),
});

window.dataLayer = window.dataLayer || [];
function gtag() { window.dataLayer.push(arguments); }

gtag('consent', 'default', toConsent(init.customerPrivacy));
api.customerPrivacy.subscribe('visitorConsentCollected', (event) => {
  gtag('consent', 'update', toConsent(event.customerPrivacy));
});
gtag('js', new Date());
gtag('config', TAG_ID, { send_page_view: false });

const script = document.createElement('script');
script.async = true;
script.src = `https://www.googletagmanager.com/gtag/js?id=${TAG_ID}`;
document.head.appendChild(script);

analytics.subscribe('page_viewed', (event) => {
  gtag('event', 'page_view', {
    page_location: event.context.document.location.href,
    page_title: event.context.document.title,
  });
});

analytics.subscribe('checkout_completed', (event) => {
  const checkout = event.data.checkout;
  gtag('event', 'purchase', {
    transaction_id: checkout.order?.id ?? checkout.token,
    value: checkout.totalPrice?.amount ?? 0,
    currency: checkout.currencyCode,
    page_location: event.context.document.location.href,
  });
});
```

The sample in Shopify's help pages sets every consent signal to `granted`. Do not copy that part. It claims a permission that the visitor never gave.

Decide with the user what "value" means: with or without tax and shipping. Use the same rule for the browser, the server and the ad platform, or the reports never agree.

## 5. Consent

- In the pixel's settings, set the permission it needs (marketing, analytics, preferences) and whether it counts as a data sale. New custom pixels start with marketing and analytics required, and count as a sale.
- Where consent is needed, Shopify holds the pixel back and replays the events after the visitor accepts. No events before the banner is answered is correct behaviour.
- The banner is under the customer privacy settings. Another banner must report its result through the Customer Privacy API with `setTrackingConsent`, only after a real choice by the visitor. Otherwise Shopify never learns about it.
- Theme scripts are not held back for you. Check `window.Shopify.customerPrivacy.marketingAllowed()` in each one, or move it into a pixel.
- Which countries need what is a legal question. Ask the user for the decision.

## 6. The purchase event

- `checkout_completed` fires once per checkout, usually on the thank you page. With an upsell offer after payment it fires on the first offer page, so the added item is not in the value.
- It does not fire if the page never loads, for example when a customer closes a bank app early. Browser tracking always loses some orders. A server event from the `orders/paid` webhook fills the gap.
- Send the **same event ID** from browser and server so that the platform can drop one. Derive it from the order ID and not from the clock. Compare the exact strings: one side often sends `gid://shopify/Order/123` and the other `123`.
- Filter out test orders on the server side.

## 7. Switch without a gap or a double count

1. Build the pixel and save it without connecting.
2. In a quiet hour, remove the old code or turn off the app's tracking, and connect the pixel straight after.
3. Do not run both "for comparison" with the same platform ID. Use a second test property.
4. Note the date in the analytics tool, because numbers will change on that day.

## 8. Test

1. Subscribe to `all_standard_events` in a test pixel and log them to see what arrives.
2. Use **Test** in Customer events, which opens the Shopify Pixel Helper. It does not work for stores in private mode or headless stores. Google's preview mode does not see tags inside a pixel.
3. Run four orders: accepted consent, refused consent, an accelerated wallet such as Shop Pay, and one with a discount.
4. Compare one full day after launch: orders in Shopify against purchases per platform. Expect fewer in the browser, never more. More means a duplicate.

## Report

Give the table of senders before and after, the route chosen per platform, consent settings, the results of the four orders, the one-day comparison and the known gaps. Get approval before disconnecting a live pixel, changing consent settings, or sending customer data to a new platform.
