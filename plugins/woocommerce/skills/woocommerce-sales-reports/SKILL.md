---
name: woocommerce-sales-reports
description: Makes WooCommerce sales figures agree with payments, refunds, taxes and accounting, by explaining what Analytics counts and building checked custom reports. Use when Analytics totals differ from the payment provider, bank or accountant, today's orders are missing from reports, refunds or COD orders look wrong, "net sales" is misunderstood, or a monthly sales export is needed. For general SQL reporting outside WooCommerce, use a database reporting skill.
license: MIT
---

# WooCommerce sales reports

Reports rarely disagree because of a bug. They disagree because each tool defines "sales", "date" and "paid" differently. Write down the definitions, then reconcile one day by hand before building anything.

## 1. Learn the definitions in use

- **Which date?** Analytics > Settings > Date type: date created, date paid (the default) or date completed. Under "date paid", orders without a paid date, such as cash on delivery orders not yet completed, are not in that period.
- **Which statuses?** Analytics leaves out statuses listed under "Excluded statuses". By default these are pending, failed and cancelled. Custom statuses count unless excluded.
- **Which time zone?** WooCommerce uses the site's time zone. Payment providers and banks often use UTC or their own.
- **When is data fresh?** Newer stores import orders into Analytics on a schedule (every 12 hours by default), so today's numbers can be missing. The setting is under Analytics > Settings.

## 2. What Analytics calls what

| Figure | Meaning |
| --- | --- |
| Gross sales | Item prices before coupons, without tax and shipping |
| Net sales | After coupons and refunds, without tax and shipping |
| Total sales | What customers paid: net sales plus tax plus shipping |
| Refunds | Shown on the date of the refund, as negative amounts, not on the order's date |
| Items sold | Quantities, less refunded quantities |

A refund in January for a December order lowers January. That is right for cash, but surprises people who compare with a December export made before the refund.

## 3. Reconcile one day

1. Take the provider's report for one day: payments, refunds, fees, payout.
2. Export WooCommerce orders for the same day and same time zone, with status, total, payment method and transaction ID.
3. Match by transaction ID. List orders without payment and payments without orders.
4. Explain each difference. Typical ones: a pending order the provider later captured, provider fees, refunds on another day, a currency conversion, test orders, a manual order entered by staff.

Only after one day matches should you build monthly reports.

## 4. Custom report from the lookup table

Analytics stores one row per order and per refund in `wc_order_stats`. Statuses carry the `wc-` prefix there, and refunds are rows with a `parent_id` and negative amounts.

```sql
SELECT DATE(s.date_created)                   AS day,
       COUNT(CASE WHEN s.parent_id = 0 THEN 1 END) AS orders,
       ROUND(SUM(s.net_total), 2)             AS net_sales,
       ROUND(SUM(s.tax_total), 2)             AS tax,
       ROUND(SUM(s.shipping_total), 2)        AS shipping,
       ROUND(SUM(s.total_sales), 2)           AS total_sales
FROM wp_wc_order_stats s
WHERE s.date_created >= '2026-11-01' AND s.date_created < '2026-12-01'
  AND s.status NOT IN ('wc-pending', 'wc-failed', 'wc-cancelled', 'wc-checkout-draft')
GROUP BY DATE(s.date_created)
ORDER BY day;
```

Replace the `wp_` prefix with the site's own. Run it against a read replica or a copy when the store is busy. If the numbers differ from Analytics, the date type, excluded statuses or an unfinished import are the first suspects.

When the lookup table itself is wrong, re-import: Analytics > Settings > "Import historical data", with "Skip previously imported customers and orders" off for the affected range. Check the result against the orders, not against the old report.

## 5. Things that break totals

- **Several currencies**: Analytics adds them up without conversion. Report per currency.
- **Edited orders**: an order changed after payment changes history. Prefer refunds over editing.
- **Deleted orders**: gone from reports. Cancel instead.
- **Test orders** in live mode: mark them, then cancel or trash and refund on the provider side.
- **Fees and negative fees** count in totals but are not item sales.
- **Gift cards and store credit**: payments with them are not new revenue. Check how the extension records them.
- **Subscriptions**: renewals are separate orders on their own dates.

## 6. For the accountant

Give them a standard export: one line per order and one per refund, with dates, status, customer country, net, tax per rate, shipping, fees, payment method and transaction ID. Let them decide the revenue rules. Do not hand them Analytics screenshots as the books.

## Report

State the definitions used (date type, statuses, time zone), the day reconciled with the list of differences and their causes, the queries or exports built, and any data that needs correcting. Re-imports are safe; editing, deleting or refunding orders to make numbers fit is not, and needs the user's approval.
