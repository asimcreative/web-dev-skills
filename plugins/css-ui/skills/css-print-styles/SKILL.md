---
name: css-print-styles
description: Makes invoices, reports, tickets and articles print or save as PDF correctly from the browser. Use when a printed page is cut off, has menus and buttons on it, table headers are missing on page two, rows split across pages, background colors vanish, there is an extra blank page, or page numbers are needed. For PDFs generated on a Laravel server see laravel-pdf-documents.
license: MIT
---

# CSS print styles

Print is a second layout with fixed pages. The screen layout breaks there because of sticky and fixed boxes, scroll areas and full-height wrappers. Fix those first and most of the work is done.

## 1. Learn the target

Ask: paper size (A4, Letter, 80 mm receipt), portrait or landscape, one page or many, who prints it and with which browser, and whether they need exact page numbers on every sheet. The last answer decides the method:

| Need | Method |
| --- | --- |
| Users press Print, layout should be clean | Print CSS |
| Same file for everyone, stored or emailed | PDF made on the server |
| "Page 2 of 5" on every sheet in every browser | PDF made on the server |
| Legal or tax document | PDF on the server, never the user's browser |

## 2. Start with this

```css
@page { size: A4; margin: 15mm 12mm; }

@media print {
  :root { color-scheme: light; }
  html, body { height: auto; background: #fff; color: #000; font-size: 11pt; }

  nav, aside, .no-print, .toast, dialog:not([open]), video, iframe { display: none !important; }

  main, .page, .content, .table-wrap {
    display: block; width: auto; max-width: none; height: auto; min-height: 0;
    margin: 0; padding: 0; overflow: visible; box-shadow: none;
  }
  header, footer, .sticky { position: static; }

  h2, h3 { break-after: avoid; }
  figure, .totals, .signature { break-inside: avoid; }
}
```

- **`overflow` and fixed heights** are the usual reason for "only the first page prints". A scroll area prints its visible part only.
- **`position: fixed`** repeats on every sheet and covers text.
- **`100vh` or `min-height: 100dvh`** gives an extra blank page.
- `@page` with `size` works in Safari from version 18.2. Older ones use the size in the print dialog.
- Use `mm` and `pt` here. A4 is 210 mm wide, about 794 CSS px, so mobile and tablet media queries may match on paper. Write layout breakpoints as `@media screen and (...)` if they get in the way.

## 3. Tables that cross pages

```css
@media print {
  table { width: 100%; border-collapse: collapse; }
  thead { display: table-header-group; }
  tfoot { display: table-row-group; }
  tr { break-inside: avoid; }
  th, td { padding: 1.5mm 2mm; border-bottom: 0.2mm solid #999; vertical-align: top; }
}
```

- The header repeats only with a real `<thead>` that still has table display. A responsive style that sets `thead` or `tr` to `display: block` for phones kills it, so limit that style to `screen`.
- A real `<tfoot>` also repeats on each page in some browsers. That is wrong for a grand total, which is why it is turned into a normal row group above.
- `break-inside: avoid` on a container taller than a page is ignored. Put it on rows and small blocks, not on the whole table.
- Page breaks inside flex and grid containers differ between browsers. If a block splits or jumps to the next sheet in one of them, set the parent to `display: block` for print.

## 4. Color, images, links

- Browsers drop backgrounds to save ink. Where color carries meaning, use `print-color-adjust: exact` on that element, and also `-webkit-print-color-adjust: exact` for older versions. The user can still switch it off, so never print white text on a dark fill.
- Print a `status` as a word, not only as a colored badge.
- Load images before printing. `loading="lazy"` images far down may be blank. Set them to `eager` on a print view.
- Charts on `<canvas>` keep their screen size. Use SVG, or redraw at a fixed width before printing.
- Show addresses of links only in articles:

```css
@media print {
  .article a[href^="http"]::after { content: " (" attr(href) ")"; font-size: 9pt; overflow-wrap: anywhere; }
}
```

- Closed `<details>` print closed. Open them in a `beforeprint` handler and restore them in `afterprint`.

## 5. Page numbers and running headers

Margin boxes such as `@bottom-right { content: "Page " counter(page) " of " counter(pages); }` inside `@page` work in Chromium from version 131. As of December 2026, Firefox and Safari ignore them. The user's browser may also print its own header with date and URL; no CSS can fully control that. Tell the user to turn off "Headers and footers" in the print dialog.

`@page :first { margin-top: 30mm; }` and named pages (`page: landscape-table;` with `@page landscape-table { size: A4 landscape; }`) are fine for reports with one wide table. Check them in the browsers the user has.

## 6. Invoice and receipt details

- Put the invoice number in `<title>`. It becomes the suggested PDF file name.
- Right-align amounts with `font-variant-numeric: tabular-nums` and repeat the currency.
- Keep totals, tax lines and the bank details together with one `break-inside: avoid` wrapper.
- For 80 mm receipts, set `@page { size: 80mm auto; margin: 3mm; }` and test on the real printer. Drivers often ignore `auto` height.
- A "Print" button is only `onclick="print()"`. Hide it in print and do not open the dialog on page load.

## 7. Prove it

1. In developer tools, emulate the print media type and fix the layout there first.
2. Make a PDF without clicking, so you can compare versions:

```bash
chrome --headless --no-pdf-header-footer --print-to-pdf=invoice.pdf "http://localhost:8000/invoices/1/print"
```

3. Test data: 1 line, exactly one full page, one line more than a page, and 200 lines. The bug is usually at "one line more".
4. Look at the PDF at 100% and print one real sheet in black and white.
5. Check the print dialog in the user's actual browser. Preview differs between Chrome, Firefox and Safari.

## Report

State the paper size and browsers tested, what repeats on each page, what each browser cannot do (page numbers, backgrounds), and attach the PDFs of the four test cases. If exact output matters, recommend server-side PDF and say why.
