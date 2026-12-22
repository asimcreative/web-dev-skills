---
name: shopify-metafields
description: Defines, fills and shows Shopify metafields for products, variants, collections and other resources, with the right type and owner from the start. Use when a store needs custom fields such as material, care, delivery note or a PDF, when a metafield is blank or prints raw JSON in the theme, when metafieldsSet returns user errors, or when a metafield cannot be picked as a dynamic source or a filter. For repeated structured entries, use metaobjects.
license: MIT
---

# Shopify metafields

The type, the owner, the namespace and the key cannot be changed after a definition is created. A quick choice on day one, usually "just text", becomes a data migration later.

## 1. Learn the facts first

- Who fills it: a person in the admin, an import, or an app?
- Where will it show: a theme setting, custom Liquid, a filter, the checkout, or only inside the business?
- Is it different per variant? If yes, it belongs to the variant, and the page must update it on each change.
- Does a definition exist already? Check **Settings > Custom data** (or the current name for it) before creating a second one. Two fields called "Material" is a common mess.
- Is there old data without a definition? A new definition must have the same type as the stored values.

## 2. Choose the type

| Content | Type | Note |
|---|---|---|
| Short label | `single_line_text_field` | Add choices to stop spelling variants |
| Several labels | `list.single_line_text_field` | Better than commas inside one text |
| Long text with formatting | `rich_text_field` | Print with `metafield_tag` |
| Number with a unit | `dimension`, `weight`, `volume` | Text such as "20 cm" cannot be compared |
| Price | `money` | Prints in the right format |
| Yes or no | `boolean` | Blank and false are different answers |
| PDF or image | `file_reference` | Survives file renames better than a URL |
| Link to a product or page | `product_reference`, `page_reference` | Follows a changed handle |
| Group of fields, reused | `metaobject_reference` | Use a metaobject definition |
| Data for code only | `json` | Merchants cannot edit it safely |

If it must be a storefront filter, only these types work: single line text, integer, decimal, boolean, metaobject reference, and the list form of single line text and metaobject reference. Rich text and multi-line text do not.

Do not use a tag where a metafield fits. Tags have no type, no validation and no translation control.

## 3. Create the definition

In the admin for one or two fields. By API when there is a staging and a live store, so both are the same:

```graphql
mutation CreateDefinition($definition: MetafieldDefinitionInput!) {
  metafieldDefinitionCreate(definition: $definition) {
    createdDefinition { id namespace key }
    userErrors { field message code }
  }
}
```

```json
{
  "definition": {
    "name": "Material",
    "namespace": "custom",
    "key": "material",
    "type": "single_line_text_field",
    "ownerType": "PRODUCT",
    "description": "Main material, shown under the price",
    "validations": [{ "name": "max", "value": "60" }]
  }
}
```

- A second run returns the code `TAKEN`. Treat that as "exists", then compare the type.
- `custom` is the namespace for the merchant. An app should use its own `$app` namespace, so other apps cannot change its data.
- To change a type: create a new definition, copy the values, switch the theme, then delete the old one. Deleting with `deleteAllAssociatedMetafields: true` removes every value on every product, with no undo.
- A stricter validation can be refused while old values break it. Fix the values first.

## 4. Fill the values

```graphql
mutation SetMetafields($metafields: [MetafieldsSetInput!]!) {
  metafieldsSet(metafields: $metafields) {
    metafields { key namespace value }
    userErrors { field message code }
  }
}
```

- 25 metafields per call. All or nothing: one bad value stops the whole call, so log which batch failed.
- `value` is always a string. A list is a JSON string, `"[\"Cotton\",\"Linen\"]"`. A reference is the full `gid://shopify/...` ID.
- Read `userErrors` even when the HTTP status is 200.
- Export the old values first. `metafieldsSet` overwrites without a history.
- For thousands of products, use a bulk operation.

## 5. Show it in the theme

Prefer a dynamic source: connect the metafield to a text, image or URL setting in the theme editor. The merchant can then move it without a developer. If the metafield is not in the list, its type does not fit that setting. A plain `text` setting does not accept multi-line or rich text, and general theme settings accept no dynamic source.

In code:

```liquid
{%- assign material = product.metafields.custom.material -%}
{%- if material.value != blank -%}
  <p>{{ 'products.product.material' | t }}: {{ material.value | escape }}</p>
{%- endif -%}

{%- assign care = product.metafields.custom.care -%}
{%- if care.value != blank -%}
  <div class="rte">{{ care | metafield_tag }}</div>
{%- endif -%}

{%- assign guide = product.metafields.custom.size_chart_pdf.value -%}
{%- if guide != blank -%}
  <a href="{{ guide.url }}">{{ 'products.product.size_chart' | t }}</a>
{%- endif -%}
```

- For a boolean, `!= blank` cannot separate "no" from "not filled". Compare the metafield itself with `nil` if that matters.
- A list of references gives 50 items in a loop. Use `paginate` for more, up to 250 a page.
- Reading a metafield of every variant in a loop is slow. Move shared values to the product.
- Never put cost prices, supplier names or other private data in a merchant metafield. Every theme and theme app can read it in Liquid, even when Storefront API access is off. That access switch only controls the Storefront API.
- Shopify Functions receive `null` for a value larger than 10,000 bytes.

## 6. Variant metafields

The page must show the value of the chosen variant. Render `product.selected_or_first_available_variant.metafields...` in a part of the section that is fetched again on variant change. Do not print all values into the page as JSON.

## 7. Prove it

1. One product with the value, one without, one with quotes, `<` and `&` in it.
2. Every language: is the value translated, or is it missing? Free text metafields can be translated, numbers cannot.
3. Count products that have no value, and give the list to the user. An empty field is the most common "bug" after launch.
4. In the theme editor, confirm that the dynamic source is saved in the template JSON of the right theme.

## Report

List each definition (owner, namespace and key, type, validations), how many resources are filled and how many are empty, where it shows, and the export file with old values. Ask for approval before writing values in bulk on a live store, and always before deleting a definition with its values.
