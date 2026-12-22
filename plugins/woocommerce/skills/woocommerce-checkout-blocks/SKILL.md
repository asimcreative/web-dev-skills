---
name: woocommerce-checkout-blocks
description: Extends the WooCommerce Cart and Checkout blocks with the server hooks, Store API data, checkout filters and slots they really support, and moves old shortcode-checkout code across. Use when hooks such as woocommerce_checkout_process or woocommerce_review_order_before_submit stop working after switching to blocks, when a cart fee or custom data must show in the block, or when deciding between block and shortcode checkout. For input fields only, use woocommerce-checkout-fields.
license: MIT
---

# WooCommerce checkout blocks

The Checkout block is a React app that talks to the Store API. PHP templates and most `woocommerce_checkout_*` hooks never run, and nothing reports it. Start by finding which old hooks the store depends on.

## 1. Take an inventory

```bash
wp post get "$(wp option get woocommerce_checkout_page_id)" --field=post_content | grep -oE "wp:woocommerce/checkout |\[woocommerce_checkout" | sort -u
grep -rnE "woocommerce_(checkout|review_order|before_checkout|after_checkout|after_order_notes|gateway_icon|form_field)" --include=*.php wp-content/themes/my-child wp-content/plugins/my-plugin
```

Then sort each hit with this table:

| Old hook | In the block | Move it to |
| --- | --- | --- |
| `woocommerce_checkout_process`, `woocommerce_after_checkout_validation` | Does not run | `woocommerce_store_api_checkout_update_order_from_request` and throw `RouteException` |
| `woocommerce_checkout_create_order`, `woocommerce_checkout_update_order_meta` | Does not run | Same hook; set data on `$order` |
| `woocommerce_checkout_order_processed` | Does not run | `woocommerce_store_api_checkout_order_processed` |
| `woocommerce_before_checkout_form`, `woocommerce_review_order_*` and other position hooks | Does not run | A block placed in the editor, or a slot |
| `woocommerce_cart_item_name` | Does not run | `itemName` checkout filter |
| `woocommerce_cart_calculate_fees`, `woocommerce_before_calculate_totals`, `woocommerce_package_rates` | Runs | Keep, but read step 3 |
| `woocommerce_check_cart_items`, `woocommerce_add_to_cart_validation` | Runs | Keep |
| `woocommerce_available_payment_gateways` | Removing a gateway works | Keep |
| `woocommerce_get_country_locale`, `woocommerce_states` | Runs | Keep |

If many position hooks or a checkout plugin have no block equivalent, staying on the shortcode checkout is a valid result. Say so, with the list, instead of forcing the move.

## 2. Server rules first

Any rule about money or eligibility belongs on the server. This one runs when the customer places the order:

```php
use Automattic\WooCommerce\StoreApi\Exceptions\RouteException;

add_action( 'woocommerce_store_api_checkout_update_order_from_request', function ( $order, $request ) {
	$heavy = 0.0;
	foreach ( $order->get_items() as $item ) {
		$product = $item->get_product();
		$heavy  += $product ? (float) $product->get_weight() * $item->get_quantity() : 0;
	}
	if ( $heavy > 100 && 'PK' !== $order->get_shipping_country() ) {
		throw new RouteException( 'acme_too_heavy', __( 'Orders above 100 kg ship inside Pakistan only.', 'acme' ), 400 );
	}
}, 10, 2 );
```

- The message is shown as plain text. Leave HTML out.
- WooCommerce saves the order after this hook. Do not call `save()` yourself.
- `order_processed` means "the order exists", not "it is paid". For paid work use `woocommerce_payment_complete` or a status hook.
- Recent versions create the order only when the customer presses Place order. Code that looks for a draft order while the customer types will find none.

## 3. Totals that behave in one checkout only

`is_checkout()` is **false** in Store API requests. A fee callback that starts with `if ( ! is_checkout() ) return;` therefore charges the fee in the shortcode checkout and silently drops it in the block. Remove that guard and decide from cart contents and session data instead.

Current versions recalculate totals when the shopper changes the payment method, so a fee that reads `WC()->session->get( 'chosen_payment_method' )` updates by itself. On an older store, test this before adding custom JavaScript.

## 4. Send data to the block and back

```php
use Automattic\WooCommerce\StoreApi\Schemas\V1\CartSchema;

add_action( 'woocommerce_blocks_loaded', function () {
	woocommerce_store_api_register_endpoint_data( array(
		'endpoint'        => CartSchema::IDENTIFIER,
		'namespace'       => 'acme-gift',
		'data_callback'   => fn() => array( 'wrap' => WC()->session && 'yes' === WC()->session->get( 'acme_wrap' ) ),
		'schema_callback' => fn() => array(
			'wrap' => array( 'type' => 'boolean', 'context' => array( 'view', 'edit' ), 'readonly' => true ),
		),
		'schema_type'     => ARRAY_A,
	) );
	woocommerce_store_api_register_update_callback( array(
		'namespace' => 'acme-gift',
		'callback'  => fn( $data ) => WC()->session->set( 'acme_wrap', empty( $data['wrap'] ) ? 'no' : 'yes' ),
	) );
} );
```

```js
const { extensionCartUpdate, registerCheckoutFilters } = window.wc.blocksCheckout;

export const setWrap = ( wrap ) =>
	extensionCartUpdate( { namespace: 'acme-gift', data: { wrap: Boolean( wrap ) } } );

registerCheckoutFilters( 'acme-gift', {
	itemName: ( name, extensions, args ) =>
		args?.cartItem?.item_data?.length ? `${ name } *` : name,
} );
```

The update callback runs, the cart is recalculated and the block redraws. Do not store totals in your own React state. Each namespace holds one callback, so a second registration replaces the first.

## 5. Pick the smallest front-end tool

| Need | Tool |
| --- | --- |
| Static text, trust badge, delivery promise | A normal block in the editor; no code |
| Change a label, price format or button text | `registerCheckoutFilters` |
| Hide one gateway in the browser by cart state | `registerPaymentMethodExtensionCallbacks`, plus the PHP filter as the real rule |
| Show a line in the order summary | `ExperimentalOrderMeta` slot through `registerPlugin` with scope `woocommerce-checkout` |
| A full custom area with inputs | An inner block, registered through `IntegrationInterface` |

Slots that start with `Experimental` can change between releases. Pin a test to each one and recheck after every WooCommerce update. Build with `@wordpress/scripts` and `@woocommerce/dependency-extraction-webpack-plugin`, so that `wc.*` packages come from the store and are not bundled a second time.

## Traps

- CSS written for `.woocommerce-checkout-review-order-table` matches nothing. Style your own class names, not the generated `wc-block-*` ones, which can change.
- Changing the DOM with jQuery works until React redraws and removes it.
- Store API amounts are strings in minor units: `"1999"` is 19.99 when `currency_minor_unit` is 2.
- A full-page cache or CDN that caches `/wp-json/wc/store/` mixes customers' carts. Exclude it.
- Rate limiting behind a proxy counts all visitors as one IP unless proxy support is configured.

## Report

Give the hook inventory with a decision for each line, what could not be moved, the versions tested, and proof from real test orders with each payment method. Switching the live checkout page needs approval, and keep the old page as a draft so the change can be reversed in one minute.
