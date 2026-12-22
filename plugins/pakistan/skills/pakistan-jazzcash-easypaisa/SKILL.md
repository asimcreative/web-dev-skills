---
name: pakistan-jazzcash-easypaisa
description: Adds JazzCash or Easypaisa wallet payments with a pending state, checked callbacks, status inquiry and daily matching. Use when an order is marked paid from the return URL, when pp_SecureHash does not match, when the amount is wrong by 100 times, when customers paid but the order stays pending, or when an old JazzCash or Easypaisa plugin or snippet must be replaced. To choose a provider first use pakistan-card-gateway-choice.
license: MIT
---

# JazzCash and Easypaisa payments

Most tutorials mark the order paid when the browser comes back. The browser belongs to the customer, and so do its form fields. An order is paid only after the server has checked the result with the provider.

## 1. Get the current pack

Both providers give the real documents after merchant approval. Public copies are old and disagree with each other. **Do not code from a blog, a copied PDF or memory.** Ask the user for:

- The integration guide with version and date, sandbox and live URLs, and test wallet numbers.
- Merchant ID, password, store ID and hash key or integrity salt, for each environment, through a password manager.
- Products enabled on the account: hosted page, direct mobile account, voucher or shop (OTC), card. A disabled one often fails with a vague error.
- The full list of result codes: paid, pending, failed, expired.
- How to ask for a transaction's status, and how long after the payment that works.
- Where the server notification (IPN) URL is set. It may be a portal setting and not a request field.
- Refund process, fees and settlement days.

Check an existing plugin before you trust it. For example, wordpress.org closed the "WooCommerce JazzCash Gateway Plugin" in July 2023 for a security issue. A shop that still runs a closed plugin needs a replacement, not a patch.

## 2. The flow

```text
1. Create a payment row: own unique reference, order, amount, status "started"
2. Send the customer to the provider, or trigger the prompt on the phone
3. Customer approves with the MPIN on the provider's side. Never collect an MPIN or OTP yourself
4. Provider notifies the server, and the browser returns. In any order, or only one of them
5. Server checks hash, reference, amount, currency and merchant ID
6. Server asks the provider for the status
7. One locked database step moves the payment to "paid" and the order to "processing"
```

The return page reads the status from your database. If it is still open, show "We are confirming your payment" and refresh. Never show "failed" only because the notification is late.

## 3. The payment table

```sql
CREATE TABLE wallet_payments (
  id BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  order_id BIGINT UNSIGNED NOT NULL,
  provider VARCHAR(20) NOT NULL,
  our_ref VARCHAR(40) NOT NULL,
  provider_ref VARCHAR(80) NULL,
  amount_paisa BIGINT UNSIGNED NOT NULL,
  status ENUM('started','pending','paid','failed','expired','review') NOT NULL DEFAULT 'started',
  checked_at DATETIME NULL,
  created_at DATETIME NOT NULL,
  UNIQUE KEY our_ref (provider, our_ref),
  UNIQUE KEY provider_ref (provider, provider_ref)
);
```

A new try gets a new reference. Reusing the old one mixes a failed attempt with a paid one. Check the allowed length and characters of the reference in the guide.

## 4. The hash

Follow the guide's own worked example. Published client libraries differ in how they order fields, treat empty values and use the salt, so none of them settles the question.

1. Take the sample request in the guide, with its sample key and result.
2. Write a unit test that must give exactly that result.
3. Only then connect your real data.

When it does not match, check in this order: empty fields included or not, field order, separator, salt at the start, letter case of the result, encoded or raw values, a hidden space in the key, sandbox key with a live URL.

For **incoming** data, build the hash from the fields received, and compare safely:

```php
function hashMatches(string $expected, mixed $received): bool
{
    return is_string($received) && $received !== ''
        && hash_equals(strtolower($expected), strtolower($received));
}
```

A valid hash proves where the message came from. It does not prove that it belongs to this order. An attacker can replay a real, signed Rs 10 payment. That is why the reference and amount are checked too.

## 5. Amount

Units differ between providers and even between products. JazzCash fields are commonly described in paisa (5,000 rupees as `500000`), Easypaisa in rupees with decimals. Confirm it in the guide, convert in one function per provider, and test with `1.50` and `100000`. Send a real sandbox payment and read the amount on the phone screen.

## 6. Mark as paid once

```php
function markPaid(PDO $db, string $provider, string $ourRef, string $providerRef, int $paidPaisa): bool
{
    $db->beginTransaction();
    try {
        $find = $db->prepare('SELECT id, order_id, amount_paisa, status FROM wallet_payments WHERE provider = ? AND our_ref = ? FOR UPDATE');
        $find->execute([$provider, $ourRef]);
        $payment = $find->fetch(PDO::FETCH_ASSOC);

        if (! $payment || $payment['status'] === 'paid') {
            $db->rollBack();
            return false;
        }
        $status = (int) $payment['amount_paisa'] === $paidPaisa ? 'paid' : 'review';
        $db->prepare('UPDATE wallet_payments SET status = ?, provider_ref = ?, checked_at = UTC_TIMESTAMP() WHERE id = ?')
            ->execute([$status, $providerRef, $payment['id']]);
        if ($status === 'paid') {
            $order = $db->prepare("UPDATE orders SET status = 'processing' WHERE id = ? AND status = 'pending_payment'");
            $order->execute([$payment['order_id']]);
            if ($order->rowCount() === 0) {
                // Order was cancelled or changed meanwhile: money arrived, a person decides.
                $status = 'review';
                $db->prepare('UPDATE wallet_payments SET status = ? WHERE id = ?')->execute([$status, $payment['id']]);
            }
        }
        $db->commit();

        return $status === 'paid';
    } catch (Throwable $e) {
        $db->rollBack();
        throw $e;
    }
}
```

Call it only after the provider's status inquiry said paid. Send emails and book couriers after the commit. If the order was cancelled in the meantime, the money still arrived: the function leaves the payment in `review`, and staff must be told. On MySQL, `rowCount()` counts changed rows, so the check works because the status really changes.

## 7. Chase the open ones

- A job asks the status of `started` and `pending` payments after a few minutes, then less often, until the provider's expiry time.
- Voucher payments can be paid hours later. Hold stock for as long as the voucher lives.
- Every day, compare the provider's report with your table: paid there but not here, here but not there, different amounts. This finds broken notifications before customers do.
- Log reference, code and time. Never log the password, salt, MPIN or full wallet number.

## 8. Test

Paid, wrong MPIN, no answer on the phone, closed browser, notification before return, notification twice, changed amount, changed reference, wrong hash, provider timeout. The changed and replayed ones must not move the order.

## Report

State the guide version, products used, how each callback is verified, the hash test, amount units, the open-payment job, the matching report and anything the provider has not answered. Ask for approval before you switch to live keys, make a real payment or start a refund.
