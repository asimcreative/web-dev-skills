---
name: shopify-cart-drawer
description: Builds or fixes a Shopify cart drawer with the Ajax Cart API and bundled section rendering, including stock errors, quantity changes, focus and app compatibility. Use when add to cart does nothing or reloads the page, the drawer shows an old total, the wrong line changes quantity, "Cart Error" or a 422 or 429 appears, the cart count is wrong, or discounts are missing from the drawer.
license: MIT
---

# Shopify cart drawer

The cart lives on Shopify's server, and apps, automatic discounts and other tabs can change it too. A drawer that calculates totals or keeps its own copy of the cart will show wrong money sooner or later. Send the change, then print what the server returns.

## 1. Learn the facts first

- Which base theme? Dawn and Horizon have a drawer already. Turn it on, or fix it, before writing another one.
- Which apps touch the cart: upsell, bundles, subscriptions, free gift, shipping bar? They often search for the theme's drawer by element name.
- Which places show cart data: drawer, header count, cart page, a free shipping bar? All must update together.
- Is there a cart note, a terms box, or line item properties?

## 2. Render the drawer as a section

Make `sections/cart-drawer.liquid` print the whole content from the `cart` object. The browser then never builds money strings or line HTML.

```liquid
<cart-drawer data-section="{{ section.id }}">
  <dialog aria-labelledby="cart-title-{{ section.id }}">
    <button type="button" data-close>{{ 'accessibility.close' | t }}</button>
    <p data-error role="alert"></p>
    <div id="cart-content-{{ section.id }}" data-part data-count="{{ cart.item_count }}">
      <h2 id="cart-title-{{ section.id }}">{{ 'sections.cart.title' | t }} ({{ cart.item_count }})</h2>
      {%- for item in cart.items -%}
        <div>
          <a href="{{ item.url }}">{{ item.product.title | escape }}</a>
          {%- for property in item.properties -%}
            {%- assign first_char = property.first | slice: 0 -%}
            {%- if property.last != blank and first_char != '_' -%}
              <p>{{ property.first | escape }}: {{ property.last | escape }}</p>
            {%- endif -%}
          {%- endfor -%}
          <input
            type="number"
            min="0"
            value="{{ item.quantity }}"
            data-line-key="{{ item.key }}"
            aria-label="{{ 'sections.cart.headings.quantity' | t }}: {{ item.product.title | escape }}"
          >
          {{ item.final_line_price | money }}
        </div>
      {%- endfor -%}
      {%- for discount in cart.cart_level_discount_applications -%}
        <p>{{ discount.title | escape }}: -{{ discount.total_allocated_amount | money }}</p>
      {%- endfor -%}
      <p>{{ cart.total_price | money_with_currency }}</p>
      <form action="{{ routes.cart_url }}" method="post">
        <button type="submit" name="checkout" {% if cart.item_count == 0 %}disabled{% endif %}>
          {{ 'sections.cart.checkout' | t }}
        </button>
      </form>
    </div>
  </dialog>
</cart-drawer>
```

- Show `final_line_price`, the price after discounts, with the discount titles. Buyers complain when the drawer and the checkout differ.
- Properties that start with `_` are private by convention. The theme must hide them.
- A native `<dialog>` with `showModal()` gives focus handling, the Escape key and an inactive background.

## 3. Send changes one at a time

```js
class CartDrawer extends HTMLElement {
  connectedCallback() {
    this.dialog = this.querySelector('dialog');
    this.queue = Promise.resolve();
    this.addEventListener('change', this.onChange);
    this.addEventListener('click', this.onClick);
    document.addEventListener('submit', this.onSubmit);
  }

  disconnectedCallback() {
    document.removeEventListener('submit', this.onSubmit);
  }

  onClick = (event) => {
    if (event.target.closest('[data-close]')) this.dialog.close();
  };

  onChange = (event) => {
    const input = event.target.closest('[data-line-key]');
    if (!input) return;
    const quantity = Number.parseInt(input.value, 10);
    if (!Number.isInteger(quantity) || quantity < 0) return;
    this.run('change', { id: input.dataset.lineKey, quantity });
  };

  onSubmit = (event) => {
    const form = event.target;
    if (!form.action.endsWith('/cart/add')) return;
    event.preventDefault();
    const button = event.submitter;
    button?.setAttribute('aria-disabled', 'true');
    this.run('add', new FormData(form)).then(() => {
      button?.removeAttribute('aria-disabled');
      if (!this.dialog.open) this.dialog.showModal();
    });
  };

  run(action, data) {
    this.queue = this.queue.then(() => this.send(action, data)).catch((error) => {
      this.showError(error.message);
      return this.refresh().catch(() => {});
    });
    return this.queue;
  }

  async send(action, data) {
    this.showError('');
    const isForm = data instanceof FormData;
    if (isForm) {
      data.set('sections', this.dataset.section);
      data.set('sections_url', window.location.pathname);
    }
    const response = await fetch(`${window.Shopify.routes.root}cart/${action}.js`, {
      method: 'POST',
      headers: { Accept: 'application/json', ...(isForm ? {} : { 'Content-Type': 'application/json' }) },
      body: isForm
        ? data
        : JSON.stringify({ ...data, sections: this.dataset.section, sections_url: window.location.pathname }),
      signal: AbortSignal.timeout(15000),
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.description || result.message || 'The cart could not be updated.');
    const html = result.sections?.[this.dataset.section];
    if (html) this.render(html);
    else await this.refresh();
  }

  async refresh() {
    const url = `${window.location.pathname}?section_id=${encodeURIComponent(this.dataset.section)}`;
    const response = await fetch(url, { signal: AbortSignal.timeout(15000) });
    if (response.ok) this.render(await response.text());
  }

  render(html) {
    const key = document.activeElement?.dataset?.lineKey;
    const fresh = new DOMParser().parseFromString(html, 'text/html');
    this.querySelectorAll('[data-part]').forEach((part) => {
      const next = fresh.getElementById(part.id);
      if (!next) return;
      part.innerHTML = next.innerHTML;
      part.dataset.count = next.dataset.count;
      document.querySelectorAll('[data-cart-count]').forEach((el) => {
        el.textContent = next.dataset.count;
      });
    });
    if (key) this.querySelector(`[data-line-key="${CSS.escape(key)}"]`)?.focus();
  }

  showError(message) {
    this.querySelector('[data-error]').textContent = message;
  }
}

if (!customElements.get('cart-drawer')) customElements.define('cart-drawer', CartDrawer);
```

The queue matters. Two parallel changes can finish in the wrong order, and the drawer then shows the older one.

## 4. Traps in the API

- **Use the line `key`, not the variant ID.** The same variant can be on two lines with different properties. The key also changes when properties or discounts change, so read it from the newest HTML each time.
- **422 is a normal answer.** Its `description` holds the text for the buyer, such as a stock limit. After a stock error on add, the cart may still have received the last units, so refresh in the error case as above.
- **429** follows many failed requests. Do not retry in a loop.
- `cart/change.js` replaces the full `properties` object. Send all of them, or none.
- `cart/update.js` is for the note, attributes and discount codes. It does not check stock for lines that are already in the cart.
- Up to five sections per request, and `sections_url` must start with `/`. A section that fails to render comes back as `null`, although the cart did change.
- Fixed paths such as `/cart/add.js` lose the language and market. Use `Shopify.routes.root` in scripts, and `routes.cart_url` in Liquid.
- A rule such as "accept the terms" in the drawer is only a hint. Express checkout and direct links pass it by. Real rules need a cart and checkout validation function.

## 5. Work with apps

Other code needs to know about a change. Use the storefront events and actions that Shopify documents (`shopify:cart:lines-update`, `Shopify.actions.updateCart`). Keep the base theme's element name and public methods if you replace its drawer, because apps look for them. Reload the page after an app adds an item, and compare it with the drawer.

## 6. Prove it

1. Add a variant, add it again, and add it with a property. Expect the right number of lines.
2. Ask for more than the stock. The message is readable and the number returns to the real one.
3. Click plus five times fast on a slow connection. The final number is right.
4. Apply an automatic discount and a code. Drawer, cart page and checkout show the same total.
5. Change the cart in a second tab, then in the first one.
6. Another language and market. Keyboard only. Screen reader: the error is spoken.
7. Block the request in the network panel. The buyer sees a message, and the button works again.

## Report

List files, the places that show cart data, how errors look, the apps tested and the ones that could not be tested. Do not change discount, shipping or checkout settings as part of this work. Publishing needs the user's approval.
