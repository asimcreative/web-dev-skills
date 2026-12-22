---
name: performance-font-loading
description: Loads web fonts so text appears fast and does not jump when the font arrives, by cutting font files, self-hosting WOFF2, choosing font-display per font, preloading only the critical file and matching the fallback metrics. Use when text is invisible during load, headings jump or reflow when fonts swap, Lighthouse flags font display, Google Fonts or Typekit slow the page, or LCP text waits for a font.
license: MIT
---

# Font loading

Sites ship six weights and two families from a third-party host, preload all of them, and set `font-display: swap`, then wonder why text both appears late and jumps. Fewer files, served from your own origin, with a fallback that has the same size, fixes both.

## 1. Inventory

From the DevTools Network panel (filter Font) on key templates, list each font file: family, weight, style, format, bytes, origin, whether preloaded, and when it starts. Then check the CSS for which weights and styles are actually used. Unused weights and italic files are common.

Browsers hide text for up to about 3 seconds while a font with `font-display: auto` or `block` loads. That invisible text delays LCP when the LCP element is text.

## 2. Reduce what loads

- Use one variable font instead of many static weights when the design uses three or more weights of a family.
- Subset to the scripts the site uses (`unicode-range` and separate files per script). Latin-only sites rarely need the full file.
- Serve WOFF2 only. Every current browser supports it.
- Prefer system fonts for body text if the design allows; it removes the problem.

Subset with fonttools (Python):

```bash
pip install fonttools brotli
pyftsubset Inter.ttf --unicodes="U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+2000-206F,U+2074,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD" --flavor=woff2 --layout-features='*' --output-file=inter-latin.woff2
```

Check the font licence allows self-hosting and subsetting.

## 3. Self-host and preload one file

Self-hosting removes the connection to another origin and lets you control caching. Third-party font CSS also hides the font URL until the CSS arrives.

```html
<link rel="preload" href="/fonts/inter-latin-var.woff2" as="font" type="font/woff2" crossorigin>
```

- `crossorigin` is required for fonts even on the same origin; without it the preload is wasted and the font downloads twice.
- Preload only the file used above the fold, usually one, at most two. Preload ignores `unicode-range`, so a preloaded file always downloads.
- If you keep a font host, `preconnect` to the file origin with `crossorigin`.
- Cache font files for a year with versioned names.

## 4. Choose font-display per font

| Value | Use for |
| --- | --- |
| `swap` | Brand headings where the font must appear; pair it with a matched fallback to avoid shift |
| `optional` | Body text; if the font is not ready almost at once, the fallback stays for that page view, so no shift |
| `fallback` | Middle ground: short block, then swap within a few seconds or never |
| `block` | Icon fonts only, where fallback glyphs would be wrong; better, replace icon fonts with SVG |

## 5. Match the fallback

The layout shift from a swap comes from different metrics between fallback and web font. Define a fallback face that adjusts a local font:

```css
@font-face {
  font-family: "Inter";
  src: url("/fonts/inter-latin-var.woff2") format("woff2");
  font-weight: 100 900;
  font-display: swap;
}
@font-face {
  font-family: "Inter Fallback";
  src: local("Arial");
  /* Illustrative values only: compute them for your own pair of fonts */
  size-adjust: 107%;
  ascent-override: 90%;
  descent-override: 22%;
  line-gap-override: 0%;
}
body { font-family: "Inter", "Inter Fallback", sans-serif; }
```

The four numbers above only show the shape; never ship them unchanged. Framework font tools (for example `next/font`) and fontaine-style libraries calculate them for you. To compute them by hand, read `unitsPerEm` from the `head` table and ascent, descent and line gap from the `hhea` table of the web font (fontTools: `ttx -t head -t hhea font.ttf`), then:

- `size-adjust` = (average advance width of the web font ÷ its unitsPerEm) ÷ (the same for the fallback). Average over the letters of ordinary text in the site's language, not over every glyph in the file.
- `ascent-override` = ascent ÷ (unitsPerEm × size-adjust). Use the same formula with the absolute descent for `descent-override` and with the line gap for `line-gap-override`.

`size-adjust` works in all current major browsers. browser-compat-data lists the three metric overrides in Safari only from 27.3, so older Safari applies just `size-adjust` and matches less exactly.

Verify by forcing the fallback (block the font in DevTools request blocking), screenshotting, then comparing with the loaded font. Line breaks should match closely.

## 6. Verify

- LCP text element paints before the font finishes on a throttled run.
- No layout shift cluster at font swap in the Performance panel.
- Each font file downloads once, from your origin, with a long cache lifetime.
- Lighthouse font display insight is clear.

## Report

List font files before and after (count and bytes), the `font-display` choice per family, preloads kept, fallback settings, and the LCP and CLS effect in the lab. Confirm the font licence before self-hosting; changing brand fonts or weights needs the designer's or owner's approval.
