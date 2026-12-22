---
name: api-webhook-sender
description: Builds the sending side of webhooks, so customers of your application get signed, retried and replayable events. Covers the outbox, signature headers, retry schedule, disabling dead endpoints, secret rotation and blocking calls to private addresses. Use when adding webhooks to a product, when customers report missing or duplicate events, when one slow endpoint blocks all deliveries, or when customer-supplied URLs are called from your server. For receiving webhooks see laravel-webhook-receiver.
license: MIT
---

# Sending webhooks

Posting JSON to a URL is one line. The work is everything after it: the endpoint that is down for a day, the event lost because the database rolled back, and the customer who enters `http://169.254.169.254/` as their URL.

## 1. Promise the right thing

Write these into the docs before coding, because customers will build on them:

- Delivery is **at least once**. The same event can arrive twice, with the same ID.
- Order is **not** guaranteed. Give each event a time and, for changing objects, a version number, so a receiver can ignore older data.
- A 2xx answer within the time limit means received. Everything else is a failure, including redirects.
- How long you retry, and what happens afterwards.

## 2. Design the event

```json
{
  "id": "evt_01JD8Z7KQ2",
  "type": "invoice.paid",
  "api_version": "2026-11-01",
  "timestamp": "2026-11-04T09:30:00Z",
  "data": { "id": "inv_81", "status": "paid", "version": 4 }
}
```

- Name events as a past fact (`invoice.paid`), and let each endpoint choose which types it wants.
- Send a small payload. For sensitive data, send only the ID and let the receiver fetch the rest with its own credentials.
- Payloads are a public contract. Version them like the API, and keep the version fixed per endpoint.

## 3. Record first, send later

1. Write the event row **in the same database transaction** as the business change. If the transaction rolls back, the event disappears with it. If you send directly from the code instead, you either announce things that never happened or lose events when the process dies.
2. A worker creates one delivery row per subscribed endpoint: event ID, endpoint ID, attempt, next attempt time, last status, first part of the response.
3. Workers claim due deliveries (`FOR UPDATE SKIP LOCKED`, or a queue), commit the claim, and then send. Never hold a transaction open during the HTTP call.
4. Limit parallel deliveries **per endpoint**. Otherwise one customer who takes 20 seconds to answer uses all workers, and everyone's events are late.

## 4. Sign the exact bytes

Follow the Standard Webhooks scheme instead of inventing one. Receivers then find ready-made libraries.

```js
import { createHmac } from 'node:crypto';

export function signedHeaders(messageId, body, secrets, now = Date.now()) {
  const timestamp = Math.floor(now / 1000).toString();
  const signatures = secrets.map((secret) => {
    const key = Buffer.from(secret.replace(/^whsec_/, ''), 'base64');
    return 'v1,' + createHmac('sha256', key).update(`${messageId}.${timestamp}.${body}`).digest('base64');
  });
  return {
    'content-type': 'application/json',
    'webhook-id': messageId,
    'webhook-timestamp': timestamp,
    'webhook-signature': signatures.join(' '),
  };
}
```

- Serialize the body **once**, sign that string and send that string. Encoding it again can change key order, slashes or number format, and the signature fails for some events only.
- `webhook-id` stays the same for every retry. The timestamp and signature are new for each attempt, or the receiver's time check rejects late retries.
- One secret per endpoint, 24 to 64 random bytes, in base64 with the `whsec_` prefix. You need the real value to sign, so encrypt it in the database; a hash is not enough.
- **Rotation:** sign with the old and the new secret for a day or so, and send both signatures separated by a space. That is why the function takes a list.
- If customers must not hold a secret that can also create signatures, the scheme has an asymmetric form with Ed25519 (`v2a`).

## 5. Customer URLs are untrusted input

Without protection, your server will call internal services for anyone who can fill in a form.

```js
import dns from 'node:dns';
import https from 'node:https';
import net from 'node:net';

const blocked = new net.BlockList();
for (const [ip, bits] of [['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16],
  ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['224.0.0.0', 3]]) blocked.addSubnet(ip, bits, 'ipv4');
for (const [ip, bits] of [['2001::', 23], ['2002::', 16]]) blocked.addSubnet(ip, bits, 'ipv6');
const globalV6 = new net.BlockList();
globalV6.addSubnet('2000::', 3, 'ipv6');

export function isPublicAddress(address) {
  if (net.isIPv4(address)) return !blocked.check(address, 'ipv4');
  return net.isIPv6(address) && globalV6.check(address, 'ipv6') && !blocked.check(address, 'ipv6');
}

function safeLookup(hostname, options, callback) {
  dns.lookup(hostname, { ...options, all: true }, (error, addresses) => {
    if (error) return callback(error);
    if (!addresses.length || !addresses.every((a) => isPublicAddress(a.address))) {
      return callback(new Error('The webhook host does not resolve to a public address.'));
    }
    return options.all ? callback(null, addresses) : callback(null, addresses[0].address, addresses[0].family);
  });
}

export function deliver(url, headers, body) {
  const target = new URL(url);
  const host = target.hostname.replace(/^\[|\]$/g, '');
  if (target.protocol !== 'https:' || target.username || target.password) throw new Error('Use a plain https URL.');
  if (net.isIP(host) && !isPublicAddress(host)) throw new Error('The address is not public.');

  return new Promise((resolve, reject) => {
    const request = https.request(target, {
      method: 'POST',
      headers: { ...headers, 'content-length': Buffer.byteLength(body) },
      lookup: safeLookup,
      signal: AbortSignal.timeout(20000),
    }, (response) => {
      let text = '';
      response.setEncoding('utf8');
      response.on('data', (chunk) => { if (text.length < 2000) text += chunk; });
      response.on('end', () => resolve({ status: response.statusCode, retryAfter: response.headers['retry-after'], text }));
      response.on('error', reject);
    });
    request.on('error', reject);
    request.end(body);
  });
}
```

- The check happens **at connection time**, inside the lookup. Checking the name first and connecting afterwards lets the DNS answer change in between.
- A literal IP address skips the lookup, so it is checked separately.
- `https.request` does not follow redirects. Keep it so: a redirect can point back inside.
- Block outgoing traffic to private networks at the firewall as well. For larger systems, use an outgoing proxy built for this.
- Do not show the customer the full response from a failed delivery. The first few hundred characters are enough, and it closes another way to read internal pages.

## 6. Retry, then give up on purpose

- Retry timeouts, connection errors, 429 and all other non-2xx answers, with growing gaps and some randomness, over about three days: for example 5 seconds, 5 minutes, 30 minutes, 2 hours, 5 hours, then every 10 to 24 hours. Respect `Retry-After`.
- `410 Gone` means stop: disable the endpoint.
- When an endpoint fails for days, disable it **and tell the customer** by email and in the dashboard. Silent disabling is the most common complaint about webhook systems.
- Keep events for at least 30 days so they can be sent again.

## 7. Give customers a way to help themselves

A log of deliveries (time, status, duration, short response), a "send again" button, a "send test event" button, bulk resend for a time range, and a code sample that verifies the signature with the raw body. This removes most support requests.

## 8. Prove it

1. Verify a signature with a published Standard Webhooks library, not with your own code.
2. Roll back a business transaction: no event may leave.
3. Kill the worker after sending and before saving: the event is sent again with the same ID.
4. Point one endpoint at a server that never answers. Deliveries to other endpoints must stay on time.
5. Try `https://127.0.0.1/`, `https://[::1]/`, a hostname that resolves to `10.0.0.5`, and a public URL that redirects to a private one.

## Report

List the event types, headers, retry schedule, the tables and jobs added, the test results, and the documentation text for customers. Ask before the first delivery to real customer URLs, and before resending past events: receivers may act on them again.
