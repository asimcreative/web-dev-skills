---
name: shopify-product-csv
description: Cleans, checks and imports Shopify product CSV files without deleting variants, detaching images or blanking fields. Use when an import says "Illegal quoting", "options are not unique", "Ignored line because handle already exists", "Line is invalid" or "Inventory policy is not included in the list", when barcodes became 1.23E+12, when a supplier file must become products, or before a bulk price or SEO edit by CSV.
license: MIT
---

# Shopify product CSV

An import cannot be cancelled or undone, and there is no import history. Shopify also reads an empty cell as "make this empty" and an absent column as "leave it alone". Know that difference before touching a live catalogue.

## 1. Back up and choose the smallest file

1. Export **all products** and keep the untouched file. It is the only way back, and it does not restore old variant IDs.
2. Decide what the import must do:

| Job | Columns to keep |
| --- | --- |
| New products | Title, handle, description, vendor, status, options, variants, images |
| Change prices | URL handle, Title, all option name and value columns, SKU, price, compare-at price |
| Change SEO text | URL handle, Title, SEO title, SEO description |
| Change stock at several locations | Not this file. Use the inventory CSV |
| Delete products | Not possible by CSV |

Remove every column that you do not mean to change. An old cost price that comes along in the file overwrites the new one.

## 2. Know which headers the file uses

Shopify's current template has new names (`URL handle`, `Description`, `SKU`, `Price`, `Product image URL`). Older files use `Handle`, `Body (HTML)`, `Variant SKU`, `Variant Price`, `Image Src`. Both are accepted. Do not mix two names for the same field. A file with both `Barcode` and `Barcodes` fails. `Barcodes` can hold several codes split by semicolons, each with a type such as `gtin:00012345678905`.

## 3. Clean without a spreadsheet when you can

A spreadsheet turns `0012345678905` into `12345678905`, long barcodes into `1.23E+12`, and sizes like `3-4` into dates. Use a script with a CSV parser. If a person must edit the file by hand, open it through the text import dialog with every column set to **Text**, and save as UTF-8 CSV with commas.

Never split lines on commas or line breaks. Descriptions hold both.

Rules for the rows:

- All rows of one product stand together. The first row has the title. Further rows repeat the handle and hold only variant or image data.
- Never sort the file by a single column. Extra image rows are moved away from their product.
- Option names appear on the first row of the product and option values on each variant row. Every combination is unique within the product.
- Prices are plain numbers: `1999.00`, without currency signs or thousands separators.
- The "continue selling" column is `deny` or `continue`. Status is `active`, `draft` or `archived`, and it needs a value if the column exists. With no status column, new products become active at once.
- Images are public web addresses. A private drive link imports nothing.
- Handles are lowercase words with hyphens. Changing one creates a second product and leaves the old one.

## 4. Check the file

The bundled script needs only Node. It reads both header styles and changes nothing:

```bash
node scripts/check-product-csv.mjs products.csv
```

It finds bad quoting, wrong encoding, missing handles and titles, scattered products, repeated option values, barcodes in scientific notation, prices that are not numbers, wrong list values, duplicate SKUs, files over 15 MB, and variant columns without option columns. Row numbers count records, with the header as row 1, as a spreadsheet shows them. Exit code 1 means that there are errors. See [check-product-csv.mjs](scripts/check-product-csv.mjs).

Then compare with the backup: products that will be created, products that will be overwritten, and variants whose option values changed. The last number should normally be zero.

## 5. Changes that delete data

- **SKU, price or stock columns without Option1 name and value** replace all variants with one default variant.
- **Editing an option value** (`Red` to `Crimson`) deletes the variant and makes a new one with a new ID. Subscriptions, bundles, ad feeds and saved links that hold the old ID stop working. Rename options in the admin or by the API.
- **An empty tags cell removes all tags**, and automated collections built on them go empty.
- **An unknown collection name creates a new collection.** A typing error becomes a public page.
- **New products are published to all sales channels** unless you change the selection in the import dialog.

## 6. Import in stages

1. Import three products on a development store: a simple one, one with many variants, one with several images.
2. Import the same three on the live store. Tick **Overwrite products with matching handles** only for an update. Without it, matching products are skipped.
3. Compare them with the source field by field, in the admin and on the storefront.
4. Import the rest in files under 15 MB. Images load in the background and can take much longer than the products.
5. Export again and compare with your file by script. Count products, variants, images, empty prices and empty barcodes.

## 7. Read the errors

| Message | Usual cause |
| --- | --- |
| Illegal quoting | A single `"` inside a field. It must be doubled, and the field quoted |
| Options are not unique | Two rows with the same option values, often a hidden space |
| Ignored line because handle already exists | Overwrite was not selected |
| Line is invalid (No details) | Option columns changed order. Import once with a temporary option name, then again with the right one |
| Must be a valid product reference | A metafield points to a product that comes later. Import products first, references second |
| Inventory policy is not included in the list | An empty or translated value in place of `deny` or `continue` |
| Daily variant creation limit reached | Large catalogue. Continue the next day |

## Report

Give the backup file name, the counts (created, overwritten, skipped, failed), the rows that were changed during cleaning and why, the comparison after import, and anything that still needs work by hand. Show the counts and get clear approval before importing into a live store, and again before any import that changes option values.
