---
name: pakistan-raast-payments
description: Handles Raast bank transfers and QR payments in a shop, invoice or billing system, with matching, confirmation and refunds. Use when a business wants Raast or a QR code at checkout, when customers send transfer screenshots, when bank transfers cannot be matched to orders, when a Raast QR does not scan, or when choosing between a Raast ID and merchant (P2M) acceptance. For wallet APIs use pakistan-jazzcash-easypaisa.
license: MIT
---

# Pakistan Raast payments

Raast moves money between banks in seconds. It does not tell your website who paid for what. The project is really about matching and confirmation, and a screenshot is not a confirmation.

## 1. Which kind of Raast is this?

| Way | What the customer does | How the shop knows |
| --- | --- | --- |
| Transfer to an IBAN or Raast ID (person to person) | Types the ID and amount in a bank app | A person reads the bank app or statement |
| Static merchant QR | Scans, types the amount | Merchant app or report. No order number |
| Dynamic merchant QR | Scans. Amount and reference are inside | Provider's notification or status API |
| Request to pay | Approves a request in the bank app | Provider's notification or status API |

A Raast ID is a mobile number linked to one bank account. Personal accounts are the usual shortcut for small shops, but banks set their own rules for business use of personal accounts and their own limits. Ask the bank before you build a business on one.

**There is no public Raast API for a website to call.** Merchant payments (P2M) come through a bank, wallet or payment provider that signs the merchant and gives its own API. The State Bank shared the technical specifications with those institutions. If a tutorial shows a "Raast API key", it is that company's product.

## 2. Ask the bank or provider

1. Do you offer Raast P2M to this type of business? Static, dynamic, request to pay?
2. What is the charge for the merchant today? Government support schemes have start and end dates, so ask what applies after the current one ends.
3. API document, sandbox, signed notifications, and a status inquiry by our own reference?
4. How long is a dynamic QR valid? Can it be paid twice, or with another amount?
5. When does the money reach our account, and does the report carry our reference?
6. How do we refund: API, portal or a new transfer? Can it be partial?
7. Limits per transaction and per day? The customer's bank can have lower ones.

## 3. Manual transfer, done properly

This is right for low volume. Build it so that staff cannot approve by mistake.

1. The order waits in `awaiting_transfer` with an expiry time and the stock on hold.
2. Show account title, IBAN and Raast ID with copy buttons, the exact amount, and a short order code to put in the note.
3. Ask for the sender's name and the last 4 digits of the account or transaction ID. This helps matching more than a picture does.
4. Staff check the **bank account itself**, not the picture or an SMS. Edited screenshots are easy to make.
5. Staff enter the bank's transaction ID. It has a unique key, so one transfer cannot pay for two orders.

```sql
CREATE TABLE bank_receipts (
  id BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  bank_txn_id VARCHAR(80) NOT NULL,
  amount_paisa BIGINT UNSIGNED NOT NULL,
  received_at DATETIME NOT NULL,
  sender_name VARCHAR(120) NULL,
  order_id BIGINT UNSIGNED NULL,
  matched_by BIGINT UNSIGNED NULL,
  UNIQUE KEY bank_txn_id (bank_txn_id)
);
```

Do not add odd rupees to each order ("pay Rs 1,503.17") to recognise the payer. Customers round it, and two orders still collide. Import the bank statement and match on code, then amount and time, then a person.

Under-payment, over-payment and payment after expiry need a rule before launch. Agree it with the user.

## 4. QR codes

Pakistan's QR standard follows the EMVCo merchant-presented format: tag, two-digit length, value, repeated, with a checksum at the end. The merchant's identity in it is issued by the provider. **Do not compose a merchant QR yourself.** Print or show what the provider returns. You may check it:

```js
export function parseEmvQr(payload) {
  if (!/^[\x20-\x7E]+$/.test(payload)) throw new Error('This check handles plain ASCII payloads only');
  const tags = {};
  for (let i = 0; i < payload.length;) {
    const length = Number(payload.slice(i + 2, i + 4));
    const value = payload.slice(i + 4, i + 4 + length);
    if (!Number.isInteger(length) || length < 1 || value.length !== length) throw new Error(`Broken field at ${i}`);
    tags[payload.slice(i, i + 2)] = value;
    i += 4 + length;
  }
  let crc = 0xffff;
  for (const char of payload.slice(0, -4)) {
    crc ^= char.charCodeAt(0) << 8;
    for (let bit = 0; bit < 8; bit++) crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
  }
  const crcOk = tags['63'] === crc.toString(16).toUpperCase().padStart(4, '0');
  return { crcOk, dynamic: tags['01'] === '12', currency: tags['53'], amount: tags['54'], merchant: tags['59'], city: tags['60'] };
}
```

- `01` is `11` for a QR used many times and `12` for one made for a single payment.
- `53` should be `586`, the ISO number for the rupee. `54` is the amount in rupees as text.
- `59` is the name the customer sees before paying. If it is not the shop's name, people stop there.

When a QR "does not scan": it is too small or has no white border, a logo covers the code, it was shown on a dark background, it was cut when copied, or the bank app does not support merchant QR. Test with apps from three banks. On a phone the customer cannot scan their own screen, so also give a copy button or the provider's app link.

## 5. Automatic confirmation

- Mark an order paid only from the provider's signed notification or its status API. Check reference, amount, currency and merchant.
- Make the update once, in a transaction, with a unique key on the provider's transaction ID. Notifications repeat.
- A job asks for the status of open payments until they expire.
- The waiting page polls your server every few seconds and stops after a few minutes with clear text: "Payment not seen yet. If your account was charged, do not pay again. Send us order code K7Q2."
- Match the settlement report with orders every day.

## 6. Refunds and mistakes

Treat a completed transfer as final. A refund is a new payment out, so it needs its own approval, record and a check that the target account belongs to the payer. If someone claims "sent twice" or "sent too much", refund only money you can see in the account. Never send it to a different account named in a chat.

## Report

State which Raast product is used and through whom, answers still missing from the provider, how orders are matched and confirmed, rules for wrong amounts, QR test results per bank app, and who may approve refunds. Get the user's approval before you publish account details, send a payment or refund, or mark real orders as paid.
