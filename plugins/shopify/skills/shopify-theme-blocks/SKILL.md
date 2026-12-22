---
name: shopify-theme-blocks
description: Designs reusable, nested Shopify theme blocks in the blocks folder, including static and private blocks and their presets. Use when building "/blocks" files, using content_for, "@theme" or "_private" blocks, turning section blocks into theme blocks, or when a block is missing from the picker, renders twice, or cannot see a variable. For a single section with its own blocks, use the theme section skill.
license: MIT
---

# Shopify theme blocks

Theme blocks look like snippets with settings, but they follow different rules for scope, nesting and who controls them. Most failures come from treating them like snippets, or from mixing them with section blocks.

## 1. Check that a theme block is the right tool

| Need | Use |
|---|---|
| Same content piece in many sections, merchant edits it | Theme block |
| Piece that only makes sense in one section | Section block (in that section's schema) |
| Shared markup, values passed by code, no merchant settings | Snippet |
| Piece the merchant can style or hide, but not delete or move | Static theme block |
| Child piece that is useless outside its parent, such as a slide or a tab | Private theme block, `_slide.liquid` |

A section accepts section blocks or theme blocks, never both. Moving an existing section over is a data change: the saved block types and settings in every template and in `settings_data.json` must match the new files. Plan that before writing code.

## 2. Plan the tree

- Up to 8 levels of nesting, not counting the section. Real merchants get lost after 3 or 4.
- A theme can hold 300 block files, and unused ones count.
- Give a container block one job (group, columns, slide). Keep layout settings on the container and content settings on the leaf.
- Decide what each parent accepts:

| Parent `blocks` value | Merchant can add |
|---|---|
| `[{ "type": "@theme" }]` | Every public theme block |
| `[{ "type": "@theme" }, { "type": "@app" }]` | Public blocks and app blocks |
| `[{ "type": "@theme" }, { "type": "heading" }]` | Every public block, with `heading` recommended first |
| `[{ "type": "_slide" }]` | Only that private block |

`@theme` never includes files that start with an underscore. Name those directly.

## 3. Write a container block

`blocks/group.liquid`:

```liquid
<div class="group group--{{ block.settings.direction }}" {{ block.shopify_attributes }}>
  {% content_for 'blocks' %}
</div>

{% stylesheet %}
  .group { display: flex; gap: var(--group-gap, 1rem); }
  .group--column { flex-direction: column; }
{% endstylesheet %}

{% schema %}
{
  "name": "Group",
  "tag": null,
  "settings": [
    {
      "type": "select",
      "id": "direction",
      "label": "Direction",
      "default": "column",
      "options": [
        { "value": "row", "label": "Horizontal" },
        { "value": "column", "label": "Vertical" }
      ]
    }
  ],
  "blocks": [{ "type": "@theme" }, { "type": "@app" }],
  "presets": [{ "name": "Group" }]
}
{% endschema %}
```

- With `"tag": null`, the file needs one top-level element, and that element must carry `block.shopify_attributes`.
- With the default wrapper, or a named `tag`, Shopify adds the attributes to the wrapper. Do not add them again inside.
- `{% content_for 'blocks' %}` cannot sit inside an `if` or a `for`, and belongs in a file once. To hide children, hide the wrapper.

## 4. Static blocks

```liquid
{% content_for 'block', type: '_price', id: 'price', size: 'large' %}
```

- `id` must be a literal string, and unique inside the same parent. It is the key for the merchant's saved settings, so renaming it loses them.
- Extra parameters arrive as plain variables in the block. Describe them in a `{% doc %}` tag at the top of the block file so Theme Check can test the calls.
- A static block may sit in a condition or a loop, unlike `content_for 'blocks'`.
- In template JSON it is saved with `"static": true` and is not listed in `block_order`. Its position comes from the Liquid file.
- In a preset it needs both `"static": true` and an `id`.

## 5. Scope, the most common bug

A theme block sees `block`, `section`, its own passed parameters, and global objects. It does not see variables that the section assigned. So this is empty:

```liquid
{% assign badge = 'New' %}
{% content_for 'blocks' %}
```

Choose the right way to give a block its data:

- Product, collection, article or page nearest to the block: read `closest.product` and so on. It looks at the block's own resource setting, then its parents, then the template. This lets one price block work on a product page and inside a product card.
- A value from the parent: make the child static and pass a parameter.
- A style from the parent: set a CSS variable on the parent element.

Handle the case where `closest.product` is blank. A merchant can place the block where no product exists.

## 6. Presets and the picker

- No preset means the block does not appear in the picker. This is the usual cause of "my block is missing".
- Give presets a `category` so the picker stays readable, and add nested `blocks` so a new Columns block is not empty.
- Do not build logic or CSS on a block's generated ID. Shopify creates it, and a duplicated block gets another one.

## 7. Prove it

Run `shopify theme check`. These checks catch block mistakes: `ValidBlockTarget`, `ValidLocalBlocks`, `UniqueStaticBlockId`, `SchemaPresetsStaticBlocks`, `ValidContentForArguments`.

Then in the editor of a development theme: add the block from the picker in two sections, nest it three deep, move it between parents, hide it, duplicate it, and reload. Check the page source for the block where a product is missing.

## Report

Give the block tree, which blocks are public, private or static, what data each one expects, and the presets. If saved content was converted from section blocks, list every template touched and where the backup is. Ask before pushing converted templates to a live theme, because the merchant's content is in those files.
