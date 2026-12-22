---
name: woocommerce-shipping-method
description: Builds custom WooCommerce shipping rates by zone, weight, order value or city, including live courier prices with a safe fallback. Use when flat rate is not enough, when a city needs its own price, when the checkout says "No shipping options were found", when rates do not change after editing code, or when the wrong zone is used. For booking parcels, labels and tracking, use a courier integration skill.
license: MIT
---

# WooCommerce shipping method

Two things surprise people here. Shipping zones cannot match a city. And calculated rates are cached in the customer's session, so correct code can keep showing yesterday's price.

## 1. Learn the facts first

- The real price table: by weight slab, volumetric weight, order value, region or city, with one worked example per rule from the owner.
- Do all products have weights? A weight-based method with empty weights charges the lowest slab for a washing machine. Export ID, name and weight, and count the blanks. Variations use the parent's weight when their own is empty.
- The store's weight unit (`wp option get woocommerce_weight_unit`), and whether the price list already contains tax.
- What should happen when no rule matches: a fallback price, "we will call you", or no delivery at all?

## 2. Try settings before code

| Need | Solution without code |
| --- | --- |
| Price per item or a percentage | Flat rate cost formula: `[qty]`, `[cost]`, `[fee percent="10" min_fee="4"]` |
| Bulky products cost more | Shipping classes with a cost per class |
| Free above an amount | Free shipping method with a minimum |
| Price by state or postcode | Zones; a postcode can use ranges and `*` |
| Weight slabs, city prices, courier API | A custom method |

Zones are checked from top to bottom and the **first match wins**. Put narrow zones above wide ones. The last zone, for places not covered by the others, has no methods until you add one.

## 3. The method

```php
add_filter( 'woocommerce_shipping_methods', static function ( $methods ) {
	$methods['acme_slab'] = 'Acme_Slab_Shipping';
	return $methods;
} );

add_action( 'woocommerce_shipping_init', static function () {
	class Acme_Slab_Shipping extends WC_Shipping_Method {

		public function __construct( $instance_id = 0 ) {
			parent::__construct( $instance_id );
			$this->id                   = 'acme_slab';
			$this->method_title         = 'Weight and city rates';
			$this->supports             = array( 'shipping-zones', 'instance-settings', 'instance-settings-modal' );
			$this->instance_form_fields = array(
				'title'  => array( 'title' => 'Title', 'type' => 'text', 'default' => 'Courier delivery' ),
				'base'   => array( 'title' => 'First kg', 'type' => 'price', 'default' => '200' ),
				'extra'  => array( 'title' => 'Each extra kg', 'type' => 'price', 'default' => '80' ),
				'cities' => array( 'title' => 'Metro cities, one per line', 'type' => 'textarea', 'default' => '' ),
				'metro'  => array( 'title' => 'First kg in metro cities', 'type' => 'price', 'default' => '150' ),
			);
			$this->title                = $this->get_option( 'title' );
		}

		public function calculate_shipping( $package = array() ) {
			$kg = 0.0;
			foreach ( $package['contents'] as $item ) {
				if ( $item['data']->needs_shipping() ) {
					$kg += (float) wc_get_weight( (float) $item['data']->get_weight(), 'kg' ) * $item['quantity'];
				}
			}
			$city   = $this->normalise( $package['destination']['city'] ?? '' );
			$metros = array_map( array( $this, 'normalise' ), explode( "\n", $this->get_option( 'cities' ) ) );
			$first  = '' !== $city && in_array( $city, $metros, true ) ? $this->get_option( 'metro' ) : $this->get_option( 'base' );
			$cost   = (float) $first + max( 0, (int) ceil( $kg ) - 1 ) * (float) $this->get_option( 'extra' );

			$this->add_rate( array(
				'id'      => $this->get_rate_id(),
				'label'   => $this->title,
				'cost'    => $cost,
				'package' => $package,
			) );
		}

		private function normalise( $city ) {
			return preg_replace( '/[^a-z]/', '', strtolower( remove_accents( (string) $city ) ) );
		}
	}
} );
```

- The array key in `woocommerce_shipping_methods` must equal `$this->id`, or saved instances vanish.
- An empty label makes WooCommerce drop the rate without a message.
- `cost` is without tax. WooCommerce adds the tax.
- To return several choices (standard, express), call `add_rate()` more than once with `get_rate_id( 'express' )` and so on.
- The `normalise()` above removes every non-Latin letter. If customers type city names in Urdu or Arabic, compare with a list that contains those spellings.

## 4. City rules

Customers type `Karachi`, `karachi `, `KHI` and `Karachi South`. Free text cannot carry a price reliably. In order of preference:

1. Offer a list of cities the courier serves, instead of a text box.
2. Match free text after normalising it, with a small alias table.
3. Always define the price for "unknown city", and log what was typed so the alias table can grow.

If the city field comes after the shipping choice, the first price shown is the unknown-city price. Say "calculated after you enter your city" near it.

## 5. Live courier prices

The rate runs while a customer waits, and an outage at the courier must not close the store:

- Use a timeout of 3 to 5 seconds, and cache the answer in a transient keyed by city, weight slab and value.
- On an error, use the table price. Log the failure once, not on every page view.
- Never call the API when the city is empty.

## 6. When the price does not change

Rates are stored in the session against a hash of the package: contents, destination and totals. If your rule uses anything else, such as the hour, the customer's role or a remote price version, add that value to the package with `woocommerce_cart_shipping_packages`, so the hash changes with it.

While developing, turn on shipping debug mode in WooCommerce > Settings > Shipping. After a price change in code, clear every customer's cached rates:

```bash
wp eval "WC_Cache_Helper::get_transient_version( 'shipping', true );"
```

## "No shipping options were found"

Check in this order:

1. Which zone matches the address? Debug mode prints it.
2. Does that zone have an enabled method?
3. Is the country in the store's shipping locations?
4. Does the method return from `calculate_shipping()` early, or does `is_available()` return false?
5. Is the label empty?
6. Does a plugin remove rates through `woocommerce_package_rates`?

## Report

Hand back a table of test addresses and carts with the expected and actual price, the fallback behaviour, products without weight, and city names that did not match. Changing live rates needs approval, since open carts reprice at once.
