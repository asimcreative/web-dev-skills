---
name: laravel-pdf-documents
description: Creates invoices, receipts, certificates and reports as PDF in Laravel, including engine choice, fonts, repeating table headers, page breaks and private storage. Use when a PDF shows boxes or question marks instead of letters, Urdu or Arabic text comes out reversed or unjoined, flex or grid layout collapses, images are missing, rows split across pages, or generation times out. For printing from the browser use css-print-styles.
license: MIT
---

# Laravel PDF documents

The engine decides what is possible, so choose it before writing the template. The other common mistake is legal, not visual: an invoice rebuilt from today's data changes after it was issued.

## 1. Choose the engine

| Engine | Good for | Limits |
| --- | --- | --- |
| dompdf (`barryvdh/laravel-dompdf`) | Simple invoices, shared hosting, pure PHP | No flexbox or grid; Arabic script is not shaped; a table row must fit on one page |
| mPDF | Pure PHP with Urdu, Arabic and other complex scripts | Its own CSS subset; no modern layout |
| Chromium (`spatie/laravel-pdf` with its Browsershot driver) | Designs that must match the browser, charts | Needs Node and Chrome on the server; more memory |
| Container or hosted renderer (Gotenberg or Cloudflare drivers of the same package) | No Chrome on the app server | A network call; document data leaves the app |

On cPanel, Chromium is usually not possible: pick dompdf or mPDF. If any name, address or note can be in Urdu or Arabic, dompdf is out. It prints the letters separately, in reverse order, with boxes for some, and reports no error.

## 2. Freeze the data

- Copy prices, tax rates, names and addresses onto the invoice rows when it is issued. Do not read them from products and customers later.
- Assign the number inside the same transaction, from a locked counter row. `max(number) + 1` gives duplicates under load.
- Save the finished file on a private disk with its hash, and serve that file from then on. If the template changes, old invoices stay as they were.
- To correct an issued invoice, issue a credit note or a new version. Ask which rule applies in the user's country.

## 3. Write a template for paper

Use a separate Blade layout, not the web layout, with inline CSS. This works in dompdf:

```html
<style>
  @page { margin: 30mm 15mm 20mm; }
  body { font-family: "DejaVu Sans", sans-serif; font-size: 11px; }
  header { position: fixed; top: -20mm; left: 0; right: 0; }
  table { width: 100%; border-collapse: collapse; }
  thead { display: table-header-group; }
  tr, .totals { page-break-inside: avoid; }
  .num { text-align: right; }
</style>
```

- `table-header-group` repeats the column titles on every page, and a `position: fixed` header prints on every page inside the top margin.
- `.totals` keeps the total block whole. Check it is not alone on the last page either.
- For columns in dompdf use a table. Flex children simply stack.
- The core PDF fonts (Helvetica, Times) lack many characters. DejaVu Sans ships with dompdf and covers Latin, the euro sign and the rupee sign. Load a brand font as a local `.ttf` with `@font-face`.
- Format money and dates in PHP before the view. Only Chromium runs JavaScript.

## 4. Images and safety

- Use a local path (`public_path('logo.png')`) or a data URI. A URL makes the server call itself and can hang when every worker is busy.
- Keep dompdf's `enable_remote` and `enable_php` off. If remote images are really needed, limit them with `allowed_remote_hosts`.
- Escape all user text with `{{ }}`. Raw HTML in a PDF template can read local files or reach internal addresses from the server.
- Shrink photos first. A few phone pictures can pass the memory limit.

## 5. Generate and serve

```php
public function handle(): void
{
    if ($this->invoice->pdf_path !== null) {
        return;
    }

    $path = "invoices/{$this->invoice->id}.pdf";
    $pdf = Pdf::loadView('pdf.invoice', ['invoice' => $this->invoice->load('lines')])->setPaper('a4');

    Storage::disk('local')->put($path, $pdf->output());
    $this->invoice->update(['pdf_path' => $path]);
}
```

- One small invoice may be made during the request. Queue anything longer than a few pages, every batch, and all Chromium work.
- Make a new PDF object per document. A reused dompdf instance carries state from the last one.
- Serve through a controller with an authorization check, never from the public disk. A URL like `/invoices/1024.pdf` lets people read each other's invoices.
- For huge reports ask whether CSV or Excel would serve better. Hundreds of table pages are slow and nobody reads them.

## 6. Prove the output

Open the real files; a 200 response proves nothing. Make samples with 1 line, exactly one full page, one line more than a page, 200 lines, a very long product name, zero tax, and a name in every script you support. In tests assert that the file starts with `%PDF-`, that a second run does not create a new number, and that another user gets 403.

## Report

Give the engine and why, the server needs (Node, Chrome, fonts, PHP extensions), sample files for the user to check, where files are stored and for how long, and any legal field you could not confirm, such as tax numbers or numbering rules.
