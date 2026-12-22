---
name: woocommerce-cart-rules
description: Builds WooCommerce cart rules that hold in both checkouts, covering extra fees, automatic discounts, minimum order value, and minimum, maximum or pack quantities. Use when adding a handling or packing fee, a "minimum order is Rs 2,000" rule, buy in packs of 6, bulk pricing, or when a fee shows twice, a price drops again on each refresh, or a limit is ignored in the cart block. For codes the customer types, use woocommerce-coupon-logic.
license: MIT
---

# WooCommerce cart rules

Cart rules fail in two ways: the calculation runs several times per request and adds up, or the rule sits on one page and customers go around it. Put the maths in the totals hooks and the refusal in the final check.

## 1. Write the rule down first

Ask until each of these has an answer, because every one changes the code:

- Is the threshold measured before or after discounts, with or without tax, with or without shipping?
- Do excluded products (gift cards, sale items) count towards it?
- Does it apply per product, per variation, or to all variations together?
- Which customers, roles, countries or payment methods are exempt?
- What does the customer read when the rule stops them? It must say what to do: "Add Rs 350 more to order."

## 2. Pick the hook

| Rule | Hook | Notes |
| --- | --- | --- |
| Extra charge | `woocommerce_cart_calculate_fees` | Works in both checkouts |
| Automatic discount | A coupon applied by code | Not a negative fee; see step 4 |
| Change an item's price | `woocommerce_before_calculate_totals` | Calculate from the catalogue price each time |
| Quantity limits in classic templates | `woocommerce_quantity_input_args` | Changes the input only |
| Quantity limits in the cart and checkout blocks | `woocommerce_store_api_product_quantity_minimum`, `_maximum`, `_multiple_of` | Blocks ignore the classic filter |
| Refuse adding to the cart | `woocommerce_add_to_cart_validation` | Runs for buttons and links |
| **Final refusal before ordering** | `woocommerce_check_cart_items` | Runs in cart, checkout and the Store API. Always include it |

The first six make the shop pleasant. Only the last one is the rule: a customer can lower the quantity after adding, or open an old cart from last week.

## 3. Fees

```php
add_action( 'woocommerce_cart_calculate_fees', static function ( $cart ) {
	if ( is_admin() && ! wp_doing_ajax() ) {
		return;
	}
	$fragile = 0;
	foreach ( $cart->get_cart() as $item ) {
		if ( has_term( 'glass', 'product_cat', $item['product_id'] ) ) {
			$fragile += $item['quantity'];
		}
	}
	if ( $fragile > 0 ) {
		$cart->add_fee( __( 'Fragile packing', 'acme' ), min( 500, 50 * $fragile ), true, '' );
	}
} );
```

- Fees are rebuilt on every calculation, so adding them here never doubles them. Adding a fee from another hook does.
- The fee's ID comes from its name. Two fees with the same name collide, and only one is kept.
- Decide the taxable flag with the shop's accountant. Most charges for delivery and packing follow the tax of the goods.
- Do not start with `if ( ! is_checkout() ) return;`. That test is false in Store API requests, so the fee disappears in the block checkout.
- Before charging for a payment method, check that the card scheme rules and local law allow it. Some countries forbid card surcharges.

## 4. Discounts: avoid negative fees

A negative fee looks simple, but WooCommerce spreads its tax over the items whatever the taxable flag says, limits it so that the total cannot go below zero, and shows it as a fee in reports and refunds. Use a coupon created in the admin, and let code add or remove it:

```php
add_action( 'woocommerce_before_calculate_totals', static function ( $cart ) {
	static $running = false;
	if ( $running || ( is_admin() && ! wp_doing_ajax() ) ) {
		return;
	}
	$running = true;
	$code    = 'auto-10-items';
	$enough  = $cart->get_cart_contents_count() >= 10;
	if ( $enough && ! $cart->has_discount( $code ) ) {
		$cart->apply_coupon( $code );
	} elseif ( ! $enough && $cart->has_discount( $code ) ) {
		$cart->remove_coupon( $code );
	}
	$running = false;
} );
```

The guard matters, because applying a coupon calculates totals again. Set usage limits on that coupon to "none", and protect the code: customers will find it and type it, so its conditions must also hold when it is typed by hand.

## 5. Changing a price

```php
add_action( 'woocommerce_before_calculate_totals', static function ( $cart ) {
	foreach ( $cart->get_cart() as $item ) {
		$source = wc_get_product( $item['variation_id'] ? $item['variation_id'] : $item['product_id'] );
		if ( $source && $item['quantity'] >= 12 ) {
			$item['data']->set_price( (float) $source->get_price() * 0.9 );
		}
	}
}, 20 );
```

Read the base price from a **fresh** product object. `$item['data']->get_price() * 0.9` applies 10 percent again each time the hook runs, so the price shrinks as the page refreshes. When the quantity falls below 12, a new request loads the normal price by itself.

Show the bulk price on the product page as well. A price that appears only in the cart reads as a mistake.

## 6. The final refusal

```php
add_action( 'woocommerce_check_cart_items', static function () {
	if ( ! WC()->cart || WC()->cart->is_empty() ) {
		return;
	}
	$minimum = 2000;
	$goods   = WC()->cart->get_displayed_subtotal();
	if ( $goods < $minimum ) {
		wc_add_notice(
			sprintf(
				/* translators: 1: minimum, 2: missing amount */
				__( 'The minimum order is %1$s. Please add %2$s more.', 'acme' ),
				wp_strip_all_tags( wc_price( $minimum ) ),
				wp_strip_all_tags( wc_price( $minimum - $goods ) )
			),
			'error'
		);
	}
} );
```

For quantity rules, sum by product ID first when the limit covers all variations together. Then check minimum, maximum and pack size in the same function, and name the product in the message.

## Traps

- A maximum per order does not stop someone placing three orders. If the limit is real, count recent orders for that customer too.
- Minimum quantity 6 with 4 left in stock makes the product impossible to buy. Decide who wins.
- Pack sizes with "sold individually" products contradict each other.
- The pay-for-order page has no cart, so these hooks do not run there.
- Wallet buttons on the product page skip the cart page. The final check still applies; test it.

## Check

Test at one below, exactly at, and one above each limit, with a coupon, with a sale item, as a guest and logged in, in every checkout in use. Refresh the cart five times and confirm that the total does not move.

## Report

Restate each rule in one sentence with its limits, give the results at the boundaries, and mention any combination that blocks a normal purchase. New fees and minimums change what customers pay, so get approval and announce them on the site before switching on.
