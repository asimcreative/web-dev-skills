---
name: shopify-discount-functions
description: Builds custom discount logic with a Shopify Discount Function in an app, from choosing native discounts first to testing, deploying and creating the discount. Use when native discounts cannot express a rule such as tiered, bundle, customer-tag or metafield-based pricing, when a function discount does not apply at checkout, when "Could not find Function" appears, or when replacing line item Scripts. For hiding payment or delivery options, see the script migration skill.
license: MIT
---

# Shopify Discount Functions

A failed or silent function means the buyer pays full price, and nobody is told. The usual causes are a wrong discount class, money compared as text, and a discount that exists in code but was never created in the admin.

## 1. Check that a function is needed

Native discounts cover percentage, fixed amount, buy X get Y, free shipping, minimum quantity or amount, customer segments, markets and combinations. Try them first, because they need no app to maintain.

A function is right when the rule depends on data that native discounts cannot read: tiers by quantity of one line, cart attributes, product or customer metafields, or a mix of conditions.

Facts that decide the plan:

- A public app from the App Store with discount functions works on any plan. A custom app with functions needs a Plus store.
- Up to 25 function discounts can be active at once. They run at the same time and do not know about each other. Combination rules decide what the buyer gets.
- Functions cannot read the network, the time or a random number, and run under strict size and instruction limits. Check the current limits in the docs before planning heavy logic.
- Functions do not run for orders created by API, for admin order edits, or for later subscription renewals in the same way as at checkout. Check the docs for the cases the store needs.

## 2. Create the extension

```bash
shopify app generate extension --template discount --name volume-discount
shopify app function schema
shopify app function typegen
```

There are two targets: `cart.lines.discounts.generate.run` for product and order discounts, and `cart.delivery-options.discounts.generate.run` for shipping. If you do not need shipping, remove that target from `shopify.extension.toml` and delete its files. The app needs the `write_discounts` scope.

Never change the `uid` or `handle` of a deployed function. The platform treats it as a new function and the discounts tied to the old one stop.

## 3. Ask only for what you need

`src/cart_lines_discounts_generate_run.graphql`:

```graphql
query CartInput {
  cart {
    lines {
      id
      quantity
    }
  }
  discount {
    discountClasses
    metafield(namespace: "$app", key: "function-configuration") {
      jsonValue
    }
  }
}
```

The input query has a size and cost limit. Fields such as `inAnyCollection` and metafields cost more than plain fields. Put settings in the discount's own metafield, not in code, so the merchant can run two campaigns with one function.

## 4. Write the logic

```js
const EMPTY = { operations: [] };

function readConfig(raw) {
  const minQuantity = Number(raw?.minQuantity);
  const percent = Number(raw?.percent);
  if (!Number.isInteger(minQuantity) || minQuantity < 1) return null;
  if (!Number.isFinite(percent) || percent <= 0 || percent > 100) return null;
  return { minQuantity, percent };
}

export function cartLinesDiscountsGenerateRun(input) {
  if (!input.discount.discountClasses.includes('PRODUCT')) return EMPTY;
  const config = readConfig(input.discount.metafield?.jsonValue);
  if (!config) return EMPTY;

  const targets = input.cart.lines
    .filter((line) => line.quantity >= config.minQuantity)
    .map((line) => ({ cartLine: { id: line.id } }));
  if (targets.length === 0) return EMPTY;

  return {
    operations: [
      {
        productDiscountsAdd: {
          candidates: [
            {
              message: `${config.percent}% off ${config.minQuantity} or more`,
              targets,
              value: { percentage: { value: config.percent.toFixed(1) } },
            },
          ],
          selectionStrategy: 'FIRST',
        },
      },
    ],
  };
}
```

- **Check `discountClasses`.** The merchant decides which classes the discount has. Returning a product discount for a discount created as an order discount does nothing.
- **Money arrives as strings.** `"10.00" > "9.00"` is false as text. Convert with `Number` before comparing. Decimal values in the result are written as strings, such as `"10.0"`.
- **Bad config returns no discount, not an error.** A thrown error is a failed run, and the buyer pays full price with no message. Validate the config when the merchant saves it too.
- **Amounts.** Cart line costs are in the cart's currency. Order minimums in conditions use the shop currency. Test a second market.
- **Rejecting a code.** A function can reject an entered code only in limited cases. Read the current rules for `enteredDiscountCodesReject` before promising a "this code is not valid with X" message.

## 5. Test locally, then on a dev store

```bash
shopify app function build
shopify app function run --input fixtures/three-items.json
shopify app dev
shopify app logs --type function --status failure
```

Write fixture files for: empty cart, one line under the threshold, one at it, many lines, no config, bad config, and a discount with only the ORDER class. Keep them in the repository and run them in CI. `shopify app function replay` reruns a real logged input after a fix.

"Could not find Function" when creating the discount usually means `app dev` is not running, the handle is wrong, or the scope is missing.

## 6. Create the discount

Code does nothing until a discount points to it. Build a settings page in the app, or for a first test, run:

```graphql
mutation CreateVolumeDiscount($discount: DiscountAutomaticAppInput!) {
  discountAutomaticAppCreate(automaticAppDiscount: $discount) {
    automaticAppDiscount { discountId title status }
    userErrors { field message }
  }
}
```

```json
{
  "discount": {
    "title": "Buy 3, save 10%",
    "functionHandle": "volume-discount",
    "discountClasses": ["PRODUCT"],
    "startsAt": "2027-01-05T00:00:00Z",
    "combinesWith": { "productDiscounts": false, "orderDiscounts": true, "shippingDiscounts": true },
    "metafields": [
      {
        "namespace": "$app",
        "key": "function-configuration",
        "type": "json",
        "value": "{\"minQuantity\":3,\"percent\":10}"
      }
    ]
  }
}
```

For a code, use `discountCodeAppCreate`. Agree on `combinesWith` with the merchant, because stacking is where real money is lost.

## 7. Prove it

At checkout on a dev store: under, at and over the threshold, together with a native discount, with a code, in a second currency, and with a subscription product if the store sells them. Check the order: the discount title and amount appear on the right lines. Then look at the function logs for failures.

## Report

Give the rule in one sentence, the classes and combination settings, the fixtures and their results, the discount created and its dates, and the limits found. Deploying the app, creating or activating a discount on the live store, and changing combination settings all need the user's approval.
