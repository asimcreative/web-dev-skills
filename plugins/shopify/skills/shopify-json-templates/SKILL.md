---
name: shopify-json-templates
description: Creates and fixes Shopify JSON templates, alternate templates, section groups and their assignment to products, collections and pages. Use when one product needs its own layout, when an alternate template does not show in the Theme template list, when an assigned template falls back to the default after a theme change, when a template file is rejected on push, or when hundreds of products need another template.
license: MIT
---

# Shopify JSON templates

A JSON template is half code and half merchant content. Mistakes come from treating it as only one of them: a deploy that overwrites content, or an assignment that points to a file the live theme does not have.

## 1. Decide if a new template is needed

Every alternate template is a separate copy that somebody must maintain. If ten products need different text but the same layout, one template with dynamic sources (metafields) is better than ten templates.

| Need | Use |
|---|---|
| Same layout, different data | One template with metafields as dynamic sources |
| Different layout for a type of product | Alternate, `product.gift-box.json` |
| Different content per market | Contextual override for the market |
| One landing page | `page.landing-ramadan.json` |
| Layout without header and footer | Template with another `layout` file |
| Structured content with its own URL | Metaobject template, `templates/metaobject/TYPE.json` |

`gift_card` and `robots.txt` stay Liquid. A template name can exist as `.json` or `.liquid`, not both.

## 2. Write the file

`templates/product.gift-box.json`:

```json
{
  "layout": "theme",
  "wrapper": "div#gift-box.gift-box",
  "sections": {
    "main": {
      "type": "main-product",
      "blocks": {
        "title": { "type": "title", "settings": {} },
        "price": { "type": "price", "settings": {} },
        "buy": { "type": "buy_buttons", "settings": { "show_dynamic_checkout": false } }
      },
      "block_order": ["title", "price", "buy"],
      "settings": {}
    },
    "story": {
      "type": "rich-text",
      "settings": {}
    }
  },
  "order": ["main", "story"]
}
```

Start from a copy of the theme's own `product.json`, because the types and block names above are only examples. Then check:

- Each `type` is a real file in `sections/`, and each block type exists in that section's schema.
- `order` lists every section once. `block_order` lists every normal block once, and does not list static blocks.
- IDs are unique and simple: letters and numbers. Keep them stable, because CSS and links may depend on them.
- `wrapper` accepts only `div`, `main` or `section`.
- `"layout": false` means the page cannot be edited in the theme editor.
- `custom_css` is written by the editor. Do not add it by hand.
- Limits: 25 sections in a template, 50 blocks in a section, 1,000 JSON templates in a theme.

Files pulled from Shopify can start with a comment block that says the file is generated. A strict JSON parser fails on it, so your scripts must remove the comment first.

## 3. Assign it

The assignment is stored on the product, page or collection, as a suffix (`gift-box`). It is not stored in the theme. This explains most surprises:

- The dropdown in the admin lists the templates of the **published** theme. A new alternate in a draft theme does not appear there until you publish it.
- Before publishing, preview it with `?view=gift-box` on the draft theme's preview link.
- If the published theme has no file for the suffix, the page uses the default template, with no error. After a theme change, compare all used suffixes with the files.
- Renaming a template file breaks every assignment to it.
- The default template has no suffix. To change all products, edit `product.json`.

List what is in use before you delete or rename anything:

```graphql
query TemplatesInUse($after: String) {
  products(first: 100, after: $after) {
    nodes { handle templateSuffix }
    pageInfo { hasNextPage endCursor }
  }
}
```

Run the same for `collections`, `pages` and `articles`. For a few dozen products, assign in the admin's bulk editor. For more, use `productUpdate` with `templateSuffix`. Save the old values first.

## 4. Contextual templates

A file such as `templates/index.context.ca.json` holds only what differs for that market. It names its parent, and the rest comes from the parent. Create the first one in the theme editor, then read the file to learn the exact shape. When you rename a section ID in the parent, the override for it no longer has a match, so search the context files too.

## 5. Section groups

Header and footer live in `sections/header-group.json` and `sections/footer-group.json`, printed with `{% sections 'header-group' %}`. They hold merchant content, exactly like templates. A group needs a `type` (`header`, `footer`, `aside` or `custom.NAME`) and a `name` of at most 50 characters. A section enters a group only if its `enabled_on` or `disabled_on` allows it.

## 6. Deploy without losing content

1. Pull the live JSON files right before you edit them.
2. Push only the new file: `shopify theme push --theme ID --only templates/product.gift-box.json`.
3. If the file already exists on the store, compare first. The merchant may have rebuilt the page last night.
4. If the template uses a new section, push the section file first or in the same command.

## 7. Prove it

- `shopify theme check` reports no `JSONMissingSection`, `JSONMissingBlock` or `ValidJSON` errors.
- Open the page with `?view=`, then with the real assignment, and confirm the suffix with `{{ template.suffix }}` in a development theme.
- Open it in the theme editor. Change something, save, pull the file and look at the difference.
- Check one resource that uses the default, to see that nothing moved.

## Report

List new and changed files, which resources use each alternate and how many, what must be assigned after publishing, and the old suffix values if a bulk change was made. Get approval before bulk assignment, renaming or deleting templates.
