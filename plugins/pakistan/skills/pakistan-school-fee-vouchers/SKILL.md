---
name: pakistan-school-fee-vouchers
description: Builds fee vouchers (challans) for Pakistani schools, academies and colleges with arrears, sibling discounts, late fines and matching of bank payments. Use when creating monthly fee challans, when printed and collected amounts differ, when the fine keeps growing on a paid voucher, when a parent pays an old voucher, when a bank or 1BILL payment file must be matched to students, or when three-copy challans print badly.
license: MIT
---

# Pakistan school fee vouchers

A voucher is a promise about an amount until a date. Trouble starts when software recalculates it later: the parent holds paper that says 8,500, the bank took 8,500, and the system now wants 9,000.

## 1. Get the rules in writing

1. Fee heads: tuition, admission, annual charges, transport, exam, lab, security deposit. Which are monthly, yearly or once?
2. Discounts: sibling, staff child, scholarship. On tuition only or on everything? Can two be combined? Fixed or percent?
3. Fine: one amount after the due date, per day, or both? A grace period? A maximum? Who can waive it?
4. Arrears: on the next voucher as a line, or as a separate voucher?
5. Two-month vouchers for summer holidays? Fee when a child joins or leaves in the middle of a month?
6. How parents pay: bank counter, app, 1BILL, wallet, cash at school. Part payment allowed?
7. Provincial rules on private school fees and fines can apply. The school must confirm them. Do not state limits yourself.

Test the answers on paper with one family of three children before you write code.

## 2. Freeze the voucher at issue

```sql
CREATE TABLE fee_vouchers (
  id BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  voucher_no VARCHAR(24) NOT NULL UNIQUE,
  student_id BIGINT UNSIGNED NOT NULL,
  period CHAR(7) NOT NULL,
  kind VARCHAR(20) NOT NULL DEFAULT 'monthly',
  issue_date DATE NOT NULL,
  due_date DATE NOT NULL,
  valid_until DATE NOT NULL,
  payable INT UNSIGNED NOT NULL,
  fine_flat INT UNSIGNED NOT NULL DEFAULT 0,
  fine_per_day INT UNSIGNED NOT NULL DEFAULT 0,
  fine_max INT UNSIGNED NULL,
  status ENUM('open','part_paid','paid','replaced','cancelled') NOT NULL DEFAULT 'open',
  replaced_by BIGINT UNSIGNED NULL,
  live_key TINYINT GENERATED ALWAYS AS (IF(status IN ('replaced','cancelled'), NULL, 1)) STORED,
  UNIQUE KEY one_live_voucher (student_id, period, kind, live_key)
);
```

- Copy fee lines with their labels and amounts into `fee_voucher_lines`. A new fee in the class table must not change old vouchers.
- Copy the fine policy onto the voucher too, as above.
- `one_live_voucher` lets the monthly job run twice without double vouchers, and still allows a replacement.
- Whole rupees as integers. Round a percentage discount once, on the head it belongs to.
- A correction never edits an issued voucher. Mark it `replaced` and issue a new number, in one transaction.

## 3. The fine

```js
const day = (iso) => Date.parse(`${iso}T00:00:00Z`) / 86400000;

export function fineOn(voucher, date) {
  const late = day(date) - day(voucher.due_date) - (voucher.grace_days ?? 0);
  if (!(late > 0)) return 0;
  const fine = voucher.fine_flat + voucher.fine_per_day * late;
  return voucher.fine_max == null ? fine : Math.min(fine, voucher.fine_max);
}
```

- Use the **date the parent paid**, not the date the bank file was imported. A report that arrives two days later must not create a fine.
- Paid on the due date is on time, also at 11 pm in an app.
- If the due date is a holiday, move it at issue. The bank counter was closed.
- Calculate the fine when needed. If a nightly job adds rows instead, one stopped cron gives wrong balances.
- Do not charge a fine on an old fine that moved into arrears, unless the written policy says so.
- A waiver is a separate record with name and reason. Do not set the fine to zero by hand.

## 4. The printed challan

Three copies on one A4 landscape page: bank, school, student. Each has: school and campus, bank account title and number, voucher number, student name, father's name, class, admission number, month, issue and due date, lines, **payable by the due date**, **payable after the due date**, valid until, amount in words, and a place for the stamp.

```css
@media print {
  @page { size: A4 landscape; margin: 8mm; }
  .challan-sheet { display: grid; grid-template-columns: repeat(3, 1fr); break-after: page; }
  .challan { padding: 0 5mm; border-inline-end: 1px dashed #555; font-size: 8pt; break-inside: avoid; }
  .no-print { display: none; }
}
```

With a daily fine there is no single "after due date" amount. Print the rule and the maximum: "After 10 April add Rs 50 per day, up to Rs 9,500 in total". Print one class first and show it to the bank branch and the school office. Their printer and stamp decide the layout, not the screen.

Create large PDFs in a queue by section, sorted by class and roll number, since someone hands them out by hand.

## 5. Match payments

For online payment use the school's bank or an aggregator. 1LINK's 1BILL has a fixed-amount type for invoices and vouchers, reached through a consumer number with the biller's prefix. The bank or aggregator gives the number format, the interface and the cost. Ask whether the amount is looked up live, whether it can change after the due date, and how the payment list is sent.

Import rules:

1. Save each line of the file first, unique on bank and transaction ID. Importing the file twice must change nothing.
2. Match on voucher number only. Never on the student's name.
3. Post the payment with the bank's date, in a transaction, then set the voucher status.

| Case | What to do |
| --- | --- |
| Exact amount for that date | Paid |
| Less | Part paid. The rest goes to arrears |
| More | Credit for the next voucher. Tell the office |
| Old, replaced voucher | Post the money to the student, close the new voucher only if covered |
| Same voucher paid twice | Second payment is credit or refund. A person decides |
| Unknown number, or student has left | Unmatched list. Never guess |

At the end: file total = matched + unmatched, and file total = bank credit. Show both to the accountant every day.

## 6. Reports and privacy

- Lists of unpaid fees stay with the office. Keep them out of class groups and off notice boards. A child must not be shamed for a fee.
- Reminders go to the guardian's phone, before and after the due date, with amount and voucher number.
- A parent's link needs a login or a long random token. `?voucher=1042` lets anyone read other families.
- Collections are reported by the bank date, and dues by fee month. Mixing them is why "April" never adds up.

## 7. Test

Three siblings with a discount, joining on the 16th, due date on a Sunday, payment on the due date imported two days later, part payment followed by a fine, a replaced voucher paid at the counter, the same file twice, a fine at its maximum.

## Report

Give the confirmed rules, a sample voucher for approval, test family results, the import summary with totals, the unmatched list and open questions for the bank. Ask before issuing a real batch, sending reminders, waiving fines, or posting and refunding payments.
