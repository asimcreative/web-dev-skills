---
name: shopify-app-theme-extension
description: Builds theme app extensions with app blocks and app embeds so that a Shopify app shows on the storefront without editing theme files or using script tags. Use when an app must display on product pages, when replacing ScriptTag or Asset API code injection, when an app block does not appear in the theme editor, or when leftover app code stays after uninstall. For blocks inside a theme you own, use shopify-theme-blocks.
license: MIT
---

# Shopify app theme extension

Apps that write into theme files break on theme updates and leave code behind after uninstall. A theme app extension avoids both, but it runs under narrow rules, and the merchant has to switch it on. Most support tickets come from that last part.

## 1. Pick the target

| Need | Use | Notes |
| --- | --- | --- |
| Content at a place the merchant chooses (reviews, size chart) | App block, `"target": "content"` | Needs a JSON template and a section that accepts `@app` |
| Floating or invisible (chat bubble, badge layer) | App embed, `"target": "body"` | Works on old themes too; off until the merchant enables it |
| Meta tags or an early script | App embed, `"target": "head"` | Keep it tiny, it runs on every page |
| Consent banner that must run before trackers | App embed, `"target": "compliance_head"` | Only for that purpose |
| Tracking events | Web pixel extension, not a theme extension | Pixels also run in checkout |
| Anything in checkout or order status | Checkout UI extension | Theme extensions never render there |

`"target": "section"` is the older name for an app block and still works.

Storefront script tags are ending: partner apps can no longer create them, and Shopify has announced that existing ones stop loading on 1 March 2027. Treat a remaining script tag as a migration with a date.

## 2. Build the block

```bash
shopify app generate extension --type theme_app_extension --name storefront
shopify app dev
```

```liquid
{%- assign size_guide = block.settings.product.metafields['$app:guides'].chart.value -%}
{%- if size_guide != blank -%}
  <div class="acme-guide" {{ block.shopify_attributes }} data-product-id="{{ block.settings.product.id }}">
    <h3>{{ block.settings.heading | escape }}</h3>
    <p>{{ size_guide | escape }}</p>
  </div>
{%- elsif request.design_mode -%}
  <p {{ block.shopify_attributes }}>{{ 'guide.empty' | t }}</p>
{%- endif -%}

{% schema %}
{
  "name": "Size guide",
  "target": "content",
  "stylesheet": "guide.css",
  "javascript": "guide.js",
  "enabled_on": { "templates": ["product"] },
  "settings": [
    { "type": "product", "id": "product", "label": "Product", "autofill": true },
    { "type": "text", "id": "heading", "label": "Heading", "default": "Size guide" }
  ]
}
{% endschema %}
```

- `autofill` fills the product from the page. Without it the merchant sees an empty block and reports that the app is broken.
- Show a message in the editor when there is nothing to display. A block that prints nothing looks like a failed install.
- Load files through `javascript` and `stylesheet` in the schema. They load once even with three copies of the block. A `<script>` tag in the block body loads three times.
- `"available_if": "{{ app.metafields.plan.pro }}"` hides a paid block. The value must be a boolean metafield owned by the app installation. It is only display logic, so keep the real check on the server.

## 3. Get data in safely

- Prefer Liquid and `$app` metafields. They cost no request and render with the page.
- For live data use an app proxy and verify its signature on the server. Anything in the URL can be typed by a visitor, including a customer ID.
- **Liquid does not escape by itself.** Use `escape` in HTML and attributes, `json` in scripts (it adds its own quotes), and `url_encode` in query strings.
- Never put an API key or an Admin token in Liquid, a data attribute or the asset folder.
- Declare the hosts your scripts call under `[network_access]` in the app TOML. Apps with a theme extension must have this declaration, even as an empty list.

## 4. Get the merchant to switch it on

An app cannot activate an embed or add a block itself. Send the merchant to the exact place in the editor, where only **Save** is left to press:

```text
App block:
https://{shop}.myshopify.com/admin/themes/current/editor?template=product&addAppBlockId={client_id}/{block_filename}&target=mainSection

App embed:
https://{shop}.myshopify.com/admin/themes/current/editor?context=apps&template=product&activateAppId={client_id}/{block_filename}
```

The handle is the Liquid filename without its extension. Then check the result in the app instead of asking the merchant:

```js
const extensions = await shopify.app.extensions();
const isActive = extensions
  .filter((extension) => extension.type === 'theme_app_extension')
  .some((extension) => extension.activations.some(
    (block) => block.handle === 'size-guide' && block.status === 'active',
  ));
```

This runs in the embedded app and needs no extra scope. A backend check has to read the published theme's `config/settings_data.json` with `read_themes`. Repeat the check whenever the app opens: publishing another theme switches embeds off with no error anywhere.

## 5. Traps

- **The block is missing in the editor.** The section has no `{ "type": "@app" }`, the template is `.liquid` and not `.json`, or `enabled_on` excludes the page.
- **Comments and trailing commas in the schema fail.** Theme files allow them, extensions do not.
- **Hard limits stop a deploy:** 10 MB in total, 30 blocks, 100 KB of Liquid over all files, 15 KB per locale file. Keep compressed JavaScript under 10 KB as advised.
- **Theme CSS leaks in, and yours leaks out.** Prefix every class. Do not style bare `button` or `h3`.
- **Two script systems at once count twice.** Confirm that the embed is active, then delete the script tag, in that order. The reverse order leaves a gap with no feature.
- **Renaming a block file breaks live placements**, because the filename is its handle.
- **The section object is nearly empty.** Only `section.id` can be read.

## 6. Test

- A Horizon theme, a Dawn theme and one older theme without JSON templates.
- The block twice on one page, a product with no data, and a translated storefront.
- In the editor: add, move, remove, and change a setting without a page reload.
- Uninstall the app, then search the page source for your class prefix. Nothing should remain.

Release with `shopify app deploy`. An extension version reaches every installed store at once, so keep old settings working.

## Report

Say which blocks and embeds exist and where they can be placed, how activation is detected, which old script tags or snippets are replaced and in what order, and the themes tested. Get approval before deploying to the live app, before deleting script tags on merchants' stores, and before cleaning old snippets from any theme.
