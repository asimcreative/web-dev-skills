---
name: performance-image-optimization
description: Serves each image at the size and format the device needs, with correct srcset and sizes, dimensions, lazy loading for offscreen images and priority for the hero, and sets up a build or CDN step so it stays that way. Use when images are too heavy, Lighthouse flags image delivery, phones download desktop-size photos, AVIF or WebP conversion is needed, or a page has hundreds of images. For a slow hero image specifically, start with performance-lcp-fix.
license: MIT
---

# Image delivery

Compressing files once helps until the next upload. The bigger waste is usually a 2,400 pixel photo served into a 400 pixel slot on a phone, because `sizes` is missing or wrong. Fix the markup and the pipeline, not only the files.

## 1. Inventory

On the main templates, at mobile and desktop widths, list each image: URL, bytes, intrinsic size, displayed size, format, `loading` value, whether it is above the fold. Lighthouse 13's image delivery insight lists images that are oversized or in an old format. Quick check of what a page loads:

```bash
curl -sS --max-time 20 https://www.example.com/ | grep -oiE '<img[^>]+>' | head -40
```

Find where images come from: CMS uploads, a theme, a CDN with resizing, product feeds, user uploads. The fix differs for each.

## 2. Choose formats

| Image | Format |
| --- | --- |
| Photos | AVIF with WebP or JPEG fallback, or WebP alone |
| Logos, icons, simple drawings | SVG (sanitise user-uploaded SVG; it can carry scripts) |
| Screenshots, flat UI | WebP lossless or PNG; check AVIF size, not always smaller |
| Animations | Video (`<video muted autoplay loop playsinline>`) instead of GIF |

AVIF and WebP are supported in all current major browsers. A fallback through `<picture>` matters only for old clients you still serve.

```html
<picture>
  <source type="image/avif" srcset="/img/sofa-400.avif 400w, /img/sofa-800.avif 800w, /img/sofa-1200.avif 1200w" sizes="(min-width: 1024px) 33vw, 100vw">
  <img src="/img/sofa-800.jpg" srcset="/img/sofa-400.jpg 400w, /img/sofa-800.jpg 800w, /img/sofa-1200.jpg 1200w"
       sizes="(min-width: 1024px) 33vw, 100vw" width="1200" height="900" alt="Grey three-seat sofa" loading="lazy">
</picture>
```

Quality around 50 to 65 for AVIF and 70 to 80 for WebP or JPEG is a starting point; compare visually on the real photos.

## 3. Get `srcset` and `sizes` right

- `sizes` must describe the displayed width at each breakpoint, from the CSS. Without it the browser assumes `100vw` and picks a large file for a small card.
- Provide widths up to about twice the largest displayed width for high-density screens; more is waste.
- Check in DevTools: the Network panel shows the file downloaded; compare its width with the rendered width times device pixel ratio.
- `sizes="auto"` with `loading="lazy"` lets the browser use the layout width. Support is incomplete, so include a fallback list, for example `sizes="auto, (min-width: 1024px) 33vw, 100vw"`.

## 4. Loading behaviour

- `width` and `height` on every `<img>` to avoid layout shift.
- `loading="lazy"` on images below the fold, never on the first visible image or the LCP image.
- `fetchpriority="high"` on the LCP image only.
- `decoding="async"` is harmless and rarely measurable; do not expect wins from it.
- CSS background images are found late and cannot be lazy-loaded natively; use `<img>` for content.

## 5. Make it automatic

- **CDN or image service resizing:** generate widths and formats from the original via URL parameters, with format chosen from the `Accept` header. Set `Vary: Accept` if the same URL can return different formats, or put the format in the URL.
- **Build step** for static sites: generate widths and formats at build time.
- **CMS:** register the sizes the theme actually uses and remove unused ones. Regenerating thumbnails for an existing library is a heavy job; run it off peak.
- **Uploads:** cap upload dimensions, strip metadata (location in EXIF is a privacy leak), and convert on upload.

Cache images for a long time with versioned URLs: `Cache-Control: public, max-age=31536000, immutable`.

## 6. Verify

- Compare total image bytes per template at mobile width before and after.
- Check a sample of pages renders sharp images on a high-density phone.
- Confirm Google Images still sees the images if image search matters: the `src` must remain crawlable, and changing image URLs resets their history.

## Report

Give image bytes per template before and after, the markup and pipeline changes, the CDN or build settings, and images still unfixed with the reason. Bulk regeneration or deletion of the media library and CDN configuration changes need approval; keep the originals.
