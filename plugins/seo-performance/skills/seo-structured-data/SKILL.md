---
name: seo-structured-data
description: Adds, fixes and reviews JSON-LD structured data that is valid, matches the visible page and still produces something in Google Search. Use when rich results are missing or lost, Search Console reports structured data errors, the user asks for schema markup, FAQ, HowTo, Product, Article, Organization or Breadcrumb markup, or star ratings vanished. Includes a list of retired rich result types. For Liquid themes see shopify-structured-data.
license: MIT
---

# Structured data

Three things go wrong: markup for features that no longer exist, markup that says things the page does not, and two plugins printing the same entity with different values. Valid syntax hides all three.

## 1. Check that the type still does something

Several popular types were retired. **FAQ rich results stopped on 7 May 2026**, HowTo went in 2023, and seven smaller types were phased out from 2025. Read [references/rich-result-types.md](references/rich-result-types.md) before promising a result, then confirm on Google's structured data gallery, because the list keeps changing.

Old FAQ or HowTo markup does no harm if it is truthful, so removing it is tidy-up work. Do not add it to win a rich result, and never suggest that it does.

Structured data makes a page *eligible*. It is not required for AI-generated answers in search, and no special type exists for them.

## 2. See what is on the page now

```js
// Run in the browser console on the live page
[...document.querySelectorAll('script[type="application/ld+json"]')].map((s) => {
  try { return JSON.parse(s.textContent); } catch (e) { return { error: e.message, text: s.textContent.slice(0, 120) }; }
});
```

Also look for `itemscope` (microdata) in the HTML. Find which theme, plugin or tag manager prints each block. If two describe the same product or organisation, switch one off instead of adding a third.

## 3. Choose the type from the page

- One main entity per page, matching what the page is about. A category page is not a `Product`.
- Use the most specific type that is true: `Dentist` rather than `LocalBusiness`, `OnlineStore` rather than `Organization`.
- Site-wide facts (`Organization` with name, logo, `sameAs`) go on the home or about page only.
- Use stable `@id` values, such as `https://www.example.com/#organization`, to connect entities.

## 4. Build it from the same data as the page

Never paste static JSON-LD with a price in it. Generate it from the variables that print the page, and encode it with a real JSON encoder:

```php
$data = [
    '@context' => 'https://schema.org',
    '@type' => 'Article',
    'headline' => $post->title,
    'image' => [$post->imageUrl],
    'datePublished' => $post->publishedAt->format(DATE_ATOM),
    'dateModified' => $post->updatedAt->format(DATE_ATOM),
    'author' => ['@type' => 'Person', 'name' => $post->authorName, 'url' => $post->authorUrl],
];
echo '<script type="application/ld+json">'
    . json_encode($data, JSON_HEX_TAG | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR)
    . '</script>';
```

`JSON_HEX_TAG` matters: without it, a title containing `</script>` closes the block and opens an injection hole. In JavaScript use `JSON.stringify(data).replace(/</g, '\\u003c')`.

Put `Product` markup in the initial HTML. Google can read markup added by JavaScript, but shopping crawls of it are less frequent and less reliable, which hurts price and stock.

## 5. Rules that cause penalties or silent loss

- Everything marked up must be visible to the reader on that page.
- **No stars for yourself.** Reviews about a business on its own site are not eligible when the type is `LocalBusiness` or `Organization`, including reviews from an embedded widget. Product reviews on a product page are fine.
- Do not copy ratings from other websites. No invented, bought or undisclosed incentivised reviews. Do not type in an `aggregateRating` by hand.
- `Product` for a product snippet needs `name` plus one of `review`, `aggregateRating` or `offers`. A merchant listing needs `name`, `image` and an `Offer` (not `AggregateOffer`), on a page where the shopper can buy.
- Price is a number with a dot and no currency sign; currency is an ISO 4217 code in `priceCurrency`.
- Dates are ISO 8601 with a time zone.
- Image URLs must be crawlable. An image host blocked in robots.txt makes the item fail.
- Breaking a content rule can bring a manual action for the site, even when the validator is green.

## 6. Test

1. **Rich Results Test** on the live URL: shows eligibility for Google features and the rendered HTML.
2. **Schema.org validator:** checks syntax and vocabulary for every type, including those Google does not use.
3. Compare five values by eye with the page: name, price, availability, rating count, date.
4. Test the odd cases: product out of stock, no reviews, no image, a title with quotes, a variant. Leave out empty properties instead of printing `""` or `0`.
5. After release, watch the matching report in Search Console. A fall in *valid* items is as important as a rise in errors.

A valid page without a rich result is normal. Google decides per query and device; breadcrumbs, for example, appear on desktop only.

## Report

List the types added, changed or removed, the template that prints each, test results for normal and odd cases, and which rich results are possible today. State plainly that display is not guaranteed. Flag any rating, award or claim you could not match to visible content, and ask the user for proof before publishing it.
