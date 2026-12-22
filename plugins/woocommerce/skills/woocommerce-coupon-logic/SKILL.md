---
name: woocommerce-coupon-logic
description: Designs and debugs WooCommerce coupons, including types, usage limits, stacking, custom conditions and wrong discount amounts. Use when a coupon gives too much or too little, says "Coupon usage limit has been reached", "The minimum spend for this coupon is", "This coupon has expired" or "Sorry, this coupon is not applicable to selected products", when two codes should not combine, or when a leaked code must be stopped. For automatic fees or price rules without a code, use woocommerce-cart-rules.
license: MIT
---

# WooCommerce coupon logic

Coupon bugs cost money quietly. The usual causes are two codes that were never meant to combine, a fixed discount set per item instead of per cart, and a "one per customer" rule that a guest passes with a second email address.

## 1. Learn the facts first

- The offer in one sentence, with a worked example: "10% off full-price shoes, once per customer, until 31 January, not with other codes. A cart of 5,000 pays 4,500."
- What is the worst case? Multiply the highest possible discount by the usage limit. No limit means no upper bound.
- Are prices shown with tax? The minimum spend is compared with the subtotal **as displayed**.
- Is sequential discounting on? `wp option get woocommerce_calc_discounts_sequentially`

## 2. Pick the type

| Offer | Type | Check |
| --- | --- | --- |
| 10% off everything | Percentage | "Exclude sale items" on or off? |
| Rs 500 off the order | Fixed cart | Shared over the items; the rest is lost if the cart is smaller |
| Rs 500 off each shoe | Fixed product | Multiplies by quantity. Set "Limit usage to X items" |
| Free delivery | "Allow free shipping" | Works only when the zone has a Free shipping method that requires a coupon |
| Buy 2, get 1 free | Not in core | Custom code or a maintained plugin |
| Store credit or gift card | Not a coupon | Credit is money, with a balance and tax rules. Use a proper extension |

## 3. How WooCommerce calculates

1. Order of work: fixed product, then percentage, then fixed cart. The order in which codes were typed does not matter.
2. By default every percentage is taken from the original price. Two 10% codes on 100 give 80. With "Calculate coupon discounts sequentially", they give 81.
3. "Individual use only" removes the other codes when this one is applied.
4. "Exclude sale items" on a percentage or product coupon skips those items. On a fixed cart coupon it can refuse the whole cart.
5. A percentage is taken from the item price, never from shipping or fees.

When a discount looks wrong, first calculate it by hand with these rules. Often the settings are doing exactly what they say.

## 4. Read the refusal

| Message or symptom | Look at |
| --- | --- |
| "does not exist" | Trashed, draft, scheduled, or a space copied with the code |
| "usage limit has been reached" | Usage count against the real orders; pending orders hold a use while they wait for payment |
| "minimum spend" though the cart looks big enough | Displayed subtotal, tax display setting, excluded items still count |
| "not applicable to selected products" | A variation is matched by its own ID and its parent's; categories include only those set on the parent |
| "expired" one day early | Expiry is the start of that day in the site's time zone. Check the zone first |
| Accepted, but discount is 0 | All items excluded, or the price is already 0 |

The error constants are in `WC_Coupon` (`E_WC_COUPON_USAGE_LIMIT_REACHED`, `E_WC_COUPON_MIN_SPEND_LIMIT_NOT_MET` and others). Use them in code instead of matching the message, which is translated.

## 5. Custom conditions

Keep the coupon in the admin, and add only the missing condition in code:

```php
add_filter( 'woocommerce_coupon_is_valid', static function ( $valid, $coupon ) {
	if ( ! $valid || 'yes' !== $coupon->get_meta( '_acme_first_order_only' ) ) {
		return $valid;
	}
	$user_id = get_current_user_id();
	if ( ! $user_id ) {
		throw new Exception( __( 'Please log in to use this code.', 'acme' ) );
	}
	$earlier = wc_get_orders( array(
		'customer_id' => $user_id,
		'status'      => array( 'processing', 'completed', 'on-hold' ),
		'limit'       => 1,
		'return'      => 'ids',
	) );
	if ( $earlier ) {
		throw new Exception( __( 'This code is for a first order only.', 'acme' ) );
	}
	return true;
}, 10, 2 );
```

- Throwing an `Exception` with a clear text shows that text. Returning `false` shows a generic message.
- Return the incoming `$valid`. Returning `true` for everything switches off expiry and limits for the whole shop.
- `woocommerce_coupon_is_valid_for_product` decides per item. `woocommerce_coupon_get_discount_amount` changes the amount; return a figure that is never more than the item's price.
- Validation runs again when the order is placed, so a condition based on the cart cannot be avoided by editing the cart later.

## 6. Limits and abuse

- "Usage limit per user" compares the account and the billing email. A guest with a new email passes. For offers with real value, require an account, or use a separate single-use code for each customer.
- Generate codes with enough randomness: `strtoupper( bin2hex( random_bytes( 5 ) ) )`, not `SALE001` to `SALE500`.
- "Allowed emails" now matches exactly, and `*` is the only wildcard, as in `*@example.com`.
- Codes on public coupon sites: set the usage limit to the current count, publish a new code, and leave honest carts a clear message.
- Repeated guesses against the Apply button are an attack. Rate-limit the cart endpoints at the firewall or through the Store API settings.
- Cancelled and failed orders give the use back. Refunded orders do not.

## 7. Check past damage

Before changing a coupon that misbehaved, list the orders that used it, with the discount, payment and date. Use Analytics > Coupons, or `wc_order_coupon_lookup` for a query. Changing a coupon never changes old orders.

## Test

Try the code on: one item, three of the same item, a mix of sale and full price, exactly the minimum spend, one rupee below, together with every other active code, twice for the same customer, and as a guest. Place one order, cancel it, and confirm that the usage count goes back.

## Report

Give the offer sentence, the settings, the results as a small table with expected and real totals, the worst-case cost and any code that can still be combined. Publishing a code, raising a limit or refunding customers who were overcharged needs the user's approval.
