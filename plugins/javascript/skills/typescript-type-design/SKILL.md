---
name: typescript-type-design
description: Reshapes TypeScript types so impossible states cannot be written, using discriminated unions, branded IDs, exhaustive checks and satisfies, without turning the code into type puzzles. Use when an object has many optional fields and boolean flags, when "Cannot read properties of undefined" happens despite types, when IDs get mixed up, when a new status breaks code silently, or when Omit on a union loses fields. For checking outside data at runtime use typescript-runtime-validation.
license: MIT
---

# Types that make wrong states impossible

Most type bugs are not missing types but types that allow states the program never meant: `loading: true` with an `error`, a paid order without a payment date, a user ID passed where an order ID belongs. The compiler accepted them because the type said they were fine.

## 1. Find the loose types

Look for these signs in the code under review:

- Several booleans that describe one thing: `isLoading`, `isError`, `isDone`.
- Many optional fields where some only make sense together.
- `status: string`, or a union of strings with `switch` statements that have a `default` doing nothing.
- `id: string` or `number` for every entity.
- Money as a floating number without a currency.
- Non-null assertions (`!`) and `as` casts near the places that crash.

List the real states in plain words first. The type should allow exactly those.

## 2. One union instead of flags

```ts
type Order =
  | { status: 'draft'; items: readonly Item[] }
  | { status: 'paid'; items: readonly Item[]; paidAt: Date; paymentId: PaymentId }
  | { status: 'shipped'; items: readonly Item[]; paidAt: Date; paymentId: PaymentId; trackingCode: string }
  | { status: 'cancelled'; items: readonly Item[]; reason: string };

function label(order: Order): string {
  switch (order.status) {
    case 'draft': return 'Not paid yet';
    case 'paid': return `Paid on ${order.paidAt.toLocaleDateString()}`;
    case 'shipped': return `Shipped, tracking ${order.trackingCode}`;
    case 'cancelled': return `Cancelled: ${order.reason}`;
    default: return order satisfies never;
  }
}
```

- Inside each `case` only that state's fields exist, so no `!` is needed.
- `order satisfies never` makes the compiler list every `switch` to update when someone adds a status. A `default` that returns something quietly would hide it.
- Write transitions as functions, `pay(order: Order & { status: 'draft' }, ...)`, so a shipped order cannot be paid again.
- The same pattern fits request state: `idle`, `loading`, `success` with data, `error` with the error.

## 3. IDs and checked values

```ts
declare const brand: unique symbol;
type Brand<T, Name extends string> = T & { readonly [brand]: Name };

type UserId = Brand<string, 'UserId'>;
type PaymentId = Brand<string, 'PaymentId'>;
type Cents = Brand<number, 'Cents'>;

function toCents(value: number): Cents {
  if (!Number.isSafeInteger(value)) throw new RangeError(`Not whole cents: ${value}`);
  return value as Cents;
}

function refund(payment: PaymentId, amount: Cents) { /* ... */ }
```

- A branded value can be created only by a function that checks it. Keep the `as` cast inside that one function.
- Passing a `UserId` to `refund` is now a compile error, though both are strings at runtime.
- Store money as integer minor units, with the currency next to it. Floating arithmetic gives `0.1 + 0.2 !== 0.3`.

## 4. Settings and helpers

- `satisfies` checks a value against a type but keeps its exact literal types:

```ts
type Route = { path: `/${string}`; auth: boolean };

const routes = {
  home: { path: '/', auth: false },
  account: { path: '/account', auth: true },
} satisfies Record<string, Route>;

type RouteName = keyof typeof routes;
```

  With `: Record<string, Route>` instead, `RouteName` would become `string` and typos would pass.
- Prefer `as const` objects or string unions over `enum`. Enums produce runtime code and do not run in Node's built-in type stripping.
- Turn on `noUncheckedIndexedAccess`: `map[key]` and `list[0]` then include `undefined`, which is the truth.
- `exactOptionalPropertyTypes` separates "field missing" from "field set to undefined". It matters for PATCH bodies, where missing means "leave alone".
- Accept `readonly T[]` in parameters. Callers can then pass frozen or shared arrays and you cannot change them by mistake.
- `Omit<Union, 'id'>` collapses a union to the shared fields. Use a distributive version:

```ts
type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;
type NewOrder = DistributiveOmit<Order, 'paymentId'>;
```

## 5. Know where to stop

- Types describe the data; tests check the behavior. Do not encode business rules that need values from the database.
- A type nobody can read is a cost. If a helper type needs a comment longer than itself, a simpler union plus a runtime check is often better.
- Watch compile time: deep conditional and recursive types slow the editor for the whole team. `tsc --extendedDiagnostics` shows the check time.
- Types end at the program's edge. Data from requests, storage and APIs must be checked at runtime before it gets these types.

## 6. Change existing code safely

1. Introduce the new type next to the old one, and a function that converts.
2. Move callers one module at a time. The compiler lists what is left.
3. Delete the old type when nothing uses it.
4. Database rows and API payloads may still contain impossible combinations. Find them with a query first, and decide with the user how to fix that data.

## 7. Report back

Show the states before and after, the compile errors the change found (these are often real bugs), and any data found in an impossible state. Fixing such data in production needs the user's approval.
