---
name: shopify-translations-rtl
description: Adds a language to a Shopify theme through locale files and store content translations, and makes the layout work right to left for Arabic, Urdu, Hebrew or Persian. Use when a page shows "translation missing", when some text stays in English after publishing a language, when the layout does not flip for RTL, when sliders or drawers move the wrong way, or when Urdu or Arabic letters look disconnected. For countries, currencies and URLs use shopify-markets-setup.
license: MIT
---

# Shopify translations and right to left

A Shopify page mixes text from four places, and each is translated somewhere else. Most "half translated" stores have one of the four finished. Right-to-left support is a separate job, and translating the words does not do it.

## 1. Find where the text lives

| Text | Lives in | Translate with |
| --- | --- | --- |
| "Add to cart", "Sold out", form errors | Theme `locales/*.json` | Locale file or **Edit default theme content** |
| Section headings, banners, menus | Theme settings and store content | Translate & Adapt, or the CSV under **Settings > Languages** |
| Products, collections, pages, metafields | Store data | The same app or CSV, or the Translations API |
| Checkout and customer account | Shopify | Mostly supplied; adjust in the checkout content editor |
| Emails and SMS | **Settings > Notifications** | Per language |
| App widgets, reviews, chat | Each app | The app's own settings |
| Text typed into Liquid or JavaScript | The code | Move it into the locale file first |

Tags can't be translated. If the storefront shows filters built on tags, move them to metafields. Text baked into images needs a second image.

Find hard-coded text in the theme before translating anything:

```bash
grep -rnE '>[[:space:]]*[A-Z][a-z]+( [a-z]+)+[[:space:]]*<' sections snippets blocks templates layout --include='*.liquid'
grep -rnE "(textContent|innerHTML|alert\()[^;]*['\"][A-Z][a-z]+ " assets --include='*.js'
```

## 2. Prepare the locale file

- `en.default.json` stays as the fallback, also when the store's main language is another one. There is exactly one default file.
- File names are language codes: `ar.json`, `ur.json`, `pt-BR.json`. The `.schema.json` files are for the editor and are seen only by staff.
- A theme file may hold 3,400 texts of its own, each up to 1,000 characters.
- Keep `{{ count }}` and other placeholders exactly as they are. Move them where the grammar needs them, but do not translate the names.
- Keys that end in `_html` are not escaped. Keep the same tags, and never put customer input into them.
- Plural forms differ. English has two, Arabic six, and Urdu two. Give each language the forms it needs.

```bash
node scripts/check-locale.mjs locales/en.default.json locales/ar.json
```

The script reports missing and extra keys, changed placeholders or tags, missing plural forms, empty texts and lines left in the source language. See [check-locale.mjs](scripts/check-locale.mjs).

Agree on a short glossary first: cart, checkout, sold out, size, delivery, return. A store that uses two words for "cart" looks machine-made. Have a native speaker read the product page, cart and checkout, not only the file.

## 3. Set language and direction

```liquid
<html lang="{{ request.locale.iso_code }}" dir="{{ request.locale.direction }}">
```

`direction` gives `ltr` or `rtl`, so there is no need for a list of languages. Do the same in every layout file, including `password.liquid`. Current themes in Shopify's Horizon family support right to left. For Dawn and most others, the layout work below is yours.

## 4. Convert the CSS

Replace sides with logical properties. One stylesheet then serves both directions:

| Old | New |
| --- | --- |
| `margin-left`, `padding-right` | `margin-inline-start`, `padding-inline-end` |
| `left: 0` | `inset-inline-start: 0` |
| `text-align: left` | `text-align: start` |
| `border-left` | `border-inline-start` |
| `border-radius: 8px 0 0 8px` | `border-start-start-radius` and `border-end-start-radius` |

Flex and grid already follow `dir`. Remove any `row-reverse` that an earlier attempt added, or it flips twice.

What logical properties do not solve:

```css
[dir='rtl'] .icon-arrow,
[dir='rtl'] .icon-chevron { transform: scaleX(-1); }

[dir='rtl'] .drawer:not(.is-open) { transform: translateX(-100%); }

[dir='rtl'] :is(input[type='email'], input[type='tel'], input[type='url'], .sku, .order-number) {
  direction: ltr;
  text-align: end;
}

:lang(ar) *,
:lang(ur) * { letter-spacing: normal !important; }

:lang(ur) { line-height: 1.9; }
```

- **Letter spacing breaks joined scripts.** Arabic and Urdu letters come apart. Reset it everywhere, buttons included.
- **`text-align: end` inside a left-to-right field** puts the text on the right, where the label is.
- **Drawers are often hidden with `translateX(100%)`**, which ignores `dir`. Turn the sign round for right to left, in whatever rule or variable the theme uses.
- **Flip arrows that mean forward or back.** Do not flip play buttons, clocks, ticks, logos or cart icons.
- **Nastaliq is tall.** Raise the line height and check that badges, buttons and one-line inputs do not cut the letters. A Naskh font is easier to read at small sizes.
- **Fonts:** the theme's Latin font has no Arabic letters, so the browser picks any fallback. Load a font with the right letters for that language only, with `font-display: swap`.

## 5. Fix the JavaScript

- `scrollLeft` is zero or negative in a right-to-left container. Sliders that compare it with positive numbers stop at the first slide. Use `Math.abs(el.scrollLeft)`, or keep the track `direction: ltr` and set each slide back to `rtl`.
- Swipe handlers and arrow keys must swap "next" and "previous".
- `getBoundingClientRect().left` used for menus and tooltips opens them off the screen. Measure from the inline start.
- Slider and carousel libraries usually have an `rtl` option that must be set when they start.
- Build no sentences from pieces in JavaScript. Pass the whole text from Liquid with `{{ 'cart.count' | t: count: 3 | json }}`.

## 6. Mixed text

A phone number, SKU or English brand inside an Arabic sentence can jump to the wrong place, and "+92 300 1234567" can show its plus sign at the end. Wrap such values:

```liquid
<bdi dir="ltr">{{ shop.phone | escape }}</bdi>
<bdi>{{ product.vendor | escape }}</bdi>
```

Use `bdi` without `dir` for text whose direction you do not know, such as reviews and customer names. Print prices with the money filters and do not build them by hand.

## 7. Test

Add a product with a long title, a sale price, sold-out variants and a review in another language. On a phone and a desktop, walk through: header and menu drawer, announcement bar, slider, filters, variant picker, quantity buttons, cart drawer, search suggestions, forms with an error, account, checkout and the order email.

Then search the rendered pages for `translation missing`, and check for sideways scrolling at 360 pixels. An element placed with `left: -9999px` creates a very wide page in right to left. Switch back to English as well, since most RTL fixes break something there once.

## Report

List what is translated per source from step 1 and what is not, the locale check result, the files changed, the components tested in both directions, and the terms that a native speaker should confirm. Say clearly which text was machine translated. Work on a theme copy, and get approval before publishing the theme or making the language visible to customers.
