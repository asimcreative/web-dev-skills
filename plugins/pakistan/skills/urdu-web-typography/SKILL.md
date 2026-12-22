---
name: urdu-web-typography
description: Makes Urdu text readable on the web with the right Nastaliq or Naskh font, line height, sizes and mixed Urdu and English lines. Use when Urdu letters are cut at the top or bottom, lines overlap, words look disconnected or show boxes, Urdu looks smaller than English, buttons and inputs clip Nastaliq text, the Urdu font is slow, or a PDF breaks the letters. For page direction and layout use urdu-rtl-interface.
license: MIT
---

# Urdu web typography

Nastaliq words slope down from right to left, so each line needs far more height than Latin text. Most broken Urdu pages keep a line height of 1.5 and `overflow: hidden` from the English design.

## 1. Choose the style per use, not per site

| Use | Style | Why |
| --- | --- | --- |
| Articles, headings, poetry, posters | Nastaliq: Noto Nastaliq Urdu, Gulzar | What Urdu readers expect |
| Buttons, tables, menus, inputs, small labels | Naskh: Noto Naskh Arabic, Noto Sans Arabic | Fits a normal line height, clear at 14 to 16 px |
| Numbers, prices, codes | Latin digits in the interface font, unless the user wants ۱۲۳ | Easy to compare and copy |

Ask the user once whether the interface may use Naskh. Many Urdu readers dislike long Naskh text, yet Nastaliq in a 32 px high button never fits.

Check that a font has the Urdu letters **ٹ ڈ ڑ ں ھ ہ ے ۓ گ چ پ ژ** before you use it. Arabic fonts without them show single letters in another font, which looks like broken joining.

"Jameel Noori Nastaleeq" is widely copied, but check its licence before you serve it from a client's site. The Noto fonts and Gulzar are on Google Fonts under an open licence.

## 2. Line height and size

The font's own `line-height: normal` tells how much room it wants. Read from the current Google Fonts files: **2.5** for Noto Nastaliq Urdu and **2.7** for Gulzar. Start from these values:

```css
:root {
  --font-urdu-text: "Noto Nastaliq Urdu", "Gulzar", "Urdu Typesetting", serif;
  --font-urdu-ui: "Noto Naskh Arabic", "Noto Sans Arabic", "Segoe UI", Tahoma, sans-serif;
}

:lang(ur) {
  font-family: var(--font-urdu-ui);
  line-height: 1.8;
  letter-spacing: normal;
  font-style: normal;
  text-transform: none;
}

:lang(ur) :is(h1, h2, h3, p, li, blockquote, figcaption) {
  font-family: var(--font-urdu-text);
  line-height: 2.3;
}

:lang(ur) p { font-size: 1.125rem; text-align: start; }
:lang(ur) :is(h1, h2) { line-height: 2; font-weight: 700; }
```

- Going below 2 for Nastaliq text cuts marks or makes lines touch. Test with real words that have marks above and below: `نستعلیق`, `پیچیدہ`, `مُحَمَّد`, `چیونٹیوں`.
- Nastaliq looks smaller than Latin at the same size. Raise it by about 10 to 20 percent and compare by eye.
- Reduce the vertical margin when you raise the line height. The extra space is already there, or the page looks empty.

## 3. Properties that break Urdu

| CSS from the English design | Effect | Fix |
| --- | --- | --- |
| `letter-spacing` other than 0 | Tears joined letters apart in many browsers | `normal` for `:lang(ur)` |
| `font-style: italic` | Fake slant. Urdu has no italic | Use weight or colour |
| `overflow: hidden`, `line-clamp`, `text-overflow` | Cuts the first and last line | Add `padding-block: 0.4em` inside the clipped box |
| Fixed `height` on buttons, chips, table rows | Cuts letters | `min-height` with padding |
| `background-clip: text` with a tight line height | Top and bottom vanish | Padding on the element, or a plain colour |
| `text-align: justify` | Large holes between words | `text-align: start` |
| Underlined links | Line runs through letters and dots | `text-underline-offset: 0.4em`, or a border |
| Splitting text per letter for an animation | Every letter turns into its isolated form | Animate per word or per line |

## 4. Mixed Urdu and English

- Set the language where it changes: `<span lang="en" dir="ltr">Laravel 13</span>`. Fonts, hyphenation and screen readers depend on it.
- For text whose direction is unknown (names, comments), use `<bdi>` or `dir="auto"`.
- A full stop, bracket or number at the end of a mixed line jumps to the wrong side when the direction is not isolated. Do not repair it by moving the characters in the text.
- Limit the Nastaliq font to Arabic script with `unicode-range`, so English words use the interface font and not the Latin letters inside the Urdu font.

```css
@font-face {
  font-family: "Noto Nastaliq Urdu";
  src: url("/fonts/noto-nastaliq-urdu-arabic.woff2") format("woff2");
  font-weight: 400 700;
  font-display: swap;
  unicode-range: U+0600-06FF, U+0750-077F, U+08A0-08FF, U+200C-200F, U+FB50-FDFF, U+FE70-FEFF;
}
```

- With `line-height` 2.3 an English word in a line does not hurt. An English **paragraph** inside does. Give it `lang="en"` and its own line height.

## 5. Loading

A Nastaliq font is heavy, because each letter has many forms. The Arabic-script file from Google Fonts was about 240 KB for Noto Nastaliq Urdu and 210 KB for Gulzar when measured.

- Load it only on pages with Urdu. Preload it only when the first screen uses it.
- One variable file or two weights at most.
- **Do not cut letters out of the file by hand.** Removing "unused" characters or OpenType features (`init`, `medi`, `fina`, `rlig`, `mark`, `mkmk`, `curs`, `calt`) breaks joining. With a subset tool, keep all layout features.
- The jump between fallback and web font is large, since the line heights differ. Your fixed `line-height` value stops most of it. Do not use `line-height: normal`.
- Self-hosting and font loading in general belong to performance-font-loading.

## 6. Forms, PDF, images and email

- Inputs: Naskh, `line-height: 1.8`, no fixed height. A Nastaliq caret and text rarely align in a one-line field.
- PDF: many PHP and JavaScript PDF libraries do not join Urdu letters or do it only for Arabic. The sign is separate letters in left-to-right order. Print the HTML with a headless Chromium browser, or test the library with `پیچیدہ نستعلیق` first. Never "fix" it with reversed strings.
- Images made on the server (cards, certificates): GD does not shape Urdu. Use a browser, or a build of ImageMagick with Pango.
- Email: web fonts are ignored by many clients. Use `Tahoma, Arial`, `dir="rtl"` on the table cell, and a line height of 1.8.

## 7. Check

1. Real content, not filler text: a long headline, a word with stacked marks, a list, a table, a mixed sentence with a number.
2. Android Chrome, iPhone Safari and Windows Chrome. Fallback fonts differ on each.
3. Zoom to 200 percent and a 360 px wide screen.
4. Block the font file in the network tab. The page must still be readable.
5. Read one paragraph aloud with an Urdu reader. Copy a line into a text editor to see that the text is stored correctly and only the display was wrong.

## Report

List the fonts with licence and file size, where Nastaliq and Naskh are used, line heights, fixed clipping places with before and after screenshots, and pages not checked. Ask before you replace a brand font or add a paid one.
