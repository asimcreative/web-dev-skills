# FBR digital invoicing: facts from the published specification

Source: "Technical Specification for DI API", version 1.12, linked from the Technical Assistance page of FBR Digital Invoicing on fbr.gov.pk. Check there for a newer version. The FAQs and the legal provisions are on the same site.

## Access

- PRAL issues a security token per business. Send it as `Authorization: Bearer <token>`. The document gives it a life of 5 years.
- PRAL must provide integration free of charge on demand (Rule 150XF). Otherwise a licensed integrator does it. FBR publishes the list of licensed integrators.
- Ask PRAL whether your server's IP address must be registered before you debug a refused connection.

## Endpoints

| Purpose | Sandbox | Production |
| --- | --- | --- |
| Post an invoice | `https://gw.fbr.gov.pk/di_data/v1/di/postinvoicedata_sb` | `https://gw.fbr.gov.pk/di_data/v1/di/postinvoicedata` |
| Validate only | `https://gw.fbr.gov.pk/di_data/v1/di/validateinvoicedata_sb` | `https://gw.fbr.gov.pk/di_data/v1/di/validateinvoicedata` |

Reference lists (provinces, HS codes, units, rates, SRO schedules, sale types) have their own GET endpoints in section 5 of the document. Load them from there. `rate`, `uoM`, `saleType` and the province must match the text FBR returns.

## Header fields

| Field | Note |
| --- | --- |
| `invoiceType` | `Sale Invoice` or `Debit Note` |
| `invoiceDate` | `YYYY-MM-DD` |
| `sellerNTNCNIC`, `buyerNTNCNIC` | 7-digit NTN or 13-digit CNIC. An error message in the same document also mentions 9 digits. The buyer's is optional when unregistered |
| `sellerBusinessName`, `sellerProvince`, `sellerAddress` | Required |
| `buyerBusinessName`, `buyerProvince`, `buyerAddress` | Required |
| `buyerRegistrationType` | `Registered` or `Unregistered` |
| `invoiceRefNo` | Original FBR number, for a debit note. 22 digits for an NTN, 28 for a CNIC |
| `scenarioId` | Sandbox only, `SN001` to `SN028` |

## Line fields

`hsCode`, `productDescription`, `rate`, `uoM`, `quantity`, `totalValues`, `valueSalesExcludingST`, `fixedNotifiedValueOrRetailPrice`, `salesTaxApplicable`, `salesTaxWithheldAtSource`, `extraTax`, `furtherTax`, `sroScheduleNo`, `fedPayable`, `discount`, `saleType`, `sroItemSerialNo`.

Products that share an HS code but have a different sale type must be separate lines (FBR FAQ).

## Response

Success returns `invoiceNumber`, for example `7000007DI1747119701593`, and a `validationResponse` with one entry per line in `invoiceStatuses`. A rejected header returns `invoiceStatuses: null` with an `errorCode`. A rejected line returns the code inside that line. HTTP 401 means a bad token and 500 a server fault.

## Sandbox scenarios

Section 10 maps business activity and sector to required scenarios. Examples: `SN001` standard rate to a registered buyer, `SN002` standard rate to an unregistered buyer, `SN005` reduced rate, `SN006` exempt goods, `SN007` zero rated, `SN008` third schedule goods, `SN019` services, `SN026` to `SN028` retail sales to the end consumer (only if registered as a retailer).

## Printing

- The specification asks for the Digital Invoicing System logo and a QR code of version 2 (25 by 25 modules), 1.0 by 1.0 inch.
- SRO 69(I)/2025, Rule 150R(13), says 7 by 7 mm for the QR code. The two do not agree. Ask PRAL or the integrator which one is enforced, and also what the QR code must contain.
- The rule also lists the printed details: seller and buyer details, software registration number, tax period, HS code, unit, rate, every tax column, and the SRO reference. A retailer selling to the public may leave out some of them.

## Records

Electronic invoices and notes are kept for six years (Rule 150S). Any correction or cancellation must be logged. Failures of the system are reported to the Commissioner within 24 hours (Rule 150XA).
