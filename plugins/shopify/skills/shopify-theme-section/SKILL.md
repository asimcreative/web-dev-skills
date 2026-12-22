---
name: shopify-theme-section
description: Builds or fixes a Shopify theme section with a valid schema, settings, blocks and presets that merchants can edit safely. Use when creating a new section, when a section does not appear in the theme editor, when a schema is rejected with "Invalid schema" or a name is too long, or when section JavaScript stops working after an edit in the editor. For reusable nested blocks, use the theme blocks skill.
license: MIT
---

# Shopify theme section

A section usually looks right on the first test and breaks later: a second copy on the same page, an empty setting, a translated label over the limit, or a re-render in the theme editor.

## 1. Learn the facts first

- Which base theme and version is it (`config/settings_schema.json`, `theme_info`)? Copy its conventions for spacing, colour schemes, translations and custom elements.
- Does a section already exist that needs one more setting? Merchants prefer one good section to three similar ones.
- Will it be added in the editor, or live in the layout or a section group? This decides whether it needs a preset.
- Does it need blocks from apps, or blocks shared with other sections? If yes, decide between section blocks and theme blocks now. One section cannot use both.

## 2. Pick how it gets on the page

| Need | How |
|---|---|
| Merchant adds it on any template | `presets` in the schema |
| Merchant adds it only on some templates | `presets` plus `enabled_on` (or `disabled_on`, never both) |
| Header, footer or drawer area | Section group JSON, with `enabled_on.groups` |
| Always there, not removable | `{% section 'name' %}` in the layout, with `default`, no preset |

A section without a preset never shows in the "Add section" list. It must be written into a JSON template by hand, and the merchant cannot remove it in the editor. This is the usual reason for "my section is missing".

## 3. Write it

```liquid
{%- liquid
  assign heading = section.settings.heading
  assign image = section.settings.image
-%}

<div class="promo color-{{ section.settings.color_scheme }}" style="--promo-gap: {{ section.settings.gap }}px;">
  {%- if heading != blank -%}
    <h2 class="promo__heading">{{ heading }}</h2>
  {%- endif -%}

  {%- if image != blank -%}
    {{ image | image_url: width: 1600 | image_tag: sizes: '(min-width: 750px) 50vw, 100vw', widths: '400, 800, 1200, 1600' }}
  {%- elsif request.design_mode -%}
    {{ 'lifestyle-1' | placeholder_svg_tag: 'promo__placeholder' }}
  {%- endif -%}

  {%- for block in section.blocks -%}
    {%- case block.type -%}
      {%- when '@app' -%}
        {% render block %}
      {%- when 'point' -%}
        <p class="promo__point" {{ block.shopify_attributes }}>{{ block.settings.text }}</p>
    {%- endcase -%}
  {%- endfor -%}
</div>

{% schema %}
{
  "name": "Promo",
  "tag": "section",
  "class": "section",
  "max_blocks": 6,
  "settings": [
    { "type": "inline_richtext", "id": "heading", "label": "Heading", "default": "New season" },
    { "type": "image_picker", "id": "image", "label": "Image" },
    { "type": "color_scheme", "id": "color_scheme", "label": "Color scheme", "default": "scheme-1" },
    { "type": "range", "id": "gap", "label": "Gap", "min": 0, "max": 80, "step": 4, "unit": "px", "default": 24 }
  ],
  "blocks": [
    { "type": "@app" },
    { "type": "point", "name": "Point", "settings": [{ "type": "inline_richtext", "id": "text", "label": "Text" }] }
  ],
  "presets": [{ "name": "Promo", "blocks": [{ "type": "point" }, { "type": "point" }] }]
}
{% endschema %}
```

- `scheme-1` must exist in the theme's `color_scheme_group`. Check before copying.
- Output of `text` and `textarea` settings needs `| escape`. `inline_richtext` and `richtext` are already HTML, so escaping them prints tags.
- `{{ block.shopify_attributes }}` on every block, or clicking the block in the editor does nothing.

## 4. Traps that fail in real stores

- **Schema limits.** One `{% schema %}` per file, plain JSON, no Liquid or comments inside. The `name` limit is 25 characters, and it applies to the translated text too, so a short English name can fail in German.
- **Range settings** allow at most 101 steps, and the default must land on a step.
- **`{% stylesheet %}` and `{% javascript %}` do not run Liquid** and are added once per file, not once per copy of the section. Pass per-copy values with an inline CSS variable or a data attribute.
- **Two copies on one page.** Never use a fixed `id`. Use `section.id` in IDs, `for`, and `aria-controls`.
- **Changing or removing a setting `id`** silently drops what the merchant saved. Add a new setting and keep reading the old one as a fallback.
- **`visible_if`** hides a setting in the editor only. The saved value still reaches Liquid.
- **App blocks** do not accept `limit`, and do not work in a statically rendered section.
- **`section.index` is `nil`** in the editor and in Section Rendering API responses, so `section.index <= 2` is false there. Write `unless section.index > 2` when choosing eager loading.

## 5. JavaScript that survives the editor

Page-load code does not run again when the editor re-renders a section. A custom element solves this, because connect and disconnect fire on each render:

```js
class PromoSlider extends HTMLElement {
  connectedCallback() {
    this.controller = new AbortController();
    const { signal } = this.controller;
    this.addEventListener('click', (event) => this.onClick(event), { signal });
    document.addEventListener('shopify:block:select', (event) => {
      if (this.contains(event.target)) this.show(event.target);
    }, { signal });
  }

  disconnectedCallback() {
    this.controller.abort();
  }

  onClick(event) {
    const button = event.target.closest('[data-slide]');
    if (button) this.show(document.getElementById(button.dataset.slide));
  }

  show(slide) {
    slide?.scrollIntoView({ block: 'nearest', inline: 'start' });
  }
}

if (!customElements.get('promo-slider')) customElements.define('promo-slider', PromoSlider);
```

If blocks open or slide, handle `shopify:block:select` as above. Otherwise the merchant edits a hidden slide.

## 6. Prove it

Run `shopify theme check --fail-level error`, then test on a development theme:

1. Add it twice on one page, with different settings.
2. Clear every setting. No empty tags, broken images or stray spacing should remain.
3. Add, move, hide and remove blocks in the editor. Reload, then check that the result matches.
4. Test long words, a right-to-left language if the store has one, and a 360px screen.
5. Tab through it with the keyboard.

## Report

List the files, the templates where it can be added, each setting with its default, the Theme Check result and what was tested. Say if any saved setting changed its `id`. Pushing to the live theme needs the user's approval.
