---
name: shopify-checkout-extensions
description: Plans and builds Shopify checkout UI extensions for the checkout, Thank you and Order status pages, starting with what the store's plan allows. Use when adding fields, banners, upsells, delivery notes or gift messages to checkout, when an extension does not show in checkout, when replacing checkout.liquid or "additional scripts", or when asked whether a non-Plus store can change checkout. For pricing rules, use Discount Functions.
license: MIT
---

# Shopify checkout extensions

The first question is not how to build it but whether the store may show it. Most checkout work stalls because the plan does not allow the target, or because the extension was deployed and nobody placed it in the checkout editor.

## 1. Learn what the store allows

| Change | Who can have it |
|---|---|
| UI extensions in the information, shipping and payment steps | Plus only |
| UI extensions on the Thank you and Order status pages | All plans except Starter |
| Branding beyond the checkout editor, through the Admin API | Plus |
| Pixels for tracking | All plans except Starter, through customer events |
| Hide, rename or sort payment and delivery options | Functions, see the script migration skill |
| Blocking rules such as "PO boxes not allowed" | Cart and checkout validation function |
| Post-purchase upsell page | Needs access to be requested |

Check the current plan table in the docs before quoting any of this to a client. `checkout.liquid` no longer works for checkout, and the old "additional scripts" box on the Thank you and Order status pages has been retired.

Also check:

- Is it a public app, or a custom app for one store? Some features need approval of protected customer data.
- Does the store use one-page or three-page checkout, Shop Pay, and B2B? Each one renders targets differently.
- Can the need be met without code? The checkout editor has settings for many texts, fields and branding.

## 2. Pick the target

- **Block targets** (`purchase.checkout.block.render`, `purchase.thank-you.block.render`) appear where the merchant places them in the editor. Use them by default, because the merchant controls the position.
- **Static targets** such as `purchase.checkout.delivery-address.render-after` or `purchase.checkout.cart-line-item.render-after` are tied to a part of the page. They render only if that part is shown. A pickup order has no delivery address.
- Each target needs its own module file.

## 3. Create it

```bash
shopify app generate extension --template checkout_ui --name gift-message
```

`shopify.extension.toml`:

```toml
api_version = "2026-10"

[[extensions]]
name = "Gift message"
handle = "gift-message"
type = "ui_extension"

[[extensions.targeting]]
target = "purchase.checkout.block.render"
module = "./src/Checkout.jsx"

[extensions.capabilities]
api_access = false
network_access = false
```

Turn on `network_access` only if you call your own server, and then handle the delay and failure, because the buyer is waiting. The extension runs in a sandbox with no access to the page DOM, cookies or `window` of the store.

## 4. Write it

```jsx
import '@shopify/ui-extensions/preact';
import { render } from 'preact';
import { useState } from 'preact/hooks';

export default function extension() {
  render(<GiftMessage />, document.body);
}

function GiftMessage() {
  const [error, setError] = useState('');
  const canUpdate = shopify.instructions.value.attributes.canUpdateAttributes;
  if (!canUpdate) return null;

  async function save(event) {
    const value = event.currentTarget.value.trim().slice(0, 200);
    const result = await shopify.applyAttributeChange({ type: 'updateAttribute', key: 'gift_message', value });
    setError(result.type === 'error' ? 'The message could not be saved.' : '');
  }

  return (
    <s-stack>
      <s-text-area label="Gift message (optional)" maxLength={200} onChange={save} />
      {error && <s-banner tone="critical">{error}</s-banner>}
    </s-stack>
  );
}
```

- Check the cart instructions before you change the cart. In some checkouts, such as draft order checkouts, a change is not allowed.
- Save on `change`, not on every key press. Too many changes get the extension rate limited for the rest of the session. Batch several with `Promise.all`.
- Buyer-facing text belongs in the locale files of the extension.
- Use only the components the docs list. There is no custom CSS. Design inside the system.
- Settings for the merchant go in `[extensions.settings]`. They are optional, so the code needs a default for each.
- Reading metafields needs them declared in the TOML. Give each one an `owner_type`, which becomes required in a later API version.
- To stop checkout, do not use the UI. A validation function covers every way to check out, including express buttons.

## 5. Show it and test it

```bash
shopify app dev
```

1. Open the preview link from the dev console. Use `?placement-reference=INFORMATION1` and similar values to try other block positions.
2. Install on a dev store. Open **Settings > Checkout > Customize**, add the app block, and save. Without this step a block target never shows on a real store.
3. Test one-page and three-page checkout, Shop Pay, a pickup order, a second language, and a phone.
4. Place a test order and check that the attribute or metafield reached the order and the order notification, if needed.

The Thank you page renders before the order is fully created. Do not assume the order exists in the Admin API in that second.

## 6. Ship

```bash
shopify app deploy
```

Deploy creates an app version and releases it to every store with the app. Use `--no-release` to check first. After release, the merchant must still place block extensions in the editor, so write the steps for them.

## Report

State what the plan allows and what it does not, the targets used, capabilities and why, data written to the order, how the merchant places it, and the test matrix. Deploying a release, changing a live checkout, and asking for protected customer data access need the user's approval.
