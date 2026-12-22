---
name: api-versioning
description: Changes a live API without breaking existing clients, and retires old versions safely. Use when renaming or removing a field, changing a type, default or validation rule, deciding between URL, header or date versioning, planning v2, adding Deprecation and Sunset headers, or when a mobile app or partner broke after an API release. Also use to judge whether a pull request is a breaking change.
license: MIT
---

# API versioning

A new version is the expensive answer. Every version you publish must be tested, patched and supported until its last client leaves. Most changes can be made inside the current version if they are done in the right order.

## 1. Know the clients

Before judging risk, find out who calls the endpoint. Web clients deployed with the API can change today. Installed mobile apps keep calling old code for years. Partners change when their own schedule allows.

If the logs cannot show calls by client and version, add that first: API key or client ID, app version header, route and status. Without it you can never prove that an old version is unused.

## 2. Classify the change

| Change | Breaking? |
| --- | --- |
| New endpoint, new optional request field | No |
| New response field | No for tolerant clients, yes for strict generated ones. Check. |
| Remove or rename a field, change its type or unit | Yes |
| A field that was never null can now be null | Yes |
| New enum value in a response | Often. Clients with a closed `switch` crash. |
| New required request field, or stricter validation | Yes |
| New default sort or default page size | Yes, silently |
| Different status code or error `type` for the same case | Yes |
| Same shape, different meaning (net becomes gross) | Yes, and the worst kind because nothing fails |
| ID format changes from number to string | Yes |
| Slower responses or lower limits | Can be. Clients have timeouts. |

`oasdiff breaking old.yaml new.yaml` finds the structural ones. It cannot see changed meaning, so read the diff yourself too.

## 3. Prefer expand and contract

To rename `name` to `full_name` with no new version:

1. **Expand.** Return both fields. Accept both on input. If a request sends both with different values, reject it with a validation error instead of picking one.
2. **Announce.** Changelog, direct message to known clients, and `deprecated: true` on the field in the spec.
3. **Measure.** Writes can be counted by the field they send. Reads cannot: the server does not know which response fields a client uses. For reads, rely on client versions, or let clients opt in to the new shape.
4. **Contract.** Remove the old field only when usage is zero or the published date has passed.

For a new meaning, use a new field name. Never change what an existing field means.

## 4. If a version is really needed

| Scheme | Good for | Cost |
| --- | --- | --- |
| `/v2/orders` in the path | Public APIs, easy to test, route and cache | Links are split between versions |
| Date header with a default pinned per account | Many small changes over years | Needs a layer that converts responses between versions |
| Media type in `Accept` | Rarely worth it | Hard to use from a browser; caches need `Vary` |

Follow the scheme already in use. Then:

- Version the outside only. Keep one service layer and one database, and put the difference in request and response mappers. Copying controllers for v2 means every security fix is made twice.
- Pin the version at first use. A client that sends no version gets the version it started with, never "latest".
- Webhook payloads need a version too. Let each endpoint choose, and keep sending the old shape until it switches.
- Use whole versions (`v1`, `v2`) in the path. A minor number there forces clients to move for changes that do not affect them.
- Write the migration guide before release: a before and after for every breaking change.

## 5. Retire an old version

Send these headers on every response of the old version:

```text
Deprecation: @1798675200
Sunset: Wed, 30 Jun 2027 23:59:59 GMT
Link: <https://developer.example.com/migrate-v2>; rel="deprecation"; type="text/html"
```

`Deprecation` (RFC 9745) is a Unix timestamp with `@` in front. `Sunset` (RFC 8594) is an HTTP date, and it must not be earlier than the deprecation date. The formats differ, and mixing them up is a common mistake.

```php
$response->headers->set('Deprecation', '@'.strtotime('2026-12-31 00:00:00 UTC'));
$response->headers->set('Sunset', gmdate('D, d M Y H:i:s', strtotime('2027-06-30 23:59:59 UTC')).' GMT');
```

Few clients read headers, so also:

1. Contact the owners of the keys that still call it. Send each one their own endpoints and counts.
2. Run short planned outages (brownouts) before the final date, announced in advance. They find the integrations nobody remembers.
3. After the date, answer 410 with an error body that links to the guide. Do not redirect to v2: the shapes differ, and the client would misread the data.
4. Remove the code only after the 410 has been live for a while without complaints.

For mobile apps, ship a "please update" screen that the API can trigger **before** you need it. An app installed without that handling cannot be told.

## 6. Prove it

- Keep saved requests and responses from the old version as tests, and run them against the new code. Compare the full body, not only the status.
- Run the oldest supported mobile build against staging.
- Watch 4xx rates per client for a day after release. A jump for one client means you broke it, whatever the table says.

## Report

List each change with its class, the clients affected, the plan by release, the headers and dates chosen, and the measurement that will allow removal. Switching off a version or running a brownout affects other people's systems: get the user's approval and the date in writing first.
