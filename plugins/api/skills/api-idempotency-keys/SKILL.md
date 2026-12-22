---
name: api-idempotency-keys
description: Adds Idempotency-Key support so a retried POST never charges, orders or sends twice, on the server and in the client that calls it. Use when a timeout or double tap creates duplicate payments or orders, when mobile clients retry on weak networks, when an endpoint must be safe to repeat, or when handling 409 and 422 answers for a reused key. Framework-neutral; laravel-idempotent-checkout covers a full Laravel checkout.
license: MIT
---

# Idempotency keys

A client that gets a timeout cannot know whether the server did the work. A key lets it ask again safely. The version that breaks in production checks for the key, finds nothing, and then does the work: two requests arriving together both find nothing.

## 1. Decide where it belongs

- Needed: `POST` endpoints that move money, create orders, send messages or reserve stock.
- Not needed: `GET`, `PUT` and `DELETE`, which are already safe to repeat if written properly.
- Often better: a natural unique key. `UNIQUE (cart_id)` on orders stops duplicates even from clients that send no key. Use both where you can.

## 2. Agree the contract

| Case | Answer |
| --- | --- |
| Header missing where it is required | 400 |
| New key | Do the work |
| Same key, same request, finished | The stored status and body, with a marker header such as `Idempotent-Replayed: true` |
| Same key, same request, still running | 409, with `Retry-After` |
| Same key, different request | 422 |

These codes follow the IETF draft for the `Idempotency-Key` header, which is not an RFC yet. In the draft the value is a quoted string (`Idempotency-Key: "8e03..."`), while many existing clients send it without quotes. Accept both and strip the quotes. Limit the length (255 is common) and document how long keys are kept.

## 3. The table

```sql
CREATE TABLE idempotency_keys (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  account_id BIGINT UNSIGNED NOT NULL,
  idem_key VARCHAR(255) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  request_hash CHAR(64) NOT NULL,
  state VARCHAR(10) NOT NULL DEFAULT 'running',
  locked_until BIGINT NOT NULL,
  response_code SMALLINT NULL,
  response_body MEDIUMTEXT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY account_key (account_id, idem_key),
  KEY created_at (created_at)
);
```

- **The unique index is the lock.** Everything else is convenience.
- **Scope by account.** Without `account_id`, one customer can receive another customer's stored response.
- **Binary collation.** With a case-insensitive one, `abc` and `ABC` are the same key.
- `request_hash` covers the method, path and body, so a key reused on another endpoint is caught.

## 4. Claim first, then work

```php
function claimKey(PDO $db, int $accountId, string $key, string $requestHash, int $lockSeconds = 60): array
{
    $now = time();
    try {
        $db->prepare('INSERT INTO idempotency_keys (account_id, idem_key, request_hash, locked_until) VALUES (?, ?, ?, ?)')
            ->execute([$accountId, $key, $requestHash, $now + $lockSeconds]);
        return ['action' => 'run', 'id' => (int) $db->lastInsertId()];
    } catch (PDOException $e) {
        if ((string) $e->getCode() !== '23000') {
            throw $e;
        }
    }

    $find = $db->prepare('SELECT * FROM idempotency_keys WHERE account_id = ? AND idem_key = ?');
    $find->execute([$accountId, $key]);
    $row = $find->fetch(PDO::FETCH_ASSOC);

    if ($row === false) {
        return ['action' => 'busy'];
    }
    if (!hash_equals($row['request_hash'], $requestHash)) {
        return ['action' => 'mismatch'];
    }
    if ($row['state'] === 'done') {
        return ['action' => 'replay', 'code' => (int) $row['response_code'], 'body' => $row['response_body']];
    }
    if ((int) $row['locked_until'] > $now) {
        return ['action' => 'busy'];
    }

    $take = $db->prepare('UPDATE idempotency_keys SET locked_until = ? WHERE id = ? AND state = ? AND locked_until = ?');
    $take->execute([$now + $lockSeconds, $row['id'], 'running', $row['locked_until']]);
    return $take->rowCount() === 1 ? ['action' => 'recover', 'id' => (int) $row['id']] : ['action' => 'busy'];
}
```

Order of work in the handler:

1. Authenticate and validate. Do not store a key for a 400, 401, 403, 422 or 429: the client will correct the request and send it again.
2. Claim the key **and commit**. If the claim sits inside the long business transaction, a second request waits on the index instead of getting a quick 409.
3. Do the work. Save the business rows and set `state = 'done'` with the response **in one database transaction**, so there is never an order without a stored answer.
4. If the work failed before any side effect, delete the key so the client can retry. If you are not sure, leave it as `running`.

The lock time must be longer than the request can run. Set it above the server's own timeout.

## 5. The hard case: a crash after the outside call

The server charges the card and dies before saving. When the lock expires, `claimKey` returns `recover`. **Do not simply run the work again.**

- Send the payment provider its own idempotency key derived from yours (for example `order-` plus the row ID), and store it before the call. Repeating the call with the same key then returns the first result, as long as the provider still remembers the key. Check how long that is.
- After that period, look the payment up at the provider by your reference, and only then decide.
- If the provider supports neither, mark the row for a person to check. A delayed order is cheaper than a double charge.

A key on your API gives no protection for side effects that ignore it, such as an email sent before the transaction commits. Send those after the commit, from an outbox or queue.

## 6. The client side

- Create the key when the user starts the action (when the checkout page opens or the draft is made), and store it with the draft. A new key on every click protects nothing.
- Keep the same key and the same body for every retry, including after an app restart.
- Make a new key when the user changes the cart or starts a new payment on purpose.
- Retry on network errors, 409 with a wait, 429, 502, 503 and 504, with growing delays. Do not retry a 422 with the same key.
- Use a random UUID. Do not put an email address or phone number in it.

## 7. Clean up

Delete finished keys after the published period, in small batches by `created_at`. 24 hours is common, but it must be longer than your slowest client keeps retrying: an app that was offline for the weekend needs more. Never delete `running` rows without looking at them; each one is an unknown outcome.

Stored bodies can hold personal data, so apply the same access and retention rules as for the original table.

## 8. Prove it

```bash
KEY=$(uuidgen)
for i in $(seq 1 20); do
  curl -s -o /dev/null -w '%{http_code}\n' -X POST "$BASE/orders" \
    -H "Authorization: Bearer $TOKEN" -H "Idempotency-Key: $KEY" \
    -H 'Content-Type: application/json' -d '{"sku":"A1","qty":1}' &
done | sort | uniq -c
```

`php artisan serve` and `php -S` handle one request at a time by default, so this test proves nothing there. Use the real web server. Then count rows: exactly one order. Also test the same key with a changed body, the same key from another account, and killing the process between the outside call and the save.

## Report

State which endpoints need a key, the contract table, how long keys are kept, the result of the parallel test with row counts, and what happens after a crash. Run load or payment tests only against a test environment, and ask before making the header required for existing clients: that breaks those who do not send it.
