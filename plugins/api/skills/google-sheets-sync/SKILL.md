---
name: google-sheets-sync
description: Syncs a database or application with Google Sheets, one-way or two-way, without overwriting people's edits, losing leading zeros or running into quotas. Use for "The caller does not have permission", 429 on read or write requests, duplicated or shifted rows, dates that arrive as 45123, phone numbers without the first zero, changes that jump back, or when a client wants to manage products, orders or prices in a spreadsheet.
license: MIT
---

# Google Sheets sync

A sheet is not a database. People sort it, insert rows, rename columns and paste over formulas while your code is running. Most broken syncs address data by row number, or let two sides write the same cell.

## 1. Agree the direction for each column

Ask first whether two-way is really needed. A one-way export, or a one-way import with a "problems" column, solves many cases with a tenth of the risk.

If it is two-way, make a table and let the user confirm it. Every column has **one** owner:

| Column | Owner | On conflict |
| --- | --- | --- |
| `id` | Application, protected in the sheet | Never edited |
| `price`, `note` | Sheet | Sheet wins |
| `stock`, `status` | Application, protected | Application wins |
| `sync_error` | Application | Text for the person editing |

Only when both sides must edit the same column do you need the merge in step 5. Money, stock and payment states should never be decided by a sheet cell.

## 2. Access

- For a server job, use a **service account**. It is a separate user: share the sheet with its email address. "The caller does not have permission" nearly always means this step is missing, or that the organisation blocks sharing outside.
- Give the smallest scope. `spreadsheets` opens every sheet shared with that account. For user logins, `drive.file` limits access to files the user picked or the app created, and avoids the review for sensitive scopes.
- The key file is a password: not in the repository, not in the public folder.
- An OAuth app that is still in "Testing" loses its refresh token after 7 days. This looks like "the sync stops every week".

## 3. Read safely

- Read whole ranges with one `values.batchGet`, never cell by cell.
- **Find columns by header text**, not by position. If a required header is missing, stop with a clear message. Do not guess.
- Ask for `valueRenderOption=UNFORMATTED_VALUE`. Otherwise you get text as displayed, such as `1,200.00` or `Rs 1,200`, which changes with the sheet's language.
- Dates then arrive as a number: days since 30 December 1899, in the sheet's own time zone. Convert, or ask for `dateTimeRenderOption=FORMATTED_STRING` and require one format.
- **Empty cells at the end of a row are missing from the answer.** Rows have different lengths. Fill them up to the header length before use.
- Expect spaces, non-breaking spaces, text in number columns, `#REF!` and `#N/A`. Validate each row alone. Write the problem into `sync_error` and continue with the others.

```js
export function toRecords(values) {
  const [header = [], ...rows] = values ?? [];
  const names = header.map((h) => String(h).trim().toLowerCase());
  for (const name of names) {
    if (name && names.indexOf(name) !== names.lastIndexOf(name)) throw new Error(`Column "${name}" appears twice.`);
  }
  return rows
    .map((row, i) => ({
      rowNumber: i + 2,
      ...Object.fromEntries(names.flatMap((name, c) => (name ? [[name, row[c] ?? '']] : []))),
    }))
    .filter((record) => names.some((name) => name && record[name] !== ''));
}

export function serialToIsoDate(serial) {
  return new Date(Date.UTC(1899, 11, 30) + Math.floor(serial) * 86400000).toISOString().slice(0, 10);
}
```

`rowNumber` is valid only until the next edit in the sheet. Use it at once and never store it. The identity of a row is its `id` column. For a new row without one, the application creates the ID and writes it back.

## 4. Write safely

- `valueInputOption=RAW` stores exactly what you send. `USER_ENTERED` behaves like typing: `03001234567` loses its zero, `1-2` becomes a date, and **a customer name that starts with `=` becomes a formula** that can send data to another site. Use `RAW` for all text that comes from outside, and `USER_ENTERED` only for formulas you wrote yourself.
- Collect all changes into one `values.batchUpdate`. It counts as one request, and is applied completely or not at all. Keep the body under about 2 MB.
- Write only cells that changed, and only columns you own. Rewriting the whole sheet destroys work a person did in the last seconds, and fills the version history.
- **Read again right before writing** and find the row by `id`. If someone sorted the sheet between your read and your write, stored positions put values on the wrong rows. For sheets with much activity, attach developer metadata to the rows, and update by that: it moves with the row.
- `values.append` looks for "a table" near the range and writes after it. A stray note under the data or an empty column can move the target. Give the exact tab and columns, and use `insertDataOption=INSERT_ROWS`.
- After a timeout on append, the rows may already be there. Look for their IDs before trying again.
- Delete rows from the bottom up, or every deletion moves the rows after it. Better: mark them as archived.
- Allow only one sync at a time, with a lock that expires.

## 5. Two-way: compare with the last agreed state

Knowing only "sheet" and "application" does not tell you who changed. Store the last synced value for each row and column, and compare three values:

```js
export function merge(base, sheet, app, owner = 'app') {
  const sheetChanged = sheet !== base;
  const appChanged = app !== base;
  if (!sheetChanged && !appChanged) return { value: base };
  if (sheetChanged && !appChanged) return { value: sheet, writeTo: 'app' };
  if (!sheetChanged && appChanged) return { value: app, writeTo: 'sheet' };
  if (sheet === app) return { value: app };
  return { value: owner === 'app' ? app : sheet, writeTo: owner === 'app' ? 'sheet' : 'app', conflict: true };
}
```

- Bring values to one form first (trim, number, date), or `10` and `"10.00"` cause changes forever.
- Save the new base only after both writes have succeeded.
- Log every conflict with both values, so nobody's edit disappears without a trace.
- **A row missing in the sheet is not a delete.** It can be a filter, a mistake or a half-read. Delete only on an explicit mark, and stop the whole run if more than, say, 10% of the rows are missing.

## 6. When to run, and quotas

The quota is 300 read and 300 write requests per minute per project, and 60 of each per minute **per user**. A service account is one user, so 60 is your real limit. There is no daily limit, and one batch call counts as one. On a 429, wait with growing, random delays. A request may run for 180 seconds at most.

| Trigger | Notes |
| --- | --- |
| Every 5 to 15 minutes | The best default. Simple, and repairs itself |
| Apps Script edit trigger calling your API | Fast. The simple `onEdit` function cannot call services that need authorization, so use an installable trigger. Edits made through the API do not start it. Pasting many cells gives one event |
| Drive push notifications | Say only that the file changed, not what. A channel for a file lives one day at most, so it must be renewed |

With the last two, keep a slow full comparison as a safety net. For a call from Apps Script to your server, send a secret or signature and check it.

Limits of the idea itself: a spreadsheet may hold 20 million cells, but it becomes slow for people long before. Past some ten thousand rows, or with many editors, suggest a small admin page instead.

## 7. Prove it

On a **copy** of the sheet: sort it during a sync, insert a row at the top, rename a header, add a duplicate header, enter text in a number column, leave the last cells empty, enter `=1+1` and `03001234567` as a name and a phone number in the application, change the same row on both sides, delete a row, and stop the job in the middle. Then run the sync twice more: the second run must write nothing.

## Report

Give the column ownership table, trigger and frequency, requests per run compared with the quota, how conflicts and bad rows are shown, the test results, and who must share the sheet with which address. Get the user's approval before the first write to the real sheet and to the real database, and save a copy of both first.
