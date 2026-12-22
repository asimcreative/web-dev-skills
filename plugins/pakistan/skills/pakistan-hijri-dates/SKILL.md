---
name: pakistan-hijri-dates
description: Shows and stores Hijri dates for Pakistan correctly, where months start by moon sighting and often differ from Saudi Arabia by a day. Use when an app shows the wrong Islamic date, when Ramadan, Eid, Muharram or 12 Rabi ul Awal is off by one, when Intl islamic calendars or a PHP Hijri package do not match the announcement, or when planning holidays and reminders on Hijri dates.
license: MIT
---

# Pakistan Hijri dates

No formula gives Pakistan's official Hijri date. The month begins when the Central Ruet-e-Hilal Committee announces the moon. Software can estimate, then it must accept a correction from a person.

## 1. See the difference yourself

| Gregorian date | `islamic-umalqura` | `islamic-civil` | `islamic-tbla` | Pakistan |
| --- | --- | --- | --- | --- |
| 18 Feb 2026 | 1 Ramadan 1447 | 1 Ramadan | 2 Ramadan | Moon seen that evening |
| 19 Feb 2026 | 2 Ramadan 1447 | 2 Ramadan | 3 Ramadan | 1 Ramadan |

The first three columns are what Node 22 returns. Saudi Arabia started on 18 February and Pakistan on 19 February. "Subtract one day" is a common fix and it is wrong too, because the gap is not the same every month.

- `islamic-umalqura` is Saudi Arabia's calendar. It is an **estimate** for Pakistan and nothing more.
- `islamic` without a variant can mean different things in different engines. Always name the exact calendar.
- PHP's `IntlDateFormatter` uses the same kind of tables, so agreement between PHP and JavaScript proves nothing about Pakistan.

## 2. Keep announced month starts in a table

```sql
CREATE TABLE hijri_months (
  hijri_year SMALLINT UNSIGNED NOT NULL,
  hijri_month TINYINT UNSIGNED NOT NULL,
  starts_on DATE NOT NULL UNIQUE,
  confirmed TINYINT(1) NOT NULL DEFAULT 0,
  source VARCHAR(255) NULL,
  updated_at DATETIME NOT NULL,
  PRIMARY KEY (hijri_year, hijri_month)
);
```

1. Fill the coming months with estimates, `confirmed = 0`.
2. After each announcement a person sets the date, `confirmed = 1`, and pastes the source link.
3. If a month moves, check the later **unconfirmed** months too. Confirmed rows stay.

To get a date, take the last month that started on or before the day:

```js
/** months: [{ year, month, startsOn: '2026-02-19', confirmed: true }] sorted by startsOn */
export function hijriFor(isoDate, months) {
  const start = months.findLast((m) => m.startsOn <= isoDate);
  if (!start) return null;
  const day = Math.round((Date.parse(isoDate) - Date.parse(start.startsOn)) / 86400000) + 1;
  if (day > 30) return null; // the next month is missing from the table
  return { year: start.year, month: start.month, day, confirmed: start.confirmed };
}
```

Return `null` when the table has a hole. "33 Shaban" on a live page is worse than no date.

**Check on every save:** the distance between two month starts is 29 or 30 days. Any other number is a typing error or a missed month.

A single "adjust by -1, 0 or +1 day" setting is acceptable for a small site that shows only today's date. It corrects today and damages every past date, so do not use it where old dates are shown.

## 3. Estimates for the future

```js
export function umalquraEstimate(isoDate) {
  const parts = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura-nu-latn', {
    day: 'numeric', month: 'numeric', year: 'numeric', timeZone: 'UTC',
  }).formatToParts(new Date(`${isoDate}T12:00:00Z`));
  const get = (type) => Number(parts.find((p) => p.type === type).value);
  return { year: get('year'), month: get('month'), day: get('day') };
}
```

Use noon UTC and `timeZone: 'UTC'` for pure dates. Midnight plus a local zone moves the date by one, which looks exactly like a moon sighting problem and wastes hours.

Label estimates in the interface: "Expected 1 Ramadan, subject to moon sighting", or in Urdu "چاند نظر آنے پر". Do this for Eid holidays, course dates and sale campaigns.

## 4. When does the day change?

In the Islamic calendar the day begins at sunset. Many websites show one Hijri date for the whole civil day. Choose with the user:

- Whole civil day: simple, and enough for a website header.
- After Maghrib: right for religious apps. The first Taraweeh and nights such as Shab-e-Barat fall on the evening **before** the civil date in the table. Reminders for nights need this rule.

Write the choice in a code comment, or someone "fixes" it later.

## 5. Store and compute

- The Gregorian date is the record. The Hijri date is a view. Store both only when a document shows both, such as a nikah record. Then keep the Hijri value **as printed** and never recalculate it.
- Yearly events (Eid, 12 Rabi ul Awal, a death anniversary) are saved as Hijri month and day, and resolved each year from the table. A Hijri year is about 354 days, so an event can fall twice in one Gregorian year.
- An event on the 30th needs a rule for months with 29 days. Ask, then use the 29th or the 1st.
- Show a zakat reminder as information on the date the person chose, not as a ruling.
- Public holidays are a third thing. The government's notification decides them, and it can add days. Keep a separate holidays table.

## 6. Show it

Month names in Urdu: محرم، صفر، ربیع الاول، ربیع الثانی، جمادی الاول، جمادی الثانی، رجب، شعبان، رمضان، شوال، ذوالقعدہ، ذوالحجہ.

In Roman text choose one spelling (Ramadan or Ramzan, Dhul Hijjah or Zil Hajj) and keep it on the whole site. Put the names in the translation file and not in code. Names from `Intl` can change between browser versions. A full date reads `1 رمضان 1447ھ`.

## 7. Test

- With a Pakistani table, 19 February 2026 gives 1 Ramadan 1447.
- A server in UTC, in Asia/Karachi and in New York gives the same result for the same date.
- A month start changed by one day updates dates, holiday estimates and unsent reminders. Sent reminders are not sent again.
- A date before the first row, or more than 30 days after the last one, returns `null`.

## Report

Name the calendar used for estimates, who updates the table and from which source, the rule for the day change, which dates are confirmed, and places in the product that still say "expected". Ask before you change published dates or send corrections to users.
