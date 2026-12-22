---
name: woocommerce-checkout-fields
description: Adds, changes, removes and validates WooCommerce checkout fields in both the block checkout and the shortcode checkout, and stores them where admin, emails and exports can read them. Use when adding a delivery date, tax number, CNIC or second phone, making a field optional or required, when woocommerce_checkout_fields "does nothing", or when a custom field is not saved to the order. For totals, slots and scripts in the block, use woocommerce-checkout-blocks.
license: MIT
---

# WooCommerce checkout fields

Most failures come from using the wrong API for the checkout in use. `woocommerce_checkout_fields` does nothing in the Checkout block, and the block's field API does nothing in the shortcode form. Neither one warns you.

## 1. Learn the facts first

- Which checkout runs? Look at the checkout page content for `woocommerce/checkout` (block) or `[woocommerce_checkout]` (shortcode). Page builders often add their own third version: read which hooks it fires.
- Who needs the value: the packer, the courier export, the tax office, a customer email? This decides the field's location and storage.
- Is it needed at all? Each required field costs orders. If the value can be asked after payment, suggest that.
- Is it personal data (an identity number, date of birth)? Then agree on how long it is kept, and leave it out of emails and logs.

## 2. Choose the method

| Goal | Block checkout | Shortcode checkout |
| --- | --- | --- |
| Add a field | `woocommerce_register_additional_checkout_field()` | `woocommerce_checkout_fields` filter |
| Phone, company, address line 2: required, optional or hidden | Checkout block settings in the editor | Customizer or the same `woocommerce_checkout_*_field` options |
| Label or required state of a core address field | `woocommerce_get_country_locale` filter | Same filter works for both |
| Validate a new field | `validate_callback`, or `woocommerce_validate_additional_field` | `woocommerce_after_checkout_validation` |
| Validate across several fields | `woocommerce_blocks_validate_location_address_fields` and its siblings | Same as above |

Do not remove country, state or postcode because "we only sell in one city". Tax, shipping zones and card fraud checks read them. Set a default and hide it instead, then test rates.

## 3. Block checkout

```php
add_action( 'woocommerce_init', static function () {
	if ( ! function_exists( 'woocommerce_register_additional_checkout_field' ) ) {
		return;
	}
	woocommerce_register_additional_checkout_field( array(
		'id'                => 'acme/tax-number',
		'label'             => __( 'Tax number', 'acme' ),
		'optionalLabel'     => __( 'Tax number (optional)', 'acme' ),
		'location'          => 'order',
		'type'              => 'text',
		'required'          => false,
		'attributes'        => array( 'maxLength' => 13, 'autocomplete' => 'off' ),
		'sanitize_callback' => static fn( $value ) => preg_replace( '/[^0-9]/', '', (string) $value ),
		'validate_callback' => static function ( $value ) {
			if ( '' !== $value && ! preg_match( '/^[0-9]{7,13}$/', $value ) ) {
				return new WP_Error( 'acme_tax_number', __( 'Enter 7 to 13 digits.', 'acme' ) );
			}
		},
	) );
} );
```

Pick the location with care, because it also decides storage:

| Location | Shown | Saved to |
| --- | --- | --- |
| `contact` | Once, under the email | Order and customer account |
| `address` | Twice: in shipping **and** billing | Order and account, once per address |
| `order` | Once, near the order notes | Order only |

- Types are `text`, `select`, `checkbox` and `date`. `date` arrived in 11.2, so check the store's version before using it.
- `required` and `hidden` also accept a JSON Schema condition, for example to require a field only for one country. Check the current schema format in the WooCommerce developer docs. Patterns run in both JavaScript and PHP, so write `[0-9]` instead of `\d` and avoid inline flags.
- Register on `woocommerce_init`. Earlier calls give a warning and no field.

## 4. Shortcode checkout

```php
add_filter( 'woocommerce_checkout_fields', static function ( $fields ) {
	$fields['order']['acme_tax_number'] = array(
		'type'     => 'text',
		'label'    => __( 'Tax number', 'acme' ),
		'required' => false,
		'priority' => 5,
	);
	return $fields;
} );

add_action( 'woocommerce_after_checkout_validation', static function ( $data, $errors ) {
	$digits = preg_replace( '/[^0-9]/', '', $data['acme_tax_number'] ?? '' );
	if ( '' !== $digits && ( strlen( $digits ) < 7 || strlen( $digits ) > 13 ) ) {
		$errors->add( 'validation', __( 'Enter 7 to 13 digits.', 'acme' ), array( 'id' => 'acme_tax_number' ) );
	}
}, 10, 2 );

add_action( 'woocommerce_checkout_create_order', static function ( $order, $data ) {
	if ( ! empty( $data['acme_tax_number'] ) ) {
		$order->update_meta_data( '_acme_tax_number', preg_replace( '/[^0-9]/', '', $data['acme_tax_number'] ) );
	}
}, 10, 2 );
```

Do not call `$order->save()` in `woocommerce_checkout_create_order`. WooCommerce saves right after it.

## 5. One value, one key

The block stores the field as `_wc_other/acme/tax-number` (contact and order fields) or under `_wc_billing/` and `_wc_shipping/` for address fields. Your exports expect `_acme_tax_number`. Copy it once on save, so everything downstream reads a single key:

```php
add_action( 'woocommerce_set_additional_field_value', static function ( $key, $value, $group, $wc_object ) {
	if ( 'acme/tax-number' === $key ) {
		$wc_object->update_meta_data( '_acme_tax_number', $value );
	}
}, 10, 4 );
```

Block fields already appear in the admin order screen, emails and the thank-you page. For the shortcode version you must print them yourself, with `esc_html()`, or you get the value twice in one checkout and never in the other.

## Traps

- Validation in JavaScript or an HTML `pattern` only helps honest users. The server callback is the rule.
- The location hook for order fields is `woocommerce_blocks_validate_location_order_fields`, although one docs page lists the name as `other`. Test that yours fires.
- The address location hook runs twice, once per address. Read the `$group` argument before adding an error.
- A checkbox value is `"1"`, `"0"` or empty. Do not compare it with `true`.
- Changing the locale filter for one country leaves the others alone. Loop over the countries the store sells to.
- Phone rules that accept only `03xx` reject people who type `+92 3xx`. Normalise first, validate second.
- Express buttons (wallet payments) can skip fields. Check what a wallet order stores, and do not rely on the field being there.

## Prove it

Place four orders: guest and logged in, on each checkout in use. For each, check the value in the order screen, the customer email, the REST response and the export file. Then submit an invalid value, and an empty required value, straight to the endpoint, and confirm the order is refused.

## Report

List the fields with location, storage key, required rule and which checkouts were tested. Name any plugin that builds its own checkout form. Get approval before removing a field from a live store, because couriers and accounting may depend on it.
