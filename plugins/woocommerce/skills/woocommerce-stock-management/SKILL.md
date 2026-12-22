---
name: woocommerce-stock-management
description: Finds and fixes WooCommerce stock errors, including oversold items, stock held by unpaid orders, backorders, stock that never comes back after cancelling, and counts that drift when synced with a warehouse, POS or marketplace. Use when stock goes negative, a product shows "out of stock" while units are on the shelf, the same last item sells twice, or stock is wrong after refunds or a status change. For syncing whole products or orders, see woocommerce-rest-api-sync.
license: MIT
---

# WooCommerce stock management

WooCommerce's own stock changes are safe: they run as one atomic SQL update. Most errors come from code or sync jobs that read the number, change it in PHP and write it back, and from order statuses that never reduce or restore stock.

## 1. Learn the facts first

```bash
wp option get woocommerce_manage_stock
wp option get woocommerce_hold_stock_minutes
wp option get woocommerce_notify_no_stock_amount
wp wc product get 1234 --user=1 --fields=id,sku,manage_stock,stock_quantity,stock_status,backorders
```

- Who else writes stock? A POS, an ERP, a marketplace connector, a warehouse CSV, staff editing by hand. Each one is a candidate for the drift.
- Is stock kept per variation or on the parent? A variation set to "manage at product level" shares the parent's number.
- Is there one source of truth? If two systems both think they own the number, no code can keep them equal.

## 2. When stock changes in core

| Moment | What happens |
| --- | --- |
| Item in the cart | Nothing. Carts never hold stock |
| Customer presses Place order | A **hold** row in `wc_reserved_stock` for managed products without backorders. Others see less available stock |
| Order paid, or set to processing, on-hold or completed | Stock reduced once per line; the line gets `_reduced_stock` meta |
| Order set to cancelled, pending or failed | Stock restored for lines that have `_reduced_stock` |
| Unpaid order older than the hold time | Cancelled by a scheduled action, but only orders created by the checkout or the Store API |
| Refund with "Restock refunded items" ticked | Stock restored for those units |
| Custom status | Nothing, unless your code calls the stock functions |

The hold time is the "Hold stock (minutes)" setting, 60 by default. Leaving it empty switches off both the hold and the automatic cancelling of unpaid orders.

## 3. Find the cause of a wrong number

1. Open the order notes for the product's recent orders. Core writes "Stock levels reduced" and "Stock levels increased" with the old and new numbers.
2. Compare: units on the shelf, the stock in WooCommerce, and the units in open orders that are processing but not shipped.
3. Look for orders that skipped reduction: created by REST or an importer without payment, moved straight into a custom status, or edited by hand in the order screen.
4. Look for double changes: a plugin that reduces stock on its own hook as well, or a sync job that sets an absolute number after the shop already sold one.
5. Check the Action Scheduler for failed `woocommerce_cancel_unpaid_orders` runs when unpaid orders keep stock forever.

## 4. Change stock safely in code

```php
$product = wc_get_product( $product_id );
if ( $product && $product->managing_stock() ) {
	$new = wc_update_product_stock( $product, 2, 'decrease' );
	wc_get_logger()->info(
		sprintf( 'Decreased %s by 2, now %s (reason: damaged)', $product->get_sku(), $new ),
		array( 'source' => 'acme-stock' )
	);
}
```

- `'increase'` and `'decrease'` run as one SQL statement, so two requests at the same moment cannot lose a change. `'set'` overwrites.
- Never write `_stock` meta directly. Stock status, the lookup table and caches stay wrong.
- `$product->set_stock_quantity( $product->get_stock_quantity() - 1 )` is a read-modify-write. Two parallel requests both read 5 and both write 4.
- The REST API's `stock_quantity` is absolute. Recent versions also accept `inventory_delta`, but it is calculated from the value read a moment earlier, so it is not atomic either. For high-volume sync, send changes through your own endpoint that calls `wc_update_product_stock()`.

## 5. Sync with another system

| Pattern | When it works |
| --- | --- |
| The other system owns stock and pushes absolute numbers | WooCommerce sales are reported back before the next push, and pushes are frequent |
| WooCommerce owns stock, others send sales as decreases | Every channel reports each sale exactly once |
| Both send absolute numbers | Never. The last writer wins and sales vanish |

- Send each sale or adjustment with a unique ID, and skip IDs already processed. Retries then do not reduce twice.
- Run a nightly comparison that only reports differences. Correct them by hand until the cause is known.
- Keep a small safety buffer on fast items that sell on several channels.

## 6. Overselling the last item

The hold at Place order closes most of the gap, but only for managed stock, only when the hold time is not empty, and only through the normal checkout. Orders made by REST, by staff, or by a custom checkout do not hold. Two customers can still both pay if a payment completes after the hold expired. For one-of-a-kind items, check stock again in the payment callback and set the order to on-hold when it is gone.

## 7. Backorders

- "Allow, but notify" shows a message on the product page and in the cart. Make sure the theme shows it.
- Stock goes below zero on purpose. Reports and sync jobs must accept negative numbers.
- Tell the customer the expected date in the product text, and keep it updated. Backorder disputes come from missing dates, not from the setting.

## Traps

- Turning off "Manage stock" at shop level stops all reduction at once. Turning it back on does not catch up.
- Editing order quantities in the admin adjusts stock only for lines already reduced.
- Restocking a refund before the parcel is back sells goods that are still with a courier.
- Low-stock emails go to one address. Check that someone reads it.

## Report

Give the products checked, the cause with the order notes that prove it, the corrections made with old and new numbers, and the change that prevents a repeat. Setting stock on the live store and cancelling old orders need the user's approval, because both change what customers can buy.
