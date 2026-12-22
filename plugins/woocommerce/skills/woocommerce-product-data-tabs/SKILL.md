---
name: woocommerce-product-data-tabs
description: Adds extra product fields, admin product data tabs and storefront tabs to WooCommerce, with the right storage for products and variations. Use when adding a field such as material, warranty, lead time or size chart, when a custom field does not save or saves only for simple products, when woocommerce_process_product_meta code misbehaves, or when deciding between product meta, an attribute and a taxonomy. For options the customer selects, use woocommerce-variable-products.
license: MIT
---

# WooCommerce product data and tabs

The field is easy to add. The cost comes later, when someone wants to filter by it, import it, or show it per variation, and it was stored as free text in the wrong place. Decide the storage first.

## 1. Check core first

Do not add a field WooCommerce already has. Current versions include GTIN/UPC/EAN/ISBN, MPN (since 11.4), brands (`product_brand` taxonomy), weight, dimensions, low stock amount and purchase note. Structured data and feeds read the core fields, not yours.

## 2. Choose the storage

| The value is | Store it as | Why |
| --- | --- | --- |
| Something shoppers filter by (material, fit) | Global attribute (`pa_material`) | Works with filters and can have archive pages |
| Something shoppers choose, with its own price or stock | Attribute used for variations | Only variations hold a price and stock |
| A group with its own page (designer, collection) | Custom taxonomy | URLs and counts |
| One fact to display or export (warranty, lead time) | Product meta | Simple and quick |
| Private data (supplier, purchase price) | Product meta starting with `_` | Hidden from the custom fields box; check separately what your API and feeds expose |
| The same long text for many products (size chart, returns) | One page or term linked by ID | Edit once |
| Many rows per product (serial numbers, price history) | Custom table | Meta becomes slow and hard to query |

Meta queries on a large catalogue are slow. If "show all products where..." is a real need, use a taxonomy.

## 3. Add the field and save it

```php
add_filter( 'woocommerce_product_data_tabs', static function ( $tabs ) {
	$tabs['acme_care'] = array(
		'label'    => __( 'Care and warranty', 'acme' ),
		'target'   => 'acme_care_data',
		'class'    => array( 'show_if_simple', 'show_if_variable' ),
		'priority' => 65,
	);
	return $tabs;
} );

add_action( 'woocommerce_product_data_panels', static function () {
	echo '<div id="acme_care_data" class="panel woocommerce_options_panel hidden">';
	woocommerce_wp_text_input( array(
		'id'                => '_acme_warranty_months',
		'label'             => __( 'Warranty (months)', 'acme' ),
		'type'              => 'number',
		'custom_attributes' => array( 'min' => '0', 'max' => '120', 'step' => '1' ),
	) );
	echo '</div>';
} );

add_action( 'woocommerce_admin_process_product_object', static function ( $product ) {
	// WooCommerce checked the nonce and the user's rights before this hook.
	if ( ! isset( $_POST['_acme_warranty_months'] ) ) {
		return;
	}
	$months = wc_clean( wp_unslash( $_POST['_acme_warranty_months'] ) );
	if ( '' === $months ) {
		$product->delete_meta_data( '_acme_warranty_months' );
		return;
	}
	$product->update_meta_data( '_acme_warranty_months', min( 120, absint( $months ) ) );
} );
```

- The panel `id` must equal the tab's `target`, or the tab opens empty.
- Use `woocommerce_admin_process_product_object`. It hands you the product object, and WooCommerce saves it afterwards. The older `woocommerce_process_product_meta` gives only an ID and pushes people towards `update_post_meta()` beside an object save.
- For a single field, hook an existing tab instead of adding one: `woocommerce_product_options_general_product_data`, `woocommerce_product_options_inventory_product_data` or `woocommerce_product_options_shipping`.
- A checkbox sends nothing when it is off. For checkboxes save `isset( $_POST[...] ) ? 'yes' : 'no'`, without the early return above.
- `show_if_simple` hides the tab for other types. Forgetting `show_if_variable` is the usual reason for "the tab is missing".

## 4. Variation fields

Variations are saved by AJAX in a list, so field names carry an index:

```php
add_action( 'woocommerce_variation_options_dimensions', static function ( $loop, $variation_data, $variation ) {
	$object = wc_get_product( $variation->ID );
	woocommerce_wp_text_input( array(
		'id'            => "acme_lead_days_{$loop}",
		'name'          => "acme_lead_days[{$loop}]",
		'label'         => __( 'Lead time (days)', 'acme' ),
		'value'         => $object ? $object->get_meta( '_acme_lead_days' ) : '',
		'wrapper_class' => 'form-row form-row-full',
	) );
}, 10, 3 );

add_action( 'woocommerce_admin_process_variation_object', static function ( $variation, $i ) {
	if ( isset( $_POST['acme_lead_days'][ $i ] ) ) {
		$variation->update_meta_data( '_acme_lead_days', wc_clean( wp_unslash( $_POST['acme_lead_days'][ $i ] ) ) );
	}
}, 10, 2 );
```

Custom meta is **not** inherited. When a variation's own value is empty, read it from `wc_get_product( $variation->get_parent_id() )`. To change the value on the page when a shopper picks an option, add it to `woocommerce_available_variation` and listen for the `found_variation` event.

## 5. Show it on the storefront

```php
add_filter( 'woocommerce_product_tabs', static function ( $tabs ) {
	global $product;
	$months = $product instanceof WC_Product ? absint( $product->get_meta( '_acme_warranty_months' ) ) : 0;
	if ( $months ) {
		$tabs['acme_warranty'] = array(
			'title'    => __( 'Warranty', 'acme' ),
			'priority' => 25,
			'callback' => static function () use ( $months ) {
				/* translators: %d: number of months */
				echo '<p>' . esc_html( sprintf( _n( '%d month warranty.', '%d months warranty.', $months, 'acme' ), $months ) ) . '</p>';
			},
		);
	}
	return $tabs;
} );
```

Return no tab when there is no value. An empty tab looks broken. In a block theme the tab needs a product details block in the live template, so check there. Put facts that decide a purchase, such as lead time, near the price instead of inside a tab.

## 6. Make it reachable everywhere

A field that exists only on the edit screen gets lost. Decide for each of these:

- CSV import and export. A `Meta: _acme_warranty_months` column works without code.
- The REST API, through the `meta_data` array.
- Duplicate product, quick edit and site search.
- The order line. Copy the value at the time of sale if it is a promise, such as a warranty period, because the product may change next month.

## Report

List each field with key, type, storage choice and reason, where it is shown, and what happens when it is empty. Test with a simple product, a variation, a CSV round trip and a user without product rights. Ask before a bulk update that fills the field on existing products.
