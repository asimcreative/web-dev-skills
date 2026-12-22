---
name: shopify-admin-graphql
description: Writes Shopify Admin GraphQL calls that stay within the cost limits, catch every kind of error and survive API version changes. Use when a query returns THROTTLED, "query cost exceeds the single query max cost limit", ACCESS_DENIED, a userErrors list or empty data with HTTP 200, when moving from REST to GraphQL, or when paging through products or orders. For whole-catalogue exports or imports use shopify-bulk-operations.
license: MIT
---

# Shopify Admin GraphQL

Shopify answers HTTP 200 for throttled calls, denied fields and rejected mutations. Code that only checks the status saves nothing and logs success. Build the client first, then the queries.

## 1. Pin the version

Use the newest stable version (`2026-10` when this was written; a new one comes each quarter and stays supported for at least 12 months). Two checks prevent silent drift:

- Compare the response header `X-Shopify-API-Version` with the version you asked for. A retired version does not fail, it is answered by the oldest supported one.
- Read the release notes for the versions you skip, and search the code for every removed field.

REST Admin is legacy. New public apps may not use it at all.

## 2. Know the budget

| Plan | Restore rate | Bucket |
| --- | --- | --- |
| Standard | 100 points/s | 2,000 |
| Advanced | 200 points/s | 4,000 |
| Plus | 1,000 points/s | 20,000 |
| Enterprise | 2,000 points/s | 40,000 |

The budget belongs to one app on one store. One query may request 1,000 points at most, on any plan. An object costs 1, scalars are free, a mutation costs 10, and a connection is priced by its `first` value. Nested connections multiply: 50 products with 50 variants and 10 metafields each is over the limit before it runs.

The bucket must hold the **requested** cost, and the difference to the actual cost is refunded. Lowering `first` helps even when few rows come back. Send the header `Shopify-GraphQL-Cost-Debug: 1` to see the cost of each field.

## 3. One client, four error places

```js
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export async function adminGraphql({ shop, token, version, query, variables, tries = 5 }) {
  for (let attempt = 1; ; attempt += 1) {
    const res = await fetch(`https://${shop}/admin/api/${version}/graphql.json`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Shopify-Access-Token': token },
      body: JSON.stringify({ query, variables }),
      signal: AbortSignal.timeout(30_000),
    });
    const body = await res.json().catch(() => ({}));
    const errors = Array.isArray(body.errors) ? body.errors : [];
    const throttled = res.status === 429 || errors.some((e) => e.extensions?.code === 'THROTTLED');

    if (res.ok && !throttled) {
      if (body.errors) throw new Error(`GraphQL: ${JSON.stringify(body.errors)}`);
      return body.data;
    }
    const canRetry = throttled || (res.status >= 500 && !/^\s*mutation\b/.test(query));
    if (!canRetry || attempt >= tries) {
      throw new Error(`Shopify ${res.status}: ${JSON.stringify(body.errors ?? null)}`);
    }
    const cost = body.extensions?.cost;
    const short = cost ? cost.requestedQueryCost - cost.throttleStatus.currentlyAvailable : 0;
    const wait = short > 0 ? short / cost.throttleStatus.restoreRate : 2 ** (attempt - 1);
    await sleep(Math.min(wait, 30) * 1000 + Math.random() * 250);
  }
}
```

`shop` must come from the stored session and match `*.myshopify.com`, because this function sends a token to whatever host it is given.

| Place | Example | Action |
| --- | --- | --- |
| HTTP status | 401 token expired, 402 store frozen, 403 IP not on the allowlist, 423 locked | Refresh once for 401. Pause the shop's jobs for the others. |
| `errors` with THROTTLED | Bucket empty | Wait for the missing points, then retry |
| `errors` with ACCESS_DENIED | Missing scope or protected customer data access | Do not retry; fix the access request |
| `userErrors` in the payload | "Handle has already been taken" | The write did not happen. Show it with the record's ID. |

Every mutation must select `userErrors { field message }`, and the caller must check it each time.

## 4. Retry writes without doubling them

A timeout on a mutation says nothing about whether it ran. For mutations whose docs list `@idempotent`, create a key, save it with the job, then send:

```graphql
mutation Adjust($input: InventoryAdjustQuantitiesInput!, $key: String!) {
  inventoryAdjustQuantities(input: $input) @idempotent(key: $key) {
    userErrors { field message }
  }
}
```

On this inventory mutation the key is required from version `2026-07`, so older code fails after an upgrade. Reuse the key for retries of the same intent. A new UUID per attempt removes the protection. Keys last 24 hours. For other mutations, read the state back before trying again, or use a call that sets a value over one that adds to it.

## 5. Page correctly

- Use `pageInfo { hasNextPage endCursor }` and put `sortKey` in the query. Defaults change between versions.
- For a full scan sort by ID or creation time. Sorting by `UPDATED_AT` or `TITLE` moves rows between pages while you read, so some are skipped.
- When filtering on a date, sort by the same date, or large stores time out.
- One connection returns at most 25,000 objects. Above that, split by date range or use a bulk operation.
- Do not use the highest ID as a sync checkpoint. From 18 January 2027 new IDs no longer increase. Save the last `created_at` or `updated_at`, ask with `>=`, and skip records already handled.
- Store IDs as strings.

## 6. Traps

- **Null can mean denied.** Without protected customer data approval, customer fields come back as null together with an error. Do not save the null over a good value.
- **`productSet` deletes what the list leaves out.** Sending two variants for a product with ten removes eight. The same goes for collections and metafields in that call.
- **An invalid search filter can be ignored**, and then the query matches everything. Check the row count before acting on the results.
- **Array inputs stop at 250 items.**
- **Do not paste the app's live token into an outside tool to test.** The token then sits in another tool's history, and every call made with it spends the same app-and-store budget as production jobs. Test with a development store and its own token.
- **Build queries with variables, never with string joins.** A quote in a product title breaks the call or changes it.

## 7. Prove it

Run the query against a development store and log `extensions.cost`. Then force each path: a wrong handle for `userErrors`, a removed scope for ACCESS_DENIED, and a loop of expensive queries for THROTTLED. A client that has never met these errors has not been tested.

## Report

Give the queries with requested and actual cost, the version used, the scopes needed, how each error type is handled, and the results of the forced failures. Ask for approval before running any mutation on a live store, and show the exact records it will change.
