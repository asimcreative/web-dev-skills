---
name: shopify-hydrogen-choice
description: Decides between a Shopify theme, a theme with custom parts, and a headless storefront with Hydrogen or another framework, using requirements, apps, team and running cost. Use when somebody asks "should we go headless", "Hydrogen or Liquid", "is Next.js faster for Shopify", when a theme feels too limited or slow, before quoting a custom storefront, or when an existing headless store has become too costly to keep.
license: MIT
---

# Theme or headless

Headless is usually chosen for speed or freedom and regretted for upkeep. A theme gets the editor, apps, consent, redirects and new Shopify features for free. A custom storefront has to build or give up each of them. Write down what cannot be done with a theme. If that list is empty, the decision is made.

## 1. Collect facts, not wishes

| Ask | Because |
| --- | --- |
| Which exact page or function is not possible today? | "More modern" is a design task, and a theme can do it |
| Who changes the content, and how often? | Without the theme editor they need a CMS or a developer |
| Which apps are installed, and what do they show on the storefront? | App blocks and embeds do not exist outside a theme |
| Who maintains the code after launch, with which budget? | Framework, API and hosting updates never end |
| What are the current speed numbers, from real users? | Most slow themes are slow because of apps and images, which move along |
| Which other systems must appear in one interface? | The strongest honest reason for headless |
| Which date must it be live? | A theme project is far shorter |

## 2. Test the reason

| Reason given | Check first |
| --- | --- |
| "Headless is faster" | Measure the theme with apps switched off on a copy. If it is fast then, remove apps instead |
| "We want a unique design" | Sections, blocks and custom CSS or JavaScript allow nearly any layout |
| "We want app-like pages" | View transitions, section rendering and the Ajax cart may be enough |
| "Our developers know React" | A real point, but so is learning Liquid once against maintaining a whole storefront |
| "We need content from our CMS" | Metaobjects, or a sync into Shopify, solve many cases |
| "Special checkout" | Going headless does not change this. Checkout stays with Shopify in both cases |
| "One shop inside an existing product or app" | Good reason. Also look at Storefront Web Components first |
| "Complex configurator" | Often one island in a theme page, loaded as a custom section |
| "Many brands or channels on one code base" | Good reason, if there is a permanent team |

## 3. The middle ground

Look at these before a full rebuild:

- **Theme plus one custom part.** A React or web component bundle in a section, with data from the Storefront API. It handles configurators, bundles and quizzes.
- **Storefront Web Components or a buy button** in an existing website that needs a few products and a cart.
- **Theme for the shop, another system for content**, on a subdomain or behind a proxy.
- **Checkout Kit** when the real need is a mobile app.

## 4. If headless, know what you take over

| Free in a theme | Your work when headless |
| --- | --- |
| Theme editor and section presets | A CMS with preview, and training |
| App blocks: reviews, wishlist, search, chat, upsell | One API integration per app, or another app |
| Canonicals, `hreflang`, sitemap, redirects | Build and test each one |
| Cookie banner, pixels, analytics | Wire the consent and analytics libraries by hand |
| Markets: currency, language, local URLs | Pass country and language in every query |
| Customer accounts and login | Connect the Customer Account API |
| Hosting, scaling and rollback | Oxygen, or a host you operate and pay for |
| New Shopify features on the day of release | Later, when you build them |

Add a line of cost to each row. This table is normally where the decision falls.

## 5. Current state of the tools

Check the Hydrogen docs at the time of the decision, because the product changed in 2026:

- From version `2026-10`, Hydrogen is a **toolkit** for commerce logic (cart, variants, analytics, request handlers) that you add to Next.js, React Router or another framework. It has React and Vue bindings and no ready-made interface components.
- Versions up to `2026-04` were a full framework based on Remix and React Router. Shopify calls that Legacy Hydrogen and recommends migrating. Most tutorials and starter themes still describe it. Do not begin a new project on it.
- **Oxygen**, Shopify's hosting, costs nothing extra on the usual paid plans, but not every plan type has it. It runs code in a worker environment, so Node packages that need the file system or native modules fail. Your framework decides whether it can run there.
- Other hosts work through the Headless sales channel. Then you pay for hosting and traffic.
- The Storefront API follows the quarterly versions. Someone must update it at least once a year.

## 6. Score it

Give 0 to 2 points each: a named need that a theme cannot meet; a permanent development team; a budget for at least two years of upkeep; few storefront apps; an editorial team that accepts a CMS; several channels using the same back end.

- **0 to 5:** theme, with the money spent on design, speed and content.
- **6 to 8:** the middle ground from step 3, or a small proof first.
- **9 or more:** headless is reasonable. Zero points for the team or for the upkeep budget is a no at any total.

The points order the conversation. They are not a measurement, and the user may weigh them differently.

## 7. Prove it before the contract

Build one product page and the cart with real data, in two weeks at most. Include one app feature that the store needs, one language or currency switch, consent and one redirect. Then compare with the improved theme on the same phone: time to first content, interaction delay, hours spent, and what an editor can change alone.

If headless wins, launch in parts. Move the site only when the old URLs, redirects, structured data, tracking and accounts pass the same checks as before.

**For an existing headless store that costs too much:** list the features that really need it, price a theme with those as sections, and plan the return like a migration, with a URL map.

## Report

Give a one-page recommendation: the need that decides it, the options with build cost and yearly cost, what is lost in each, the apps affected, the risks, and what would change the answer. Name the numbers that are estimates. The choice of architecture and budget belongs to the user, so do not start a rebuild before they confirm it.
