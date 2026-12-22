---
name: api-integration-debug
description: Finds why a call to a third-party API fails, by capturing the exact request, repeating it outside the application and narrowing the fault to network, TLS, credentials, payload or the provider. Use for cURL error 6, 7, 28, 35, 52, 56 or 60, "SSL certificate problem", 401 or 403 with a key that looks right, 400 without a reason, a call that works in Postman but not in code, on a laptop but not on the server, or that fails only sometimes.
license: MIT
---

# Debugging a third-party API call

Time is lost by editing code before anyone has seen the real request. What the code seems to send and what leaves the server are often different. Get the bytes first.

## 1. Collect the facts

- Did it ever work? If yes, what changed: a deploy, a key, a certificate, the server, the provider's version?
- Does it fail always, sometimes, or only for some records? Note the exact time and time zone of one failure.
- What does the provider's status page and changelog say for that time?
- Which environment and account does the key belong to?

Check whether the code hides the answer. Common culprits: a `catch` that logs only "request failed", an HTTP client that shortens the error body (Guzzle cuts the message it puts in the exception; read `$e->getResponse()->getBody()` instead), and code that never checks the status.

## 2. Capture one failing request

Log these for one failing call: method, full URL, headers, body, status, response headers, response body, duration. Replace the secret with its first four and last four characters and its **length**. The length alone finds many errors, such as an extra line break.

Look for a request ID in the response headers (`x-request-id`, `request-id`, `cf-ray` and similar). Support will ask for it.

## 3. Repeat it outside the application, from the same server

```bash
curl -sS -v --max-time 30 -X POST 'https://api.example.com/v1/orders' \
  -H "Authorization: Bearer $API_KEY" -H 'Content-Type: application/json' \
  --data-binary @body.json \
  -w '\nstatus=%{http_code} dns=%{time_namelookup} connect=%{time_connect} tls=%{time_appconnect} first_byte=%{time_starttransfer} total=%{time_total} ip=%{remote_ip}\n'
```

`-v` prints the `Authorization` header, so clean the output before sharing it. If the call creates something, such as a payment or a message, use the provider's test environment, or repeat a harmless `GET` with the same key.

| Result | Where the fault is |
| --- | --- |
| curl fails in the same way | Network, credentials, payload or provider. Continue with step 4 |
| curl works, the code fails | The code sends something different. Compare the two requests line by line |
| Works from a laptop, fails from the server | Outgoing firewall, IP allowlist, DNS, old CA certificates, or a different key in that environment |

To see what the code really sends, point its base URL at a local server that prints requests, and compare.

## 4. Narrow it down

**No HTTP status at all:**

| curl error | Meaning | Check |
| --- | --- | --- |
| 6 | Host not found | Typo or stray space in the URL, DNS on the server, container network |
| 7 | Connection refused or blocked | Port, firewall. Shared hosting often blocks unusual outgoing ports |
| 28 | Timeout | Use the timings above. Slow at connect: firewall or a broken IPv6 route (try `-4`). Slow at first byte: the provider, or a too heavy request |
| 35 | TLS handshake failed | Old OpenSSL, a missing client certificate, or a proxy in between |
| 60 | Certificate not trusted | Old CA bundle, wrong server clock, or the provider sends an incomplete chain |
| 52, 56 | Connection closed early | Provider or proxy dropped it: body too large, blocked address, or an idle connection reused too late |

For error 60, fix the CA bundle (`curl.cainfo` and `openssl.cafile` in `php.ini`, or the system's `ca-certificates` package). **Never set `CURLOPT_SSL_VERIFYPEER` to false.** That sends the key to anyone who can sit in the middle.

**401 or 403 with a "correct" key:**

- Test key against the live URL, or the other way round.
- A line break or space from copying, or quotes that became part of the value.
- The application still has an old value: cached configuration (`php artisan config:clear`), a queue worker not restarted, or a different `.env`.
- Wrong scheme: `Bearer`, `Basic`, `Token` or a custom header. For Basic it is `base64(user:password)`, and some APIs want an empty password after the colon.
- A redirect to another host. HTTP clients drop the `Authorization` header there. Call the final URL directly.
- Signed requests: server clock off by minutes (`date -u`), a different parameter order or encoding, or signing a body that is encoded again afterwards.
- 403 as an HTML page means a firewall or CDN in front of the API. Often the cause is a missing `User-Agent` or the server's IP address, not the key.

**400 or 422:**

- Read the whole response body.
- `Content-Type` does not match the body: a form sent as JSON, or JSON encoded twice (the body starts with `"{`).
- PHP sends `[]` where `{}` is expected, `"10"` where `10` is expected, or `null` for a field that should be left out.
- Date without a time zone, amount in the wrong unit, phone number without a country code.
- Text that is not valid UTF-8: `json_encode` returns `false`, and an empty body is sent.
- A redirect (301 or 302) turned the `POST` into a `GET`. Typical signs: `http://` or a missing or extra trailing slash in the URL.

**404 on a URL that exists:** wrong version in the path, wrong region, or the record belongs to another account. Many APIs answer 404 instead of 403.

**200, but nothing happens:** the error is inside the body, the work is asynchronous and fails later, or you are looking at the test account.

## 5. Failures that come and go

Collect at least 20 failures and look for what they share: one server of several, one time of day (cron jobs on the full hour), one large customer, special characters, a duration just above a timeout.

- Failures after a quiet period: a reused connection the other side had closed. Retry once on a new connection if the call is safe to repeat.
- Failures under load: rate limits, too few free ports or connections, or a slow provider that fills your PHP workers.
- Different address on each try: `curl -v --resolve api.example.com:443:203.0.113.10 https://api.example.com/health` tests a single one.

## 6. Fix it so the next failure explains itself

- Set a connect timeout (about 5 seconds) and a total timeout that is shorter than the caller's own limit.
- Raise an error for every unexpected status, with the status, the provider's error code, its request ID and the first 500 characters of the body.
- Remove secrets and personal data from logs.
- Add a test that uses the saved failing response.

## 7. If it is the provider

Send them: request ID, exact time in UTC, endpoint, your outgoing IP address, the curl command without the key, the response, and what you already excluded. Such a ticket gets an engineer; "your API is not working" gets a link to the docs.

## Report

State the cause in one sentence, the evidence (the request before and after), the fix, whether data was lost in the meantime and how to send it again, and what will show the problem next time. If a full key appeared in a log, ticket or chat, tell the user to replace it. Ask before repeating failed calls that charge money or send messages.
