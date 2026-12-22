---
name: shopify-bulk-operations
description: Exports or changes very large Shopify data sets with bulkOperationRunQuery, bulkOperationRunMutation, staged uploads and JSONL, including enablement, polling and row-level error checks. Use when paging a catalogue takes hours or hits rate limits, when a bulk operation is stuck, returns "access denied", has a null url or COMPLETED with missing records, or when importing thousands of products, prices or metafields.
license: MIT
---

# Shopify bulk operations

Two mistakes cause most of the damage here: treating `COMPLETED` as "every row worked", and loading a two gigabyte result file into memory. The API runs the job; checking it is your work.

## 1. Is bulk the right tool?

| Situation | Use |
| --- | --- |
| Under a few thousand records, answer needed now | Normal paged queries |
| Full export, or any connection above 25,000 rows | Bulk query |
| The same mutation for thousands of rows | Bulk mutation |
| Rows that must run in a fixed order | Normal calls in a queue, because bulk rows have no order |
| One product with many variants | `productSet` or the `productVariantsBulk` mutations |

## 2. Preconditions people miss

- **Turn on access.** In the Dev Dashboard, under the app's **Settings > Access requests**, "Bulk queries" and "Bulk mutations" are two separate switches. They lapse after 31 days without use, so a quarterly job can fail with an access error although nothing changed.
- **IP allowlist.** Public apps need one before they can run bulk operations.
- **Scopes** for every object in the query, and protected customer data access for customer fields.
- **Concurrency.** From API version `2026-01` up to five operations of each type can run per app and shop. Earlier versions allow one. Queue your jobs per shop.
- Run the query with `first: 5` as a normal call first. Its error messages are far better than those of a failed bulk job.

## 3. Export

```graphql
mutation Export($query: String!) {
  bulkOperationRunQuery(query: $query) {
    bulkOperation { id status }
    userErrors { field message }
  }
}
```

Save the operation ID with your own job record at once. Then wait for the `bulk_operations/finish` webhook **and** poll slowly as a backup, because webhook delivery is not guaranteed:

```graphql
query Status($id: ID!) {
  bulkOperation(id: $id) {
    status errorCode objectCount fileSize url partialDataUrl completedAt
  }
}
```

- `currentBulkOperation` is deprecated. Ask by ID.
- `url` is null when nothing matched. That is a valid empty result, not an error.
- On failure `partialDataUrl` holds what was read so far. Never treat it as a full export.
- Result links are signed and expire after a week. Download on completion, and do not log or share the link.

## 4. Read JSONL one line at a time

Nested objects are not nested in the file. Each child is its own line with a `__parentId`:

```text
{"id":"gid://shopify/Product/1","title":"Lamp"}
{"id":"gid://shopify/ProductVariant/11","sku":"L-1","__parentId":"gid://shopify/Product/1"}
{"id":"gid://shopify/ProductVariant/12","sku":"L-2","__parentId":"gid://shopify/Product/1"}
```

```js
import { createReadStream } from 'node:fs';
import { createInterface } from 'node:readline';

export async function* readJsonl(path) {
  const lines = createInterface({ input: createReadStream(path, 'utf8'), crlfDelay: Infinity });
  let number = 0;
  for await (const line of lines) {
    number += 1;
    if (line.trim() === '') continue;
    try {
      yield { number, row: JSON.parse(line) };
    } catch {
      throw new Error(`Line ${number} is not valid JSON: the download is probably cut short`);
    }
  }
}
```

Write rows into staging tables keyed by `id` and `__parentId`, then join. That works for any size and any order. Compare the number of lines with `objectCount` before using the data.

## 5. Import

1. **Build the file.** One line per call, each holding the variables of the mutation. For `productUpdate(product: $product)` a line is `{"product":{"id":"gid://shopify/Product/1","title":"Lamp"}}`. Limit: 100 MB per file. Split larger jobs.
2. **Ask for a target** with `stagedUploadsCreate`: resource `BULK_MUTATION_VARIABLES`, MIME type `text/jsonl`, method `POST`.
3. **Upload** as multipart form data. Send every returned parameter unchanged and put `file` last, because fields after it are ignored.
4. **Run** `bulkOperationRunMutation` with the mutation text and `stagedUploadPath`, which is the value of the returned `key` parameter, not the full URL.
5. **Read the result file.** Each line belongs to one input row and has either data, `userErrors` or errors.

```graphql
mutation Import($mutation: String!, $path: String!) {
  bulkOperationRunMutation(mutation: $mutation, stagedUploadPath: $path) {
    bulkOperation { id status }
    userErrors { field message }
  }
}
```

Keep your own source key in each record (a SKU or a metafield such as `$app:source_id`), so that failed rows can be matched and sent again without creating duplicates. For mutations that support `@idempotent`, put the key in each line and reuse it when that line is retried.

## 6. Reconcile

| Check | How |
| --- | --- |
| Rows sent equals rows answered | Line count of input against output |
| Failed rows | Lines with a non-empty `userErrors` or an `errors` key |
| Real state | Bulk query the changed fields afterwards and compare with the source |
| Side effects | Webhook volume, Flow runs, and inventory or price changes in other apps |

Write failed rows to a new JSONL file with the reason beside it, fix the cause, and run only that file.

## 7. Traps

- `first`, `cursor` and `pageInfo` are ignored in a bulk query. A test limit that you leave in does not limit anything.
- A query must finish within 10 days and a mutation within 24 hours. Splitting by date or vendor also makes a retry cheaper.
- Changing the uploaded file while the job runs corrupts it. Write a new file.
- Cancelling is not a rollback. Rows already processed stay changed.
- A bulk price or product update fires a webhook for each record. Warn owners of connected systems first.
- Large stores on plans below Plus have a daily limit on new variants. Creation stops partway, so spread it over days.

## Report

State the operation IDs, rows sent, succeeded and failed with reasons, the check against live data, and where the backup export is. Before any bulk mutation on a live store, take that export, run ten rows, show the before and after, and get the user's explicit approval for the full file.
