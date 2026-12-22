---
name: shopify-theme-speed
description: Improves Shopify theme Core Web Vitals (LCP, INP, CLS) by fixing hero images, app scripts, fonts and layout shift in order of impact, with field data as proof. Use when a store is slow on mobile, PageSpeed or Lighthouse scores are low, "largest contentful paint" is poor, the page jumps while loading, or apps have added too many scripts. For slow server rendering, use the Liquid performance skill.
license: MIT
---

# Shopify theme speed

Most speed work on Shopify fails because it chases a Lighthouse score on the home page. Buyers land on product and collection pages, on phones, with every app running. Measure those, then fix the largest cause first.

## 1. Get the baseline

- **Field data decides.** Use the web performance report in the admin and the Chrome UX Report. Note LCP, INP and CLS at the 75th percentile, per page type, on mobile.
- **Lab data explains.** Run Lighthouse three times on one product, one collection and the home page, and keep the median. Add `?pb=0` to a preview link so the preview bar does not count.
- List the third-party scripts by size and main-thread time from the browser's Performance panel. Note which app each one belongs to.

If the store has little traffic, there may be no field data. Say so, and treat lab data with care.

## 2. Find which metric fails, then where

| Failing | Look first at |
|---|---|
| LCP, the largest image starts late | Lazy loading, CSS background image, slider or fade-in, image added by JavaScript |
| LCP, the image is large | `sizes` missing or wrong, only one width |
| LCP, everything is late | Server time, blocking scripts in the head, fonts |
| INP | App scripts, tag manager, large variant or filter handlers |
| CLS | Images without dimensions, announcement bars, app widgets, late fonts |

## 3. Fix the LCP image

```liquid
{%- if section.index > 2 -%}
  {{ image | image_url: width: 2000 | image_tag: loading: 'lazy', sizes: '100vw', widths: '400, 800, 1200, 1600, 2000' }}
{%- else -%}
  {{ image | image_url: width: 2000 | image_tag: loading: 'eager', fetchpriority: 'high', sizes: '100vw', widths: '400, 800, 1200, 1600, 2000' }}
{%- endif -%}
```

`section.index` is blank in the editor, in fetched sections and in statically rendered ones, and then this code loads the image early, which is the safe side.

- Give `fetchpriority: 'high'` to one image per page. In a slideshow, only the first slide gets it. If three images are "high", none is, so the snippet above belongs in the hero section only.
- In a product grid, only the first row is eager.
- `sizes` must describe the real layout. `100vw` on a half-width image downloads about four times the pixels.
- Do not fade in the LCP image or its section. Remove scroll animations from the first screen.
- Replace a CSS `background-image` with an `<img>` and `object-fit: cover`. The browser finds it earlier. Use `<picture>` for a different mobile crop.
- A slider that builds its first slide in JavaScript delays LCP by the whole script. Render slide one in Liquid, and add behaviour later.

## 4. Fix the head

1. Put the CSS and fonts for the first paint, and the import map, above `{{ content_for_header }}`. Shopify can send that part before the rest of the page is ready. Keep `{{ content_for_header }}` as a plain output inside `<head>`, with no filter, `capture`, `if` or snippet around it, or this early start is lost.
2. Never edit the content of `content_for_header`, for example with `replace` to block app scripts. Its content can change at any time, and then apps or analytics stop.
3. Load theme scripts with `defer` or `type="module"`.
4. Preload one or two resources at most. Each extra preload takes bandwidth from the LCP image.
5. Use at most two font families, only the weights in use, and `font_display: 'swap'`. A system font removes the cost.

## 5. Deal with apps

Apps are often the largest cost, and removing one is a business decision, so bring evidence.

| Finding | Action |
|---|---|
| App uninstalled, its code stays in the theme | Remove snippets, script tags and dead `{% render %}` calls. Search the theme for the app's name |
| App used on one page type, loads everywhere | Turn off its app embed, use its app block only where needed |
| Two apps for the same job | Ask which one to keep |
| Chat or review widget | Load it on interaction, if the app supports that |
| Tag manager full of old tags | Send the list to the marketing owner |

Test the cost: duplicate the theme, turn off the app embeds, and run the same Lighthouse test on both.

Avoid apps that promise an instant score rise. Some detect the test tool and hide scripts from it, so buyers get no benefit. Also avoid a reverse proxy in front of the store, because it interferes with Shopify's own delivery.

## 6. Stop layout shift

- `image_tag` adds `width` and `height`. If you write `<img>` by hand, add both.
- Reserve space with `min-height` for review stars, app blocks and payment buttons.
- Render the announcement bar in Liquid, not from a script that pushes the page down.
- Cookie banners must lie over the page, not push it.

## 7. Improve INP

- Break up long handlers. On variant change, update the picker first and fetch the rest.
- Build closed drawers and dialogs when they first open.
- Debounce filter and search input, and cancel the older request.
- Remove duplicate analytics events. Every click handler from every tag adds up.

## 8. Prove it

Compare the same URLs, the same tool and the same number of runs, on a theme with the live settings. Check that add to cart, variant change, reviews and tracking events still work. The Chrome UX Report covers the last 28 days, so set a date to look again.

## Report

Give a table per page type with before and after for LCP, INP and CLS, and say which figures are lab and which are field. List each change with the metric it helps, the apps with their cost, and the next three fixes. Do not promise sales figures. Get approval before removing an app, a tracking tag or a visual effect, and before publishing.
