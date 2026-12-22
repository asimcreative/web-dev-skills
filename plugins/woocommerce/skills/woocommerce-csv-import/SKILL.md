---
name: woocommerce-csv-import
description: Plans and runs WooCommerce product CSV imports and bulk updates without duplicates, lost images or broken variations. Use when importing a supplier sheet, moving products from another store, updating prices or stock from a spreadsheet, or when an import created duplicates, skipped rows, left "importing" products, cleared descriptions or lost leading zeros in GTINs and SKUs. For a continuous sync with another system, use woocommerce-rest-api-sync.
license: MIT
---

# WooCommerce CSV import

Duplicates and silent skips come from the matching rules, and destroyed data comes from the spreadsheet program. Learn both before the first run.

## 1. Learn the facts first

- Is this a **create** or an **update**? A file that mixes both needs two runs, see step 2.
- What is the unique key: SKU, the WooCommerce ID or GTIN? A supplier's own code goes into SKU only if it is unique across the whole shop, variations included.
- How many rows, images and variations? Above a few thousand rows, plan batches and a quiet hour.
- Which columns must change? Every mapped column is written, and an empty mapped cell **clears** the field.

Export first. A fresh export is the backup, the template and the list of IDs:

```bash
wp wc product export before.csv
wp wc product export --list-columns
```

The export command exists since 11.4. WooCommerce core has no CSV import command; use the importer screen, or the REST API for scripted runs.

## 2. How rows are matched

| Mode | Row has an ID or SKU that exists | Row has neither or no match |
| --- | --- | --- |
| Normal import | Skipped as "already exists" | Created |
| "Update existing products" ticked | Updated | Skipped, except a new variation of an existing variable product, which is created in current versions |

Matching tries the ID, then the SKU, then GTIN in update mode. Consequences:

- A file with new and existing products: run once without the box (creates the new ones and skips the rest), then once with it (updates the rest).
- IDs from **another site** point at random products here. Remove the ID column when moving between sites and match by SKU.
- Duplicates appear when the SKU column is missing, unmapped or changed by the spreadsheet (`00123` became `123`).

## 3. Protect the file

Spreadsheet programs change data when they open a CSV:

- Long numbers become `5.01234E+12`, leading zeros vanish, and some codes become dates.
- Saving can switch to a local encoding or a semicolon separator.

Import the columns as text in the spreadsheet program, or edit with a plain text tool. Save as UTF-8 CSV. Check the first ten lines before upload:

```bash
head -n 10 products.csv | cut -c1-200
python3 -c "import csv,sys; r=list(csv.DictReader(open(sys.argv[1],encoding='utf-8-sig'))); s=[x['SKU'] for x in r if x.get('SKU')]; print(len(r),'rows',len(s)-len(set(s)),'duplicate SKUs')" products.csv
```

## 4. Columns that cause damage

| Column | Rule |
| --- | --- |
| Type | `simple`, `variable`, `variation`; plus `virtual` or `downloadable` with commas |
| Parent (variations) | Parent SKU, or `id:123` for the parent's ID on this site |
| Attribute N name / value(s) / global | Parent lists all values; variation has exactly one value per attribute. Global `1` uses `pa_` terms |
| Published | `1` published, `0` private, `-1` draft |
| Images | Full URLs separated by commas. Each new URL is downloaded again, so a re-run with changed URLs fills the media library |
| Categories | `Parent > Child`, several separated by commas. Missing categories are created, typos included |
| Stock | Leave empty to keep stock unchanged only if the column is **not mapped** |
| Meta | `Meta: _my_key` columns write product meta without code |

Map only the columns you mean to change. A price update file has SKU, Regular price and Sale price, nothing else.

## 5. Run it

1. Import ten rows on staging, check them in the admin and on the shop page, including one variable product with its variations.
2. Run the whole file on staging and compare an export with the expected result.
3. On production, run during a quiet time. The importer works in batches of about 30 rows through the browser; keep the tab open.
4. Re-export and compare counts: rows in the file, products created, updated, skipped and failed. The final screen lists the failed rows with reasons; save it.

For custom columns or changes during import, use the `woocommerce_product_import_pre_insert_product_object` filter instead of editing the file by hand for each run.

## 6. Clean up after a bad run

- An interrupted import leaves products with the status `importing`. They do not show in the normal list. Find them with `wp post list --post_type=product --post_status=importing --format=ids` and delete them only after checking that they are empty placeholders.
- Duplicates from a missing SKU: decide which copy keeps its ID (the one with orders and reviews), move what is missing, then trash the other. Check old URLs for redirects.
- Images downloaded twice: find attachments without a parent that were created during the import window before deleting anything.
- After big changes run `wp wc tool run regenerate_product_lookup_tables --user=1`, so sorting and filters see the new prices and stock.

## Report

Give the counts (rows, created, updated, skipped, failed with reasons), the key used for matching, and a before and after export. Importing to production, deleting products or media, and running an update that clears columns need the user's approval.
