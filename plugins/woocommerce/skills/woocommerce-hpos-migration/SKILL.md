---
name: woocommerce-hpos-migration
description: Moves a WooCommerce store and its custom code from post-based orders to High-Performance Order Storage (HPOS) order tables, with an audit, a sync, a verified switch and a way back. Use when enabling HPOS, when an order meta query returns nothing after the switch, when custom order columns or meta boxes disappear, when "orders pending sync" blocks the setting, or when code still uses get_post_meta or WP_Query on shop_order.
license: MIT
---

# WooCommerce HPOS migration

The data copy is the easy part, because WooCommerce does it. What breaks is custom code that reads `wp_postmeta` directly: it raises no error, it just returns empty values or writes to a row nobody reads.

## 1. Learn the facts first

```bash
wp wc hpos status
wp wc hpos compatibility-info --include-inactive
wp db prefix
```

- **Which store is authoritative now**, and whether compatibility mode (sync of both stores) is on. New stores have used HPOS by default since WooCommerce 8.2, so the migration may be partly done already.
- Number of orders and size of `postmeta`. This decides how long the sync takes and whether it needs a quiet period.
- Free disk space. During the migration every order exists twice.
- Outside readers: BI tools, accounting exports, courier scripts and SQL reports that query `wp_posts` directly. A code search will not find these, so ask the owner.

## 2. Audit the code

Search the theme, custom plugins and `mu-plugins`:

```bash
grep -rnE "shop_order|get_post_meta|update_post_meta|add_post_meta|delete_post_meta|get_post_type|get_post_status|wp_insert_post|wp_update_post|wp_delete_post|WP_Query|get_posts|->posts|->postmeta|save_post" \
  --include=*.php wp-content/themes/my-child wp-content/plugins/my-plugin wp-content/mu-plugins
```

Many hits concern products and pages, which stay posts. Classify each hit; only orders and refunds move.

| Old code | Replace with |
| --- | --- |
| `get_post( $order_id )` | `wc_get_order( $order_id )`, then check for `false` |
| `get_post_meta( $order_id, 'x', true )` | `$order->get_meta( 'x' )` |
| `update_post_meta( ... )` several times | `$order->update_meta_data()` several times, then one `$order->save()` |
| `get_post_meta( $id, '_billing_phone', true )` | `$order->get_billing_phone()`; core fields are columns now, not meta |
| `get_post_type( $id ) === 'shop_order'` | `OrderUtil::get_order_type( $id )` |
| `WP_Query` with `post_type => shop_order` | `wc_get_orders()` |
| `save_post_shop_order` | `woocommerce_new_order`, `woocommerce_update_order` or a status hook |
| `manage_edit-shop_order_columns` | `manage_woocommerce_page_wc-orders_columns` (keep the old one too while both modes are supported) |
| `add_meta_box( ..., 'shop_order' )` | Screen from `wc_get_page_screen_id( 'shop-order' )` |

A meta box callback receives a `WP_Post` in the old mode and an order in the new one:

```php
function acme_render_box( $post_or_order ) {
	$order = $post_or_order instanceof WP_Post ? wc_get_order( $post_or_order->ID ) : $post_or_order;
	if ( ! $order ) {
		return;
	}
	echo esc_html( $order->get_meta( '_acme_tracking' ) );
}
```

## 3. Fix the queries

`meta_query`, `field_query` and `date_query` in `wc_get_orders()` work **only when HPOS is the active storage**. With post storage they are ignored, which can return every order instead of a few.

```php
$orders = wc_get_orders( array(
	'limit'      => 50,
	'status'     => array( 'processing' ),
	'meta_query' => array(
		array( 'key' => '_acme_synced', 'compare' => 'NOT EXISTS' ),
	),
) );
```

- Always set `limit`. The default is the site's posts-per-page value.
- Direct SQL must switch tables. Status, total, currency, customer, billing email, payment method and dates are in `wc_orders`; names and phones in `wc_order_addresses`; paid date and created-via in `wc_order_operational_data`; custom keys in `wc_orders_meta`. Dates are GMT. Refunds share `wc_orders` with `type = 'shop_order_refund'`, so filter by type.
- Prefer `OrderUtil::custom_orders_table_usage_is_enabled()` over reading the option when code must support both.

## 4. Migrate in this order

Rehearse all of it on a staging copy first, with outgoing email and payment gateways disabled there.

1. Back up the database and test a restore.
2. Deploy the fixed code while the store still uses post storage. It must work in both modes.
3. Turn on compatibility mode: `wp wc hpos compatibility-mode enable`.
4. Copy the orders: `wp wc hpos sync --batch-size=500`. It can be stopped and run again.
5. Check: `wp wc hpos count_unmigrated` must be 0, then `wp wc hpos verify_data --verbose`.
6. Switch: `wp wc hpos enable`. It refuses while orders are pending or a plugin is marked incompatible. Read the reason; do not reach for `--ignore-plugin-compatibility`.
7. Leave compatibility mode on for a settled period, such as two weeks with a month end in it. This is the way back: `wp wc hpos disable` returns to posts with current data.
8. Turn compatibility mode off. Every order save gets faster, because it stops writing twice.

## 5. When data differs

```bash
wp wc hpos diff 1234
wp wc hpos backfill 1234 --from=posts --to=hpos --meta_keys=_acme_tracking
```

A difference in one custom key across many orders means one plugin still writes post meta. Fix that code first, then backfill. The opposite order lets the difference return.

## Traps

- **Old order IDs still exist as posts.** With sync off, WooCommerce keeps a `shop_order_placehold` post per order to reserve the ID. Never clean these up as junk.
- `wp wc hpos cleanup all` deletes the old post meta for good and removes the easy way back. It is optional. Free disk space is the only gain.
- Code tested with compatibility mode on proves nothing, because old `get_post_meta` calls still find data. Test with it **off**.
- `$order->save()` inside `woocommerce_update_order` calls itself forever. Use a guard, or a status hook.
- Two order objects for the same ID in one request overwrite each other's meta. Pass the object along.
- `wp wc cot migrate` in old guides no longer works. Use `wp wc hpos sync`.

## Report

Give the order count, the hits found and fixed per file, the `verify_data` result, the outside tools that still read the old tables, and the date when compatibility mode can go off. Ask for approval before the switch on production, and separately before any `cleanup`.
