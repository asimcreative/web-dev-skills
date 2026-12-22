---
name: pakistan-tax-invoice
description: Builds sales tax invoices for Pakistani businesses with NTN, STRN, HS code, per-line tax and FBR digital invoicing, without guessing rates. Use when an invoice needs NTN or STRN fields, when tax totals are off by a rupee, when a client asks for FBR or PRAL e-invoicing, an FBR invoice number or a QR code, or when an invoice API returns statusCode 01 or "Invalid". For plain client bills use freelance-invoice-writing.
license: MIT
---

# Pakistan tax invoice

Invoices go wrong in two ways: a tax rate hard-coded by a developer, and an e-invoice call that "succeeded" with HTTP 200 while FBR rejected a line. Treat rates as the accountant's data and the API result as untrusted until every line is valid.

## 1. Questions for the user's accountant

Do not start until these are answered in writing. **Never supply a rate, exemption or deadline from memory.** They change by Finance Act and by notification.

1. Is the business registered for sales tax? What are its NTN and STRN exactly as printed on the certificates?
2. Does it sell goods, services or both? Sales tax on goods goes to FBR. Tax on services usually goes to a province (PRA, SRB, KPRA, BRA), each with its own return and sometimes its own invoice system.
3. For each product: HS code, unit of measure, sale type, rate, and any SRO and serial number behind a reduced rate or exemption.
4. Are prices tax inclusive or exclusive? Which goods are taxed on the printed retail price instead of the selling price?
5. What happens for an unregistered buyer? Extra lines such as further tax may apply.
6. Must the business use FBR digital invoicing, from what date, and through whom: PRAL or a licensed integrator?

On question 6, FBR has moved the integration dates several times since SRO 709(I)/2025. Read the current notification on fbr.gov.pk, not a blog.

## 2. Data to store

Copy values onto the invoice. A later change to the customer or product must not rewrite an issued document.

| Level | Fields |
| --- | --- |
| Seller | Legal name, address, province, NTN, STRN |
| Buyer | Name, address, province, NTN or CNIC, registered or unregistered |
| Invoice | Internal number, issue date and time, tax period, type, reference to the original for a note |
| Line | Description, HS code, unit, quantity, value excluding tax, rate, tax, further tax, extra tax, withheld tax, discount, SRO and serial number |
| E-invoice | FBR invoice number, status, request, response, attempts |

- Keep NTN and STRN as text, or leading zeros vanish. Do not reject an unusual registration number with your own regex. Compare it with the certificate or FBR's online verification first.
- Rate is stored per line as data with its valid-from date, never as a constant in code.
- Use whole paisa (integers) or `DECIMAL`, never floats.

## 3. Calculate once, in one place

```php
/** @param int $netPaisa  @param string $rate percentage from the rate table, for example "18" or "1.5" */
function lineTax(int $netPaisa, string $rate): int
{
    if (preg_match('/^\d{1,3}(\.\d{1,3})?$/D', $rate) !== 1) {
        throw new InvalidArgumentException("Bad tax rate: {$rate}");
    }
    [$whole, $fraction] = array_pad(explode('.', $rate), 2, '');
    $thousandths = (int) $whole * 1000 + (int) str_pad($fraction, 3, '0');

    return intdiv($netPaisa * $thousandths + 50_000, 100_000);
}
```

- Round each line, then add the rounded lines. Rounding the total separately gives the famous one-rupee difference between the printed invoice and the return.
- Ask the accountant whether the business shows paisa or whole rupees, and apply that at one step only.
- For tax-inclusive prices, work out net as `gross * 100 / (100 + rate)`, round it, and let tax be the remainder, so the line still equals the shelf price.
- Show the buyer the same numbers that were sent to FBR. Do not recalculate in the PDF template.

## 4. FBR digital invoicing

Read [references/fbr-digital-invoicing.md](references/fbr-digital-invoicing.md) for the endpoints, fields and test scenarios from the published PRAL specification (version 1.12). Check fbr.gov.pk for a newer version before coding.

The order of work:

1. The business registers, gets a sandbox token, and names its integrator. A developer cannot skip this.
2. Pass the sandbox scenarios that apply to its business activity.
3. Save the invoice locally with status `pending`, then send it from a queue or with a short timeout.
4. Accept it only if the checks below pass, then store the FBR invoice number and print it with the QR code and the system logo.

```php
function fbrAccepted(int $httpStatus, array $body): bool
{
    $v = $body['validationResponse'] ?? [];
    $lines = $v['invoiceStatuses'] ?? null;
    if ($httpStatus !== 200 || empty($body['invoiceNumber']) || ! is_array($lines) || $lines === []) {
        return false;
    }
    foreach ($lines as $line) {
        if (($line['statusCode'] ?? '') !== '00') {
            return false;
        }
    }

    return ($v['statusCode'] ?? '') === '00' && strcasecmp($v['status'] ?? '', 'Valid') === 0;
}
```

The specification itself shows a rejected invoice with HTTP 200 and a top-level `statusCode` of `"00"`, where only `status` and the line say "invalid". Code that checks one field prints an unregistered invoice.

**Timeouts.** The specification describes no idempotency key. After a timeout you do not know whether FBR recorded the invoice, and a blind retry can create a second one. Mark it `unknown`, stop automatic retries, and have a person check the FBR portal. Ask PRAL or the integrator for the approved way to look up a lost response.

**Outage.** The Sales Tax Rules (150XC) let invoices made during an internet, power or software failure be marked as offline and uploaded within 24 hours of recovery. Build that state and an alert for the 24 hours.

## 5. Corrections

Never edit or delete an accepted invoice. Issue a debit or credit note that names the original FBR number. FBR's error list limits notes to 180 days from the original date and to the original value. The specification's body lists "Sale Invoice" and "Debit Note" only, and its error codes also ask for a reason that has no field in the sample. Confirm both with PRAL before building notes.

## 6. Prove it

- Unit tests for tax: zero, a reduced rate, a tax-inclusive price, 1,000 lines, and a discount.
- Accepted, rejected header, rejected line, 401, 500 and timeout responses, all from saved fixtures.
- The printed invoice, the database and the sent JSON show the same totals.
- The QR code on a real printout scans with a phone.
- The token is not in Git, logs or the browser.

## Report

Give the rates used **and who confirmed them**, the open questions for the accountant, sandbox scenarios passed, how unknown and offline invoices are handled, and the rules you read with dates. State clearly that this is software work and not tax advice. Do not send anything to the production endpoint, change the live token, or re-send an unknown invoice without the user's approval.
