---
name: pakistan-courier-integration
description: Connects a shop or ERP to Pakistani couriers (TCS, Leopards, PostEx, Trax, M&P, BlueEx, Call Courier and others) for booking, labels, tracking and COD settlement. Use when a booking creates two shipments, when the API rejects a city, when tracking statuses do not match order statuses, when the COD payment from the courier is short, or when a shop wants to switch or add a courier.
license: MIT
---

# Pakistan courier integration

Booking a parcel is a day of work. The money is lost later: double bookings, statuses that never reach the order, and COD payments nobody compares with the parcels. Design for those three from the start.

## 1. Get the facts from the courier

Public documentation is thin, and copies on document sharing sites or in old plugins are often out of date. **Do not write a client from memory or from a third-party copy.** Ask the user to get this from the account manager or merchant portal:

- Current API document, with version and date, and test credentials. Is there a real sandbox, or does "test" create live shipments?
- Authentication, IP restrictions and rate limits.
- City list endpoint and how often it changes. Which cities have no COD or go through a partner?
- Service types, weight steps, volumetric rule, fuel and tax lines, return charges, remote area charges.
- The complete status list with meanings, and which ones are final.
- Webhook or polling? If webhook: is it signed, from which IPs, and is it repeated after a failure?
- Can a booking be cancelled or its COD amount changed? Until when?
- Settlement: days, deductions, file format, and how a dispute is raised and by when.
- Duplicate protection: does it reject a repeated merchant order reference?

## 2. One interface, one adapter per courier

Shops change couriers often. Keep courier words out of the order code.

```php
interface Courier
{
    /** @return array{tracking: string, label_url: ?string} */
    public function book(Shipment $shipment): array;

    /** @return list<array{code: string, text: string, at: string}> */
    public function track(string $trackingNumber): array;

    public function cancel(string $trackingNumber): bool;

    /** Maps a courier status to one of ours, or null when it is unknown. */
    public function mapStatus(string $code): ?string;
}
```

Internal statuses are enough at this size: `booked`, `picked_up`, `in_transit`, `out_for_delivery`, `attempt_failed`, `delivered`, `returning`, `returned`, `lost`, `cancelled`.

An unknown courier code is saved raw, leaves the order unchanged and raises an alert. Never map unknown to "in transit". A new "return to shipper" code would stay hidden for weeks.

## 3. Book exactly once

```sql
CREATE TABLE shipments (
  id BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  order_id BIGINT UNSIGNED NOT NULL,
  attempt SMALLINT UNSIGNED NOT NULL DEFAULT 1,
  courier VARCHAR(30) NOT NULL,
  tracking_number VARCHAR(60) NULL,
  cod_paisa BIGINT UNSIGNED NOT NULL,
  weight_grams INT UNSIGNED NOT NULL,
  status VARCHAR(30) NOT NULL DEFAULT 'booking',
  raw_response JSON NULL,
  created_at DATETIME NOT NULL,
  UNIQUE KEY one_attempt (order_id, attempt),
  UNIQUE KEY tracking (courier, tracking_number)
);
```

1. Insert the row first. The unique key stops a double click or a second worker.
2. Call the courier with your reference (`order-attempt`), a connect timeout and a total timeout.
3. Save the tracking number and the raw response.
4. **On a timeout, do not retry.** Set `booking_unknown` and look the reference up through the API or portal. A blind retry gives two parcels, two charges, and a rider asking for cash twice.
5. A re-shipment after a return is `attempt` 2, not an update of the first row.

Check before the call: city mapped to this courier's code, phone normalised, COD amount equals what the customer still owes (after advance, coupon and delivery fee) and is **0 for prepaid orders**, weight not zero, address inside the length limit.

## 4. Tracking

- Poll only shipments that are not final. Spread them out, respect the rate limit, and slow down for older parcels.
- Save each event once: unique on shipment, code and event time. Couriers send events late and out of order, so a new event with an older time must not move the status back.
- Courier times are usually Pakistan time without an offset. Store them in UTC and convert at the edge.
- For a webhook without a signature, use a long random path, an IP allow list if the courier gives one, and confirm the status through the tracking API before you mark cash as due.
- Alert on silence: booked and not picked up, no event for some days, or repeated failed attempts. Agree the limits with the user. "Attempt failed" is the moment to call the customer. Next week is too late.

## 5. Reconcile the COD money

`delivered` means the courier has the cash. It does not mean the shop does. Load each settlement file into its own table and compare per tracking number:

| Case | Meaning |
| --- | --- |
| Delivered, paid, amounts equal after charges | Close it |
| Delivered, not in any settlement after the agreed days | Claim |
| Paid less than COD minus known charges | Wrong weight, extra charge or missing cash. Claim |
| In the settlement but not delivered in our data | Tracking gap. Fix the status first |
| Return charged, parcel never received back | Lost return. Claim |
| Tracking number we do not know | Booked outside the system |

```sql
SELECT s.tracking_number, s.cod_paisa, l.cod_paisa AS courier_cod, l.net_paisa
FROM shipments s
LEFT JOIN settlement_lines l ON l.courier = s.courier AND l.tracking_number = s.tracking_number
WHERE s.status = 'delivered'
  AND s.cod_paisa > 0
  AND (l.tracking_number IS NULL OR l.cod_paisa <> s.cod_paisa);
```

Match the file total with the bank credit too. Keep the original file. Compare the billed weight with yours, because small rounding on every parcel adds up.

## 6. Test

Two clicks on "Book", a timeout in the middle, an unmapped city, a prepaid order, a cancelled booking, an unknown status, events out of order, a settlement with one missing and one short parcel. Use recorded responses with names and phones changed. If there is no sandbox, book one agreed parcel to the shop itself and cancel it.

## Report

List the API document version used, adapters done, status map with unknown codes, unmapped cities, how double booking is prevented, first settlement result with claims, and unanswered questions for the courier. Ask before every live booking, cancellation, COD amount change or claim.
