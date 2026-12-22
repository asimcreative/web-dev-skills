---
name: woocommerce-variable-products
description: Sets up, fixes and speeds up WooCommerce variable products, including attributes, variations, swatches, price ranges and dynamic prices. Use when "Sorry, no products matched your selection" or "Please select some product options" appears, when variations are missing from the dropdown, the price range is wrong or old, sold-out sizes are not greyed out, or a product with many variations is slow to load or save. For extra information fields, use woocommerce-product-data-tabs.
license: MIT
---

# WooCommerce variable products

Every variation is a full product in the database. Most problems come from too many of them, from variations that do not match the parent's attributes, or from the price cache that nobody thinks about.

## 1. Learn the facts first

- How many variations does the product have now, and how many combinations really exist in stock? 8 colours x 7 sizes x 3 lengths is 168 rows, but the shop may own 40.
- Which attributes change price, stock or SKU? Only those need variations.
- Are attributes global (`pa_size`, shared) or custom text on one product? Filters and swatches need global ones.
- Does anything change prices at run time: a role price, currency or discount plugin?

## 2. Model it before creating rows

| Case | Use |
| --- | --- |
| Option changes price, stock, SKU or image | Attribute "used for variations" |
| Option is only a note to the packer (engraving text, gift message) | An input field saved to the cart item, not a variation |
| Options are independent add-ons, each with its own price | An add-ons approach; variations would multiply |
| A colour is really a separate item with its own page and search demand | Separate simple products, linked to each other |
| Hundreds of combinations with one price | One "Any" variation, plus stock rules only where needed |

Create only the combinations that exist. "Generate all variations" stops at 50 per click in the admin, and it makes many rows nobody can ship.

## 3. Fix "missing" or "no match" problems

Check in this order:

1. The variation has a **price**. A variation without one is not shown and cannot be bought.
2. The variation is enabled, and it is not hidden by "Hide out of stock items from the catalog".
3. The attribute on the parent has "Used for variations" on, and the value is still in the parent's list. Renaming a term changes its slug in some workflows; the variation keeps the old slug in `attribute_pa_size` and no longer matches.
4. An "Any" variation above a specific one wins, because the first match by menu order is used. Drag specific rows above the "Any" rows.
5. Custom attributes are compared as exact text. `Red ` with a space is not `Red`.
6. The theme or swatches plugin fires the form events. Switch to a default theme on staging to find out.

Data checks from the command line:

```bash
wp wc product_variation list 1234 --user=1 --per_page=100 --fields=id,sku,price,stock_status,status
wp wc tool run delete_orphaned_variations --user=1
wp wc tool run regenerate_product_lookup_tables --user=1
```

`delete_orphaned_variations` deletes data. Take a backup, and run it only when orphans are the proven cause.

## 4. Why sold-out sizes are not greyed out

Up to 30 variations, WooCommerce prints all of them into the page and the browser can disable impossible choices. Above 30, it asks the server after every choice is made, so nothing can be greyed out in advance.

```php
add_filter( 'woocommerce_ajax_variation_threshold', static function ( $threshold, $product ) {
	return count( $product->get_children() ) <= 80 ? 80 : $threshold;
}, 10, 2 );
```

Raising the limit makes the page heavier. Measure the HTML size and the server time before and after, and do not set it to a huge number for the whole shop.

## 5. Prices

- The parent has no price of its own. The range is built from its variations and cached in the transient `wc_var_prices_{id}`.
- After changing variation prices in code, save the variation object, then call `WC_Product_Variable::sync( $parent_id )`. Never write `_price` meta by hand: the lookup table used for sorting and filters stays wrong.
- To change prices at run time, two groups of filters are needed: one for the range, one for the chosen variation. Missing one of them gives a range that does not match the price in the cart.

```php
function acme_wholesale_factor() {
	return current_user_can( 'acme_wholesale' ) ? 0.8 : 1.0;
}

function acme_wholesale_price( $price ) {
	return '' === $price ? $price : (float) $price * acme_wholesale_factor();
}

add_filter( 'woocommerce_variation_prices_price', 'acme_wholesale_price' );
add_filter( 'woocommerce_variation_prices_regular_price', 'acme_wholesale_price' );
add_filter( 'woocommerce_product_variation_get_price', 'acme_wholesale_price' );
add_filter( 'woocommerce_product_variation_get_regular_price', 'acme_wholesale_price' );

add_filter( 'woocommerce_get_variation_prices_hash', static function ( $hash ) {
	$hash[] = acme_wholesale_factor();
	return $hash;
} );
```

The hash filter is the part people forget. Without it, the first visitor's range is cached and shown to everybody: guests see wholesale prices. Add only the value that changes the price. A user ID or the time in the hash creates a new cache row for every visitor and fills the options table. If sale prices exist, add the two matching sale filters as well.

## 6. Swatches

- Drive swatches from the real `<select>` elements. Set the value, then trigger `change`. The core script then does matching, price, image and stock.
- Store the colour as term meta on the global attribute, not per product.
- Make each swatch a button or radio with a text label, a visible focus state and a disabled state that is more than a colour change.
- Recent WooCommerce versions are adding their own visual attributes. Check whether the store's version already includes them before adding a plugin.

## 7. Speed

| Symptom | Cause | Fix |
| --- | --- | --- |
| Product page slow only for big products | All variations printed into the page | Lower the threshold for that product, smaller variation images |
| Shop page slow | Price ranges rebuilt on each view | Look for a price hash that changes on every request |
| Save in admin times out | Many rows posted at once | Edit through REST batch or CSV instead |
| "Some settings are lost" after saving | PHP `max_input_vars` limit reached | Raise it, or save fewer rows at a time |

## Check

Test one product each with 1, 25 and 60 variations: choose every option on a phone, buy the last item of a size, confirm that this size becomes unavailable, and compare the range on the shop page with the cart price as a guest and as a special-price user.

## Report

Give the count of variations before and after, the cause of the original problem, and any variation without price or SKU. Deleting variations is permanent and removes their stock numbers, so list the IDs and get approval first.
