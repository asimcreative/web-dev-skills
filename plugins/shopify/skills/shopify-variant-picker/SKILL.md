---
name: shopify-variant-picker
description: Builds or repairs a Shopify variant picker with correct sold-out and unavailable states, price and media updates, shareable URLs and support for products with many variants. Use when choosing a size does not change the price or image, when sold-out options look available, when the wrong variant is added to cart, when a product has more than 250 variants, or when swatches and combined listings are needed.
license: MIT
---

# Shopify variant picker

Old pickers load all variants as JSON and search them in the browser. That breaks on large products, because Liquid gives at most 250 variants while a product can have 2,048. Let Shopify calculate the state, and let the script only replace HTML.

## 1. Learn the facts first

- How many options and variants does the largest product have? How many are sold out?
- Is it on the product page only, or also in quick view and featured product sections? Several copies on one page need separate IDs.
- Are there combined listings, where a colour is a different product?
- Do sold-out variants need a "notify me" button or a preorder? Then they must stay selectable.
- What else must change with the variant: price, compare price, unit price, SKU, stock text, pickup, media, variant metafields, app widgets?

## 2. Know the states

| State | Meaning | Show |
|---|---|---|
| Available | The variant exists and can be bought | Normal |
| Sold out | The variant exists, cannot be bought | Struck through, still selectable, button says "Sold out" |
| Unavailable | The combination does not exist | Button says "Unavailable" and is disabled |

`value.available` looks at the options from first to last. For Colour then Size, "Red" is available if any red variant is, and "M" is judged with the chosen colour. `value.variant` is the variant you would get with the other current choices, and it is blank if there is none. Use `value.available` for the strike-through.

When the combination does not exist, `product.selected_or_first_available_variant` can be blank. Every line that reads price, SKU or media must survive that.

## 3. Render the options

```liquid
{%- assign current = product.selected_or_first_available_variant -%}
<product-info data-section="{{ section.id }}" data-url="{{ product.url }}">
  {%- unless product.has_only_default_variant -%}
    <div id="picker-{{ section.id }}" data-part>
      {%- for option in product.options_with_values -%}
        <fieldset>
          <legend>{{ option.name | escape }}</legend>
          {%- for value in option.values -%}
            {%- capture input_id -%}{{ section.id }}-{{ option.position }}-{{ forloop.index }}{%- endcapture -%}
            <input
              type="radio"
              id="{{ input_id }}"
              name="{{ section.id }}-option-{{ option.position }}"
              value="{{ value.name | escape }}"
              data-option-value-id="{{ value.id }}"
              data-product-url="{{ value.product_url }}"
              {% if value.selected %}checked{% endif %}
            >
            <label for="{{ input_id }}" {% unless value.available %}class="is-sold-out"{% endunless %}>
              {{ value.name | escape }}
              {%- unless value.available -%}
                <span class="visually-hidden">{{ 'products.product.sold_out' | t }}</span>
              {%- endunless -%}
            </label>
          {%- endfor -%}
        </fieldset>
      {%- endfor -%}
    </div>
  {%- endunless -%}

  <div id="price-{{ section.id }}" data-part role="status">
    {%- if current != blank -%}{{ current.price | money }}{%- endif -%}
  </div>

  {%- form 'product', product -%}
    <div id="buy-{{ section.id }}" data-part>
      <input type="hidden" name="id" value="{{ current.id }}">
      <button type="submit" name="add" {% unless current.available %}disabled{% endunless %}>
        {%- if current == blank -%}
          {{ 'products.product.unavailable' | t }}
        {%- elsif current.available -%}
          {{ 'products.product.add_to_cart' | t }}
        {%- else -%}
          {{ 'products.product.sold_out' | t }}
        {%- endif -%}
      </button>
    </div>
  {%- endform -%}
</product-info>
```

- Use `value.swatch` for colours. Do not guess a colour from its name, which is translated and often not a CSS colour. Keep the name as text for screen readers.
- Do not put `disabled` on a sold-out radio. Keyboard users then cannot learn why.

## 4. Update by fetching the section

```js
class ProductInfo extends HTMLElement {
  connectedCallback() {
    this.addEventListener('change', this.onChange);
  }

  disconnectedCallback() {
    this.removeEventListener('change', this.onChange);
    this.request?.abort();
  }

  onChange = async (event) => {
    const input = event.target;
    if (!input.matches('[data-option-value-id]')) return;

    const values = [...this.querySelectorAll('[data-option-value-id]:checked')]
      .map((el) => el.dataset.optionValueId)
      .join(',');
    const url = new URL(input.dataset.productUrl || this.dataset.url, window.location.origin);
    const fullPage = `${url.pathname}?option_values=${values}`;

    // Combined listing: this value belongs to another product.
    if (url.pathname !== new URL(this.dataset.url, window.location.origin).pathname) {
      window.location.assign(fullPage);
      return;
    }

    this.request?.abort();
    const request = new AbortController();
    this.request = request;
    this.querySelector('[name="add"]')?.setAttribute('disabled', '');

    try {
      const response = await fetch(`${fullPage}&section_id=${encodeURIComponent(this.dataset.section)}`, {
        signal: AbortSignal.any([request.signal, AbortSignal.timeout(10000)]),
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const fresh = new DOMParser().parseFromString(await response.text(), 'text/html');
      if (request.signal.aborted) return;

      this.querySelectorAll('[data-part]').forEach((part) => {
        const next = fresh.getElementById(part.id);
        if (next) part.innerHTML = next.innerHTML;
      });
      document.getElementById(input.id)?.focus();
      this.updateUrl(this.querySelector('[name="id"]')?.value);
    } catch (error) {
      if (!request.signal.aborted) window.location.assign(fullPage);
    }
  };

  updateUrl(variantId) {
    const url = new URL(window.location.href);
    if (variantId) url.searchParams.set('variant', variantId);
    else url.searchParams.delete('variant');
    window.history.replaceState({}, '', url);
  }
}

if (!customElements.get('product-info')) customElements.define('product-info', ProductInfo);
```

- The add button is disabled during the request. Without this, a quick buyer adds the previous size.
- Call `updateUrl` only on the main product page, not in quick view or a featured section.
- Use `replaceState`, not `pushState`, or the back button walks through every colour.
- The replaced radio is a new element, so focus must be set again.
- If the parts include dynamic checkout buttons, start them again after the swap with `window.Shopify?.PaymentButton?.init()`.
- Media: move to `current.featured_media` by its ID. Do not rebuild the gallery, or a playing video stops.

## 5. Traps

- Comparing `option.name == 'Color'` fails in other languages. Use the position, or a swatch.
- `product.variants` in a loop is limited and slow. `product | json` in the page has the same limit.
- App widgets that listen to the hidden `id` input need a `change` event on it after the swap. Check bundles, subscriptions and wishlist.
- Without JavaScript, the picker changes nothing. Add a `noscript` select with the variants if the store needs it.

## 6. Prove it

Test a product with one variant, one with three options, one with a sold-out size, one with a missing combination, and one with more than 250 variants. Then open `?variant=ID` directly, click fast through five colours on a slow connection and add to cart. Confirm that the cart has the variant on the screen. Repeat with the keyboard only, and in a second language.

## Report

List the files changed, the states handled, the products used for the test, which app widgets were checked, and anything that still reads variants the old way. Publishing needs the user's approval.
