---
name: seo-meta-titles
description: Writes and fixes page titles and meta descriptions, one page or thousands from a template, so each matches what the searcher wants and what the page contains. Use when titles are missing, duplicated, cut off or stuffed with keywords, when Google shows a different title than the one set, when click-through rate is low, or when title templates are needed for products, categories or posts.
license: MIT
---

# Page titles and meta descriptions

Titles go wrong in two ways: they describe the business instead of the page, or a template prints the same words on 5,000 URLs. Fix the template first, then hand-write the pages that matter.

## 1. Collect before writing

For each page get: its URL, page type, visible H1, what a visitor can do there, and the top Search Console queries by impressions. If there is no Search Console data, search the main phrase and read the first page of results: are they guides, category pages, tools or local businesses? A title cannot fix a page of the wrong type.

Pull the current state from the live HTML, not the CMS field. Themes and plugins often change it:

```bash
while read -r url; do
  titles=$(curl -sS --max-time 20 "$url" | tr '\n' ' ' | grep -oiE '<title[^>]*>[^<]*' | sed -E 's/<[^>]*>//')
  printf '%s\t%s\t%s\n' "$url" "$(printf '%s' "$titles" | grep -c .)" "$(printf '%s' "$titles" | head -1)"
done < urls.txt
```

The second column counts `<title>` tags. More than one in the `<head>` is a bug to fix before any copywriting (extra ones inside inline SVG icons are fine). So is a title that changes when JavaScript runs.

## 2. Write the title

Order: **what the page is, the detail that separates it, the brand.**

| Page | Pattern | Example |
| --- | --- | --- |
| Product | Name, key attribute, brand | `Trail Runner 5, Waterproof, Women's - Northfold` |
| Category | Thing sold, useful range | `Women's Waterproof Running Shoes - Northfold` |
| Guide | The question or outcome | `How to Resole Hiking Boots at Home - Northfold` |
| Local service | Service, place | `Boiler Repair in Leeds - Harlow Heating` |
| Home | Brand, what it does | `Northfold: Outdoor Shoes Built to Be Repaired` |

- Put the words that decide the click first. Results are cut to the device width, and there is no official character limit. About 50 to 60 characters is a working guide, not a rule to break a good title for.
- Agree with the H1. They can differ in wording, not in subject.
- Use the page's own language and script.
- Only promise what the page shows: no "free", year, price or "best" unless it is true there today.
- Drop filler such as "Welcome to", "Home", "Official website", and repeated synonyms.

## 3. Write the description

It is not a ranking trick; it is a suggestion for the snippet, which Google usually builds from page text that fits the query. So:

- Write it for the pages people already see most. An automatic snippet is better than a copied description on every page.
- One or two sentences with facts: who it is for, what is included, price or delivery if stable, next step.
- Front-load. About 150 characters is a practical target, again not a limit.
- If a snippet shows cookie text or menu words, mark that block `data-nosnippet` (allowed on `span`, `div` and `section`).

## 4. Templates for many pages

- Build from real fields and leave out empty ones, including their separator. `| Site Name` and `undefined - Site Name` are the usual results of not doing so.
- Page 2 and later in a list may share the title of page 1. Adding "Page 2" is fine too, not required.
- Variants need a separate title only if each has its own indexable URL.
- Escape output: titles come from user or product data.

```php
$parts = array_filter([$product->name, $product->keyAttribute], fn ($v) => trim((string) $v) !== '');
$title = implode(', ', $parts) . ' - ' . $siteName;
echo '<title>' . htmlspecialchars($title, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8') . '</title>';
```

After the change, export all titles and look for duplicates, blanks, leftover placeholders and very long ones.

## 5. When Google shows another title

This is common and often harmless. Look for a cause you control: a title that is empty, outdated, boilerplate, in another script, or unlike the visible heading; two equally large headings; a blocked page whose title is guessed from link text. If the replacement reads better than yours, copy its idea. There is no way to force a title.

## 6. Measure honestly

- Change a group of similar pages and note the date. Wait until recrawled; it can take days to weeks.
- Compare the same queries at a similar average position. A click-through rate that rises because position improved says nothing about the title.
- Leave pages that already do well alone.
- Low click-through at position 1 to 3 may come from answers shown on the results page, not from your wording.

## Report

Deliver a table with URL, current title, new title, new description, and the query or intent it serves. List the template changes separately with a sample of the output, and the pages you left alone. Mark any claim the user must confirm, such as delivery times or guarantees. Get approval before publishing in bulk, and export the old values first so they can be restored.
