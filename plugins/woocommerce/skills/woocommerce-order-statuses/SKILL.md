---
name: woocommerce-order-statuses
description: Adds and repairs custom WooCommerce order statuses with safe transitions, bulk actions, stock behaviour, reports and emails, under HPOS and the old storage. Use when adding statuses such as Packed, Shipped or Awaiting confirmation, when orders vanish from the list or fall back to Pending, when a status email never sends, or when stock is wrong after a status change. For editing how emails look, use woocommerce-email-customization.
license: MIT
---

# WooCommerce order statuses

A custom status looks like a label, but stock, emails, reports and downloads all react to status names. A new name that none of them know creates paid orders that hold no stock, send no email and count strangely in reports.

## 1. Ask if it should be a status

| Situation | Better choice |
| --- | --- |
| A step staff must see and filter by, one at a time | Custom status |
| A fact that can be true together with others (gift wrap, printed) | Order meta plus a column or filter |
| Parcel progress reported by a courier | Meta or a fulfilment record; one "Shipped" status at most |
| Waiting for money | Core `pending` or `on-hold`; they already handle stock and cancellation |

Three custom statuses are usually enough. Draw the allowed moves before coding, for example `processing > packed > shipped > completed`, and `shipped > returned`.

## 2. Register it

```php
add_filter( 'woocommerce_register_shop_order_post_statuses', static function ( $statuses ) {
	$statuses['wc-packed'] = array(
		'label'                     => _x( 'Packed', 'Order status', 'acme' ),
		'public'                    => false,
		'exclude_from_search'       => false,
		'show_in_admin_all_list'    => true,
		'show_in_admin_status_list' => true,
		/* translators: %s: number of orders */
		'label_count'               => _n_noop( 'Packed <span class="count">(%s)</span>', 'Packed <span class="count">(%s)</span>', 'acme' ),
	);
	return $statuses;
} );

add_filter( 'wc_order_statuses', static function ( $statuses ) {
	$out = array();
	foreach ( $statuses as $key => $label ) {
		$out[ $key ] = $label;
		if ( 'wc-processing' === $key ) {
			$out['wc-packed'] = _x( 'Packed', 'Order status', 'acme' );
		}
	}
	return $out;
} );
```

- The key including `wc-` must be **20 characters or fewer**, because the column is `varchar(20)`. `wc-awaiting-confirmation` is 24, so it gets cut or refused, and those orders disappear from every filter.
- Use the name **with** `wc-` when registering, and **without** it in `$order->update_status( 'packed' )` and `has_status( 'packed' )`.
- An unregistered name does not raise an error: `set_status()` quietly saves `pending`. That is the usual cause of "my order went back to pending".
- Put this in a plugin, not in the theme. When the theme changes, the status disappears and so do its orders from the list.

## 3. Stock, payment and reports

| Question | Core behaviour | What to do |
| --- | --- | --- |
| When is stock reduced? | On payment complete, `processing`, `on-hold`, `completed` | Orders that go from `pending` straight to your status keep stock untouched. Hook `wc_maybe_reduce_stock_levels` to `woocommerce_order_status_packed`, or go through `processing` |
| When is it restored? | On `cancelled`, `pending`, and `failed` in current versions | Moving to "Returned" restores nothing. That is right until the goods are back; then restock on purpose |
| Is it a paid status? | Only `processing` and `completed` | Add yours as below, or downloads and "is paid" checks fail while the order is packed |
| Does it count in Analytics? | Every status counts unless excluded | Exclude statuses that mean "not a sale" in Analytics > Settings |
| Can the customer pay? | Only `pending` and `failed` | Do not park unpaid orders in a custom status |

```php
add_filter( 'woocommerce_order_is_paid_statuses', static function ( $statuses ) {
	return array_merge( $statuses, array( 'packed', 'shipped' ) );
} );
```

## 4. Bulk action in both order lists

```php
foreach ( array( 'bulk_actions-woocommerce_page_wc-orders', 'bulk_actions-edit-shop_order' ) as $hook ) {
	add_filter( $hook, static function ( $actions ) {
		$actions['mark_packed'] = __( 'Change status to packed', 'acme' );
		return $actions;
	} );
}
```

WooCommerce handles any action named `mark_` plus a registered status, so no handler is needed. Bulk changes send emails too. Warn staff before they select 300 orders.

## 5. React to a transition

- `woocommerce_order_status_packed` runs whenever an order enters the status, with the order ID and order.
- `woocommerce_order_status_processing_to_packed` runs for one exact move.
- `woocommerce_order_status_changed` passes ID, from, to and the order.

Hooks fire on **every** entry. If staff move an order back and forward, the courier is booked twice. Save a marker such as `_acme_booking_id` and return early when it exists. Do slow work (courier, SMS, ERP) in an Action Scheduler job, so a timeout does not hang the order screen.

## 6. Send an email

WooCommerce sends email only for the transitions it lists. Two parts are needed, and the first is easy to forget:

```php
add_filter( 'woocommerce_email_actions', static function ( $actions ) {
	$actions[] = 'woocommerce_order_status_processing_to_packed';
	return $actions;
} );
```

After that, a `WC_Email` subclass registered through `woocommerce_email_classes` listens to the same name with `_notification` added: `woocommerce_order_status_processing_to_packed_notification`.

The reverse gap matters as well. Core sends "Processing order" only when an order comes from pending, on-hold, failed or cancelled. An order that goes from your `awaiting-confirm` to `processing` sends **nothing** until you add that transition and connect the core email's `trigger` to it.

## 7. Removing a status

Move its orders first, then remove the code. The other way round, the orders still exist but no screen lists them. Find them with `wp wc shop_order list --status=packed --user=1 --format=ids`, move them in batches, and decide whether customers should be emailed about it. Usually they should not: disable the matching email during the move.

## Check

For each allowed move, on a test order: the stock level, the email log, the order note, the My Account label and Analytics after its next import. Repeat with a guest order and with a refunded order.

## Report

Give the status map, which statuses count as paid, what each does to stock and email, and the number of existing orders affected. Ask for approval before moving existing orders or anything that emails real customers.
