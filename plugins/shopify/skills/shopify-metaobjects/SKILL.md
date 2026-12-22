---
name: shopify-metaobjects
description: Models reusable structured content in Shopify with metaobjects, such as size guides, FAQs, ingredients, designers and store locations, and shows it in the theme. Use when the same content is copied into many products or pages, when a metaobject loop is empty or stops at 50, when an entry has no page or returns 404, or when choosing between metafields, blogs, pages and metaobjects. For one simple value on one product, use a metafield.
license: MIT
---

# Shopify metaobjects

A metaobject is a small database table that merchants can edit. Two problems are typical: a model that copies one page's design instead of the content, and entries that exist in the admin but stay invisible because they are drafts.

## 1. Check that a metaobject fits

| Content | Best place |
|---|---|
| One value that belongs to one product | Metafield |
| Same entry used by many products (size guide, care, designer) | Metaobject, referenced from a product metafield |
| Set of entries with the same fields (FAQ, team, stores) | Metaobject |
| Dated articles with authors, tags and RSS | Blog |
| One long page | Page |
| Content used once in one section | Section blocks |
| Orders, form entries, private records | Not here. Published entries are public content |

If only one developer page would read it, and no merchant will edit it, section settings are cheaper.

## 2. Model the content

Example, a size guide that many products share:

- `size_guide`: `title` (single line), `intro` (rich text), `unit` (single line with choices), `rows` (list of `size_row` references)
- `size_row`: `label`, `chest`, `waist`, `length` (decimals)
- Product metafield `custom.size_guide`, type metaobject reference, limited to `size_guide`

Rules that save a rebuild:

- Use real types: `file_reference` for images, decimals for sizes, references for products. A cell of text "38-40 cm" cannot be converted to inches.
- Choose the display name field with care. It is what the merchant sees in every picker.
- Add a field such as `internal_name` if two entries can have the same public title.
- Keep the number of references between types low. Entry inside entry inside entry is slow to print, and confusing to edit.
- The limit is 40 fields per definition. More than 15 usually means two types in one.

## 3. Create the definition

Merchant content: in the admin, or with `metaobjectDefinitionCreate` when two stores need the same model. An app that owns the type declares it in its TOML file, and only app-owned types can be declared there.

Set these options on purpose:

| Option | Turn on when | Watch for |
|---|---|---|
| Publishable (active or draft status) | Merchants prepare content before it goes live | Entries created by API start as draft unless you set the status |
| Storefront access | The entries are used as dynamic sources or by the Storefront API | Blank picks in the editor when it is off |
| Web pages | Each entry needs its own URL | Needs a theme template, see step 5 |
| Translations | More than one language | Text fields must be translated per entry |

A draft entry is `nil` in Liquid. This is the first thing to check when content is missing.

## 4. Print it

One entry through the product:

```liquid
{%- assign guide = product.metafields.custom.size_guide.value -%}
{%- if guide != blank -%}
  <h2>{{ guide.title.value | escape }}</h2>
  {{ guide.intro | metafield_tag }}
  <table>
    <tbody>
      {%- for row in guide.rows.value -%}
        <tr>
          <th scope="row">{{ row.label.value | escape }}</th>
          <td>{{ row.chest.value }}</td>
          <td>{{ row.waist.value }}</td>
        </tr>
      {%- endfor -%}
    </tbody>
  </table>
{%- endif -%}
```

All entries of a type:

```liquid
{%- paginate metaobjects.faq.values by 100 -%}
  {%- for entry in metaobjects.faq.values -%}
    <details>
      <summary>{{ entry.question.value | escape }}</summary>
      {{ entry.answer | metafield_tag }}
    </details>
  {%- endfor -%}
{%- endpaginate -%}
```

- A loop without `paginate` gives 50 entries. With it, up to 250 a page.
- Do not rely on the order of `metaobjects.TYPE.values`. If the order matters, let the merchant sort a list reference field, or use a `metaobject_list` setting in the section.
- `metaobjects.faq['shipping']` works for 20 different handles per type and page, and a handle that does not exist counts too. Handles can change, so prefer a `metaobject` setting: `{ "type": "metaobject", "id": "guide", "label": "Size guide", "metaobject_type": "size_guide" }`.
- `.value` is needed on fields. Rich text needs `metafield_tag` on the field itself, not on its value.
- Do not read references inside a product grid. Read a shared entry once, above the loop.
- A theme for the Theme Store cannot depend on custom metaobject types, because other shops do not have them.

## 5. Entries with their own page

1. Turn on web pages in the definition and choose the URL part. The address is `/pages/URL_PART/ENTRY_HANDLE`.
2. Create `templates/metaobject/TYPE.json`. The first one must be the default for the type. Add a section that reads `metaobject`.
3. Turn on the SEO option and choose fields for title and description.
4. Publish the entry.

A 404 means one of these: draft status, no template in the **published** theme, web pages off, or a changed handle without a redirect. A blank page with a header means the template has no section that prints the entry.

Only create pages with real content. Hundreds of pages with one sentence each do not help search.

## 6. Move existing content

1. Export the old source (page HTML, product descriptions, a sheet) and keep it.
2. Clean it in a sheet: one row for each entry, a stable handle for each row.
3. Create or update by handle with `metaobjectUpsert`, so a second run does not make copies. Read `userErrors` on each call.
4. Set the references on products.
5. Switch the theme, then remove the old text. Not the other way round.

## 7. Prove it

- An active entry, a draft entry, and an entry with every optional field empty.
- A product without a reference shows nothing, not an empty table or a dead button.
- The merchant can add an entry and see it on the store without help. Watch them do it once, or write five steps for them.
- Each language, and a phone screen for tables.
- Validate any FAQ structured data separately, and only output it if the questions are visible on the page.

## Report

Give the types with their fields and options, how products or sections refer to them, the number of entries that are active and draft, template files that must be in the live theme, and short steps for the merchant. Ask before bulk creation on a live store, before publishing entries, and before deleting a definition, because that deletes its entries too.
