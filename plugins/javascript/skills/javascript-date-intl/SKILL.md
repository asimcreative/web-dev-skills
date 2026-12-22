---
name: javascript-date-intl
description: Handles dates, time zones, numbers and currency in JavaScript with Intl, and fixes values that are wrong for some users. Use when a date shows one day early or late, when toISOString changes the day, when a time is off by an hour after a clock change, when "Invalid Date" appears only in Safari, when month arithmetic skips to the wrong month, when a currency loses its decimals, or when server and browser render different dates.
license: MIT
---

# Dates and numbers with Intl

Almost every date bug is a type mistake: a calendar date treated as a moment, or a moment shown in the wrong zone. Name the type first, then choose storage and functions.

## 1. Name the type

| Meaning | Example | Store and send | Never |
| --- | --- | --- | --- |
| Moment that happened | paid at, created at | ISO string in UTC, `2026-03-01T09:30:00Z` | Local time without a zone |
| Calendar date | birthday, invoice date, holiday | `YYYY-MM-DD` as text | A `Date` object |
| Future local event | meeting at 10:00 in Karachi | Local time plus zone name, `Asia/Karachi` | Only UTC. Zone rules can change before the event |
| Duration | 90 minutes | A number with its unit in the name | Two formatted strings |

## 2. Parsing rules that surprise

- `new Date('2026-03-01')` is midnight **UTC**. `new Date('2026-03-01T00:00')` is midnight **local**. In New York the first one displays as 28 February.
- `date.toISOString().slice(0, 10)` gives the UTC day. For local midnight in Karachi it returns yesterday.
- Only ISO 8601 is guaranteed. `'2026-03-01 09:30'`, `'01/03/2026'` and `'1 March 2026'` depend on the engine. Parse the parts yourself.
- Months start at 0 in the constructor: `new Date(2026, 2, 1)` is 1 March.
- `new Date(2026, 0, 31)` plus `setMonth(1)` gives 3 March, not the end of February.
- Adding `24 * 60 * 60 * 1000` is not "tomorrow" on the day clocks change.

For calendar dates, do the math in UTC, where every day has 24 hours:

```js
function parseDay(text) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  if (!m) return null;
  const day = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  return day.toISOString().startsWith(text) ? day : null;
}
const toDay = (date) => date.toISOString().slice(0, 10);

function addMonths(text, count) {
  const day = parseDay(text);
  if (!day) throw new RangeError(`Bad date: ${text}`);
  const last = new Date(Date.UTC(day.getUTCFullYear(), day.getUTCMonth() + count + 1, 0)).getUTCDate();
  return toDay(new Date(Date.UTC(day.getUTCFullYear(), day.getUTCMonth() + count, Math.min(day.getUTCDate(), last))));
}
const daysBetween = (a, b) => (parseDay(b) - parseDay(a)) / 86_400_000;
```

`parseDay` rejects 2026-02-30, which `Date` would turn into 2 March.

Today's date in a business zone, whatever the visitor's device says:

```js
function todayIn(timeZone, now = new Date()) {
  const parts = new Intl.DateTimeFormat('en', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(now);
  const get = (type) => parts.find((p) => p.type === type).value;
  return `${get('year')}-${get('month')}-${get('day')}`;
}
```

## 3. Temporal

`Temporal` has the right types built in: `PlainDate`, `Instant`, `ZonedDateTime`. At the end of 2026 it is in current Chrome, Firefox and Safari and in Node 26, but not in Node 24 or in phones a year or two old. Check the support table for the user's audience. Until then use a polyfill where its size is acceptable, usually on the server. If you need zone arithmetic without it, use a maintained library rather than your own offset table.

## 4. Formatting

```js
const day = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeZone: 'UTC' });
const moment = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Karachi' });
const rupees = new Intl.NumberFormat('en-PK', { style: 'currency', currency: 'PKR', minimumFractionDigits: 2 });
```

- Format a calendar date with `timeZone: 'UTC'` if you parsed it as UTC. That one option removes the off-by-one day.
- Always pass the locale and the zone. The defaults come from the machine, so a server in UTC and a browser in Lahore print different text. In server-rendered React this is a hydration mismatch.
- Build formatters once and reuse them. Creating one per table row is slow.
- `dateStyle` cannot be combined with `year`, `month` or `day`. It throws a `TypeError`.
- For a 24-hour clock use `hourCycle: 'h23'`.
- Decimals follow the currency's locale data. `PKR` prints none by default, so `Rs 1,234,567.50` becomes `Rs 1,234,568`. Set the digits when cents matter.
- Grouping follows the locale: `en-PK` gives 1,234,567 and `en-IN` gives 12,34,567.
- For relative time use `Intl.RelativeTimeFormat`, for lists `Intl.ListFormat`, for plurals `Intl.PluralRules`. Do not glue words together.

**Formatted text is for people only.** Do not parse it, compare it or use it as a key. It may contain a no-break space, and it changes with engine updates. In tests, compare `formatToParts` or normalize spaces.

Reading a typed number is the reverse problem: `Number('1.234,5')` is `NaN`. Use `type="number"` or `inputmode="decimal"` and agree on one input format.

## 5. Money

Intl only formats. Keep amounts as integers in the smallest unit and divide for display. Do not use `toFixed` for rounding: `(1.005).toFixed(2)` is `1.00`.

## 6. Prove it

Run the tests in several zones, since a developer's own zone hides the bug:

```bash
TZ=UTC npm test
TZ=America/New_York npm test
TZ=Asia/Karachi npm test
```

Include the last day of a month, 29 February, the hour of a clock change in a zone that has one, 23:30 local time, and a null value. In the browser, change the zone in the DevTools Sensors panel.

## Report

State the type chosen for each field, where the wrong conversion happened, what is stored now, and the zones tested. If stored data is already wrong by some hours or a day, give a query that counts the affected rows, and get approval before correcting them.
