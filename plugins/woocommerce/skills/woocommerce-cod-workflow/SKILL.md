---
name: woocommerce-cod-workflow
description: Sets up the full cash on delivery flow in WooCommerce, including order confirmation before dispatch, COD fees and limits, statuses, stock, refused parcels and cash collection reconciliation. Use when fake or refused COD orders cost money, staff need an "awaiting confirmation" step, a COD fee should apply only to COD, COD must be hidden above an amount or for some cities, or delivered COD orders do not match courier payouts. For OTP and phone checks in detail, see the Pakistan COD verification skill.
license: MIT
---

# WooCommerce cash on delivery workflow

Core COD treats an order as ready to ship the moment it is placed: status `processing`, stock reduced, confirmation email sent. Stores with many refused parcels need a step between "ordered" and "shipped", and an honest record of what happened to the cash.

## 1. Learn the facts first

- Refusal rate and its cost: shipping both ways, packing, stock blocked in transit. This decides how much friction is worth adding.
- Who confirms orders, how fast, and through which channel (call, WhatsApp, SMS)?
- The courier's COD terms: collection fee, payout schedule, return charges and the report format.
- Current core behaviour on this store: `wp option get woocommerce_cod_settings`.

## 2. Core behaviour to plan around

| Step | Core COD |
| --- | --- |
| Order placed | `processing` (or `on-hold` if a downloadable item is in it). Filter: `woocommerce_cod_process_payment_order_status` |
| Stock | Reduced at that moment |
| Customer email | "Processing order" sent at once |
| Paid date | Set only when the order becomes `completed`; core treats completed as "paid" for COD |
| Unpaid order cancellation | Does not apply; the order is not `pending` |

## 3. Add a confirmation step

Use a custom status such as `wc-awaiting-confirm` (20 characters or fewer including `wc-`), and send new COD orders into it:

```php
add_filter( 'woocommerce_cod_process_payment_order_status', static function ( $status, $order ) {
	return $order && $order->get_total() > 0 ? 'awaiting-confirm' : $status;
}, 10, 2 );
```

Then decide, and write down, what this status does:

- **Stock**: core does not reduce stock for it. For fast-selling items, reduce stock on entry with `wc_maybe_reduce_stock_levels`, so confirmation does not sell what is already gone.
- **Emails**: core sends neither "New order" nor "Processing order" for the moves into and out of it. Add the transitions you need; see woocommerce-order-statuses.
- **Reports**: decide whether it counts as a sale in Analytics, and exclude it if not.
- **Timeout**: orders not confirmed in 24 or 48 hours get cancelled by a scheduled job, which restores stock if it was reduced.

Make confirming fast for staff: an order action or bulk action that moves to `processing`, and a click-to-chat or call link with a prepared message containing order number, items, total and address.

## 4. Fees and limits

- **Fee only for COD**: add it in `woocommerce_cart_calculate_fees` when `WC()->session->get( 'chosen_payment_method' )` is `cod`. Do not guard it with `is_checkout()`, which is false in the block checkout. Mention the fee before checkout to avoid surprise abandonment.
- **Hide COD** above or below an amount, for some cities, or for risky customers with `woocommerce_available_payment_gateways`. Skip that filter in the admin and on the pay-for-order page, and calculate the threshold on the total **without** the COD fee.
- **Enforce on the server** too: refuse COD in `woocommerce_store_api_checkout_update_order_from_request` (block) and `woocommerce_after_checkout_validation` (shortcode), because hiding a gateway in the browser is not a rule.

## 5. Reduce fake orders

Add layers from cheapest to most expensive, and measure each one against refusals:

1. Phone format check and normalisation.
2. Order limits, with a lower maximum for first orders.
3. A blocklist of phones with earlier refusals, kept with a reason and a review date.
4. A risk score from order history, repeat orders in 24 hours, address quality and throwaway email domains.
5. OTP to the phone for medium risk; human confirmation for high risk; no COD for the highest.

Show staff the reasons, never the customer. The customer only sees "Cash on delivery is not available for this order" or the verification step. Personal data used for scoring needs a privacy notice and a retention period.

## 6. Refused and returned parcels

- When the courier reports a refusal, move the order to a status such as `returning`, not straight to `cancelled`. Stock comes back only when the parcel is physically back and checked.
- Then cancel the order (stock is restored for reduced lines) or restock by hand if items are damaged.
- Record the refusal against the phone number for the risk rules.
- A partial delivery (customer keeps two of three items) is a refund of the third line with restock, so the order total matches the cash.

## 7. Reconcile the cash

- Mark orders `completed` only when the courier confirms delivery and collection. Then the paid date and the money agree.
- Match the courier's payout report to orders by tracking number or order number. Keep collection fees as a separate cost, not as a discount on the order.
- Investigate any order that is delivered in the courier report but not completed in WooCommerce, and the reverse.

## Report

Give the status flow, the stock and email behaviour of each status, the fee and limit rules, the fraud layers chosen with their expected cost, and the reconciliation steps. New statuses, fees, limits and blocklists change what customers experience, so they need the owner's approval, and staff need instructions before go-live.
