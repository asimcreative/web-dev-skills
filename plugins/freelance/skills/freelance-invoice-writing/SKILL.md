---
name: freelance-invoice-writing
description: Writes clear invoices for freelance web work that match the agreement, carry correct payment details and get paid without back-and-forth, for local and foreign clients. Use when creating an invoice or numbering scheme, when a client's accounts team rejects an invoice, when international transfers arrive short because of bank charges, or when hourly work needs a time report. For Pakistani sales tax invoices use pakistan-tax-invoice.
license: MIT
---

# Freelance invoice writing

Invoices are paid late mostly because the accounts team cannot match them: wrong company name, no order number, no clear link to the work. The content is boring on purpose. Make it easy to approve.

## 1. Before writing

Get from the client once, and save it:

- Exact legal company name and address for invoices, and tax number if they need it.
- Who receives invoices: an accounts email, a portal, a purchase order number.
- Their payment run: weekly, monthly, a cut-off day.
- Currency and method agreed in the contract.

Get from the user:

- Their legal name or business name, address, email.
- Tax registration details only if they have them. Whether tax must be shown depends on their situation: ask their tax adviser. Do not add tax lines or numbers on your own.
- Payment details for each method.

## 2. Number and date

- One sequence without gaps or reuse: `2026-041`, `2026-042`. Do not start every client at 001.
- Never edit an invoice that was sent. Correct it with a credit note and a new invoice, and refer to the old number.
- Issue date, and due date as a real date, not only "30 days".
- Keep a copy of each invoice as sent, as PDF.

## 3. Lines that match the agreement

Each line points to something the client approved:

```text
INVOICE 2026-042                          Issue date: 3 June 2026
                                          Due date:   17 June 2026
From:  [user's name or business], [address], [email]
To:    Example Trading LLC, [address]     PO / reference: PO-7781

Description                                              Amount (USD)
Milestone 2 of 3: checkout and payments (D3, D4)              1,200.00
  accepted by Emma Khan on 1 June
Change 03: WhatsApp order updates, approved 7 May               240.00
                                                             --------
Total due                                                     1,440.00

Payment: [bank transfer details or payment link]
Please quote 2026-042 as the payment reference.
```

- Use the deliverable numbers from the scope (D3) and the change log entry. "Web development services" alone gets questioned.
- Hourly work: attach a time report with date, task and hours, matching the total. Round as agreed in the contract, not upward on each line.
- Deposits: show what was received earlier and what is due now.
- Discounts: a separate line, so the full value is visible.

## 4. Getting the full amount for foreign clients

- **Currency:** invoice in the agreed currency. Do not add your own exchange rate.
- **Bank charges:** international transfers can lose fees at the sending, middle and receiving bank. Agree who pays them before the first invoice. For wires, ask the client to choose the option where they cover their bank's charges, and ask the user's bank which charges it deducts. If the contract says the client pays charges, a short payment is a reason to send the difference as a new line.
- **Bank details:** account title exactly as the bank holds it, IBAN, bank name, SWIFT/BIC, bank address. Ask the user's bank which purpose of payment or code the sender should use, and add that line if the bank asks for it. A missing purpose code can hold money at the bank.
- **Payment services:** follow the service's own rules for requests. Do not use an account in another person's name.
- **Client tax forms:** some foreign clients ask for forms such as the US W-8BEN from non-US freelancers. These belong to the client's tax duties. The user fills them with their own correct details, and checks with their adviser if unsure. Fake requests for such forms are a known phishing trick, so verify the sender.

Do not put advice into the invoice about the client's taxes, and do not claim a tax treatment for the user. Their adviser decides that.

## 5. Payment details safety

- Put payment details in the invoice PDF and a fixed template. Never type them fresh into a chat.
- Tell long-term clients that the details will never change by email alone. Changes are confirmed by a call.
- If the client says "we received new bank details from you", stop. It is a common fraud. The user confirms by phone.
- Send invoices from the user's normal address. No password-protected zip files.

## 6. Sending

```text
Subject: Invoice 2026-042, Example Trading, due 17 June

Hi Emma,
Attached is invoice 2026-042 for milestone 2 (checkout and payments), USD 1,440.
It includes change 03 that you approved on 7 May. Due on 17 June.
Please let me know if your accounts team needs anything else to process it.
```

- File name: `2026-042-ExampleTrading.pdf`.
- Send to the accounts address and copy the project contact, or upload to the portal if they use one.
- Note the expected payment date in the user's calendar. If it passes, see freelance-late-payment.

## 7. Records

Keep a list: number, client, date, due date, amount, currency, received date, amount received in the local currency, bank charges, bank document reference. The user's tax adviser will need it, and so will any dispute. Ask the user's bank for remittance documents for foreign payments if their adviser wants them.

## 8. Check before sending

- [ ] Client's legal name and reference or PO correct
- [ ] Every line points to an approved deliverable, change or time report
- [ ] Totals add up. Currency shown once and clearly
- [ ] Due date is a date and matches the contract
- [ ] Payment details copied from the template, checked once
- [ ] No tax line or claim that the user's adviser has not confirmed
- [ ] Number is new and in sequence

## Report

Return the invoice text or file, the checks done, open questions (tax, charges, purpose code) and the draft email. The user reviews the amount and details and sends it. Do not send invoices, request payments or change payment details yourself.
