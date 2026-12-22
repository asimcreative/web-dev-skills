---
name: api-rest-design
description: Designs or reviews REST endpoints so resources, methods, status codes and response shapes stay consistent across the whole API. Use when adding endpoints, choosing between PUT, PATCH and POST, 400 and 422 or 401, 403 and 404, modelling an action such as cancel or approve, handling lost updates or long jobs, or when clients complain that every endpoint behaves differently. For error bodies alone see api-error-format; for paging see api-pagination-filtering.
license: MIT
---

# REST API design

Most API pain is not a broken rule. It is the fifth endpoint doing things differently from the first four, or a response that copies a database table and can never change again.

## 1. Read before designing

- List the existing routes, and open three real responses. Note naming case, envelope, date format, ID type, error shape and paging style.
- **An existing convention beats a better one.** Match it, and tell the user what you would change in the next version. Two styles in one API cost clients more than one imperfect style.
- Write down who calls the API and what each caller does on one screen or in one job. Design from those tasks, not from the tables.

## 2. Model the resources

Plural nouns, stable public IDs, nesting at most one level deep. If a child has its own ID, address it directly (`/invoices/9`), and nest only the list (`/customers/4/invoices`).

Actions are where designs drift. Choose like this:

| The action | Model it as | Example |
| --- | --- | --- |
| Only changes plain fields | `PATCH` on the resource | `PATCH /products/7` |
| Has rules, side effects or its own data (reason, actor, time) | `POST` to a sub-resource that records it | `POST /orders/7/cancellation` |
| Runs long or can fail later | `POST` that creates a job | `POST /exports`, then `GET /exports/3` |
| Only reads, with input too large or private for a URL | `POST /orders/search`, or `QUERY` | see below |

Do not let clients `PATCH {"status": "paid"}`. It hides a business operation inside a field update, so rules and permission checks get skipped.

`QUERY` (RFC 10008) is a safe, idempotent method with a body. Use it only when you have confirmed that every proxy, framework and client in the path passes it through. From a browser on another origin it always triggers a CORS preflight.

## 3. Decide the status code once

| Situation | Code |
| --- | --- |
| Created | 201 with `Location` and the created resource |
| Accepted, work continues later | 202 with `Location` of a status resource |
| Success with nothing to say | 204 and no body at all |
| Body is not parsable, or a parameter has the wrong form | 400 |
| Body parses but breaks a validation rule | 422 (400 is fine if the API already uses it) |
| No valid credentials | 401 with `WWW-Authenticate` |
| Known caller, not allowed | 403 |
| Caller must not learn that the record exists | 404, the same as for a missing one |
| Valid request, but the current state forbids it (already shipped) | 409 |
| `If-Match` does not match | 412 |
| `If-Match` is required and missing | 428 |
| Too many requests | 429 with `Retry-After` |
| A service you depend on failed or timed out | 502 or 504, not 500 |

- Never return 200 with `"success": false`. Monitoring, caches and retry code all read the status line.
- An empty list is 200 with an empty array, not 404.
- A repeated `DELETE` may return 204 or 404. Pick one. Clients must treat both as done.

## 4. Fix the response rules

- **IDs as strings.** JavaScript loses precision above 2^53, and you can change the ID type later.
- **Money** as an integer in the smallest unit, or a decimal string, always beside a currency code. Never a float.
- **Time** as RFC 3339 in UTC (`2026-11-04T09:30:00Z`). A calendar date with no time, such as a birthday, stays `2026-11-04`.
- **Null or absent:** choose one meaning for each. In JSON Merge Patch (RFC 7396) `null` means delete the field, so "not sent" and "sent as null" must be told apart in the update code.
- **Lists** are always wrapped in an object (`{"data": [], "next_cursor": null}`), so paging can be added without breaking anyone.
- **Objects that may be empty:** PHP encodes an empty array as `[]`. Cast to an object where clients expect `{}`.
- **Enums:** document that new values may appear, and that clients need a default branch.
- Build responses from an explicit list of fields. Returning the model directly publishes every column added later, including private ones.

## 5. Cover the cases that are usually forgotten

- **Lost updates.** Two people edit the same record and the last save wins silently. Return an `ETag`, require `If-Match` on `PUT` and `PATCH`, and do the version check inside the `UPDATE` itself (`WHERE id = ? AND version = ?`, then check affected rows). Checking first and updating afterwards leaves the race open.
- **Retried creates.** A client that times out sends the `POST` again. Accept an `Idempotency-Key` wherever a duplicate costs money.
- **Ownership.** Look the record up through the caller's scope (`$user->orders()->findOrFail($id)`), not globally with a check afterwards.
- **Writable fields.** Allowlist them for each endpoint, or a client can send `role` or `price`.
- **Bulk writes.** Decide between all-or-nothing and per-item results. For per-item, return 200 with a result for every input item in the same order, each with its own status and error.
- **Size limits** on the body, on array lengths and on `limit`.

## 6. Prove it

Run each case against a development server and compare the status, headers and body:

```bash
BASE=http://localhost:8000/api
curl -sS -i "$BASE/orders/999999" -H "Authorization: Bearer $TOKEN" -H 'Accept: application/json'
curl -sS -i "$BASE/orders" -H 'Accept: application/json'
curl -sS -i -X POST "$BASE/orders" -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' -d '{bad'
curl -sS -i -X PATCH "$BASE/orders/7" -H "Authorization: Bearer $OTHER_USER_TOKEN" -H 'Content-Type: application/json' -d '{"note":"x"}'
```

Expect 404, 401, 400, then 403 or 404. An HTML page, a redirect to a login form or a 500 in any of them is a finding.

## Report

Give a table of endpoints (method, path, purpose, success code, error codes, who may call it), one example request and response each, and the conventions you followed. List separately where the existing API is inconsistent. Do not change the behaviour of an endpoint that is already in use without the user's approval.
