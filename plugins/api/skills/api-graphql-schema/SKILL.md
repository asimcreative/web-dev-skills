---
name: api-graphql-schema
description: Designs or reviews a GraphQL schema for nullability, connections, mutations with typed errors and safe change, and protects the server with cost limits, batching and authorization in the right layer. Use when adding types or mutations, when queries cause N+1 database calls, when one null wipes out the whole response, when a client can request huge nested lists, or before opening a GraphQL API to the public.
license: MIT
---

# GraphQL schema design

In REST, the server decides what one request costs. In GraphQL, the client does. Most trouble comes from schemas that copy the database, and from servers that accept any query that is valid.

## 1. Is GraphQL the right tool here?

It fits many different clients that read connected data. For one web client with simple screens, or for file uploads, exports and webhooks, REST is less work. If GraphQL is already chosen, go on; if not, say this to the user first.

## 2. Design rules that are hard to change later

**Nullability.** `!` is a promise. If a non-null field fails, the error moves up to the nearest nullable parent and removes everything in between.

- Non-null: IDs, columns that are `NOT NULL`, and lists with their items (`[Order!]!`).
- Nullable: anything from another service, anything that may be hidden by permissions, and links to objects that can be deleted.
- Changing `String` to `String!` in output is safe for clients. The way back is a breaking change. For arguments and input fields it is the other way round. When unsure, start nullable in output.

**Lists.** Every list that can grow uses a connection with a required page size:

```graphql
type Query {
  order(id: ID!): Order
  orders(first: Int!, after: String, filter: OrderFilter): OrderConnection!
}

type OrderConnection {
  edges: [OrderEdge!]!
  pageInfo: PageInfo!
}

type OrderEdge {
  cursor: String!
  node: Order!
}

type PageInfo {
  hasNextPage: Boolean!
  hasPreviousPage: Boolean!
  startCursor: String
  endCursor: String
}

type Mutation {
  cancelOrder(input: CancelOrderInput!): CancelOrderPayload!
}

input CancelOrderInput {
  orderId: ID!
  reason: String
}

type CancelOrderPayload {
  order: Order
  errors: [CancelOrderError!]!
}

type CancelOrderError {
  code: CancelOrderErrorCode!
  message: String!
  path: [String!]
}
```

- Leave `totalCount` out unless someone needs it. Clients will ask for it everywhere, and it can be the slowest part of the query.
- **Mutations:** one per business action (`cancelOrder`, not `updateOrder(status:)`), one `input` argument, and a payload type of its own. Return the changed object so client caches update.
- **Expected failures belong in the payload** ("already shipped"), with a code clients can switch on. The top-level `errors` list is for bugs, bad queries and missing login.
- Name things for the domain, not the tables. No `user_id` fields: expose `customer: Customer`.
- Enum values may be added later. Tell clients to handle unknown ones.
- For "exactly one of these inputs", use an `@oneOf` input object if your library supports it, instead of several nullable arguments and a runtime check.

## 3. Resolvers without N+1

- Batch every lookup by ID or parent ID with a loader, created **per request**. A loader shared between requests mixes the data of different users.
- The batch function must return results in the same order as the keys, with a null for missing ones. Otherwise the wrong customer appears on an order, without any error.
- Lists inside lists (the first 5 items of each of 50 orders) need a window function or a lateral join. A plain `WHERE order_id IN (...) LIMIT 5` is wrong.
- Log the number of SQL queries per operation, and fail a test when a typical screen goes over its number.

## 4. Permissions

Check access in the business layer that loads the object, not in the top-level query only. The same `Customer` can be reached through `order.customer`, `node(id:)` and a mutation payload. For each type, list all the ways to reach it and test the ones that look indirect.

Hiding fields or switching off introspection is not protection. Error messages can still suggest field names.

## 5. Limit what one request can do

Use several together. Depth alone is not enough, because a flat query can be wide.

1. A maximum body size and a maximum number of tokens while parsing.
2. A maximum page size, enforced in the resolver.
3. A cost limit, calculated **after validation and before execution**:

```js
export function queryCost(document, variables = {}, maxPage = 100) {
  const fragments = new Map();
  const known = new Map();
  for (const d of document.definitions) if (d.kind === 'FragmentDefinition') fragments.set(d.name.value, d);

  const pageSize = (field) => {
    const arg = field.arguments?.find((a) => a.name.value === 'first' || a.name.value === 'last');
    if (!arg) return 1;
    const size = arg.value.kind === 'Variable' ? variables[arg.value.name.value] : Number(arg.value.value);
    return Number.isInteger(size) && size >= 0 ? size : maxPage;
  };
  const walk = (set) => set.selections.reduce((sum, node) => {
    if (node.kind === 'InlineFragment') return sum + walk(node.selectionSet);
    if (node.kind === 'FragmentSpread') {
      const name = node.name.value;
      if (!known.has(name)) known.set(name, walk(fragments.get(name).selectionSet));
      return sum + known.get(name);
    }
    return sum + 1 + (node.selectionSet ? pageSize(node) * walk(node.selectionSet) : 0);
  }, 0);

  return Math.max(...document.definitions.filter((d) => d.kind === 'OperationDefinition').map((d) => walk(d.selectionSet)));
}
```

   Validation must run first: it rejects fragments that include themselves, which would make this function loop forever. Give expensive fields (search, totals, calls to other services) a higher cost. Lists without a `first` argument count as one item here, so find those in the schema and fix them. Log real costs for a week before choosing the limit.

4. A time limit for the whole operation, and limits per user by cost, not by request count.
5. **Repeated aliases.** `a1: login(...) a2: login(...)` makes hundreds of password attempts in one request, past any limit that counts requests. Limit such actions inside the resolver, by account and address. Switch off query batching if no client uses it.
6. If only your own clients use the API, accept **only registered queries** (persisted operations). This is stronger than all limits above.

Also block cross-site requests when you use cookies: accept only `application/json` bodies, no mutations by `GET`, or require a custom header.

## 6. HTTP behaviour

Under the GraphQL over HTTP draft, responses with `application/graphql-response+json` use real status codes: 4xx when the request itself is wrong, and 2xx when there is data, even with some field errors. Older clients that ask for `application/json` often expect 200 for everything. So clients must always read `errors`, and monitoring must count them; a 200 rate says nothing.

## 7. Change without versions

Add fields freely. To remove one: mark it `@deprecated(reason: "Use customer")`, measure which clients still select it (log the fields used per operation and client name), contact them, then remove it. GraphQL lets you measure this exactly, unlike REST. Compare the schema with the main branch in the build to catch breaking changes.

## Prove it

- Run the three heaviest real screens and record cost, SQL count and time.
- Send: a very deep query, `first: 100000`, 1,000 aliases, a fragment that includes itself, and a query for another user's object through a nested path. Each must be rejected, or return null with an error, quickly.
- Make one nullable service fail: the rest of the response must still arrive.

## Report

Give the schema change, the nullability decisions that cannot be undone easily, the limits with the numbers behind them, SQL counts before and after, and the permission paths tested. Ask before enforcing a new limit on a live API: run it in log-only mode first and show who would have been rejected.
