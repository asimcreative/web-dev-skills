---
name: typescript-runtime-validation
description: Checks data that enters a TypeScript program at runtime, such as request bodies, query strings, environment variables, API responses, storage and webhooks, with a schema library like Zod 4, and turns failures into clear errors. Use when typed code crashes on real data, when "as User" casts hide bad input, when empty form fields become 0, when "false" is read as true, or when migrating Zod 3 code. For shaping types inside the program use typescript-type-design.
license: MIT
---

# Checking outside data at the boundary

TypeScript types disappear at runtime. A `fetch` result, a request body or `process.env` can contain anything, and a cast like `as User` only makes the compiler stop asking. Check each value once where it enters the program, then trust the typed result everywhere inside.

## 1. List the entry points

Search for the places where untyped data becomes typed: `as `, `JSON.parse`, `.json()`, `req.body`, `req.query`, `searchParams`, `formData`, `process.env`, `localStorage`, `postMessage`, webhook handlers, file imports, and JSON columns from the database. Each needs a check or a written reason why not.

Use the schema library the project already has. If it has none, Zod is the common choice. Check the installed major version: Zod 4 renamed or deprecated much of the Zod 3 API, and examples online mix both.

## 2. Zod 4 facts that cause bugs

| Code | What really happens |
|---|---|
| `z.coerce.number()` | `""`, `" "` and `null` become `0`. An empty price field passes as zero |
| `z.coerce.boolean()` | Any non-empty string is `true`, including `"false"`. Use `z.stringbool()` |
| `z.url()` | Accepts `javascript:` URLs. Use `z.httpUrl()` for links you will render |
| `z.iso.datetime()` | Rejects time zone offsets like `+05:00` unless `{ offset: true }` |
| `z.object()` | Drops unknown keys silently. `z.strictObject()` rejects them, `z.looseObject()` keeps them |
| `z.number()` | Rejects `Infinity` and `NaN`, but allows decimals and huge values. Add `.int()`, `.min()`, `.max()` |
| `.parse()` | Throws. Use `.safeParse()` for user input, `.parse()` where failure is a bug |

From Zod 3: `z.string().email()` is now `z.email()`, the `message` option is now `error`, and `.flatten()` / `.format()` give way to `z.flattenError()`, `z.treeifyError()` and `z.prettifyError()`. Read the Zod migration guide for the rest.

## 3. Request input

```ts
import * as z from 'zod';

const emptyToUndefined = (value: unknown) => (value === '' ? undefined : value);

export const NewProduct = z.strictObject({
  name: z.string().trim().min(1).max(120),
  priceCents: z.preprocess(
    emptyToUndefined,
    z.coerce.number({ error: 'Enter a price in cents' }).int().min(0).max(10_000_000),
  ),
  website: z.preprocess(emptyToUndefined, z.httpUrl().max(2000).optional()),
  tags: z.array(z.string().trim().min(1).max(30)).max(10).default([]),
  published: z.stringbool().default(false),
});
export type NewProduct = z.infer<typeof NewProduct>;

export function readProduct(input: unknown) {
  const result = NewProduct.safeParse(input);
  if (!result.success) {
    return { ok: false as const, status: 422, errors: z.flattenError(result.error) };
  }
  return { ok: true as const, data: result.data };
}
```

- Every string and array has a maximum. Without one, a single request can send megabytes into the database or a slow loop.
- Empty form fields arrive as `""`. Convert them to `undefined` before coercing, or they become `0` or fail as an invalid URL. After that, a required number receives `NaN`, so give it a readable message.
- Unknown keys rejected by `strictObject` appear in `formErrors`, not `fieldErrors`.
- Query strings repeat keys for lists: read them with `searchParams.getAll('tags')`, not `get`.
- Choose `strictObject` when extra keys mean a client bug, such as an `isAdmin` field. The default stripping is safe too, as long as you save `result.data`, never the raw body.
- Checks that need the database, such as "email not taken", belong in the handler after parsing, or in `parseAsync` with an async refine. Do not run them on every keystroke.
- Field errors go back to the user. Log `z.prettifyError(error)` on the server, without the submitted values if they may contain personal data.

## 4. Configuration

```ts
const Env = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  DATABASE_URL: z.url(),
  MAIL_ENABLED: z.stringbool().default(false),
});

const parsed = Env.safeParse(process.env);
if (!parsed.success) {
  console.error(`Invalid environment:\n${z.prettifyError(parsed.error)}`);
  process.exit(1);
}
export const env = parsed.data;
```

Check configuration once, at startup, so a missing variable stops the deploy instead of failing on the first request at night. The error lists names, never values, because values are secrets. In front-end builds, public variables are inlined at build time, so check them in the build.

## 5. API responses

- Check responses from services you do not control. Decide per field what a change should do: fail loudly, or keep working with a default.
- Use the default stripping (or `looseObject`) for third-party responses, so a new field from the provider does not break you.
- On failure, log the endpoint and the issue paths, and show the user a generic error. Do not show the partial data.
- For your own back end with a shared schema package, a check in development and tests may be enough. Say so in the code.

## 6. Keep types and checks the same

- Derive the type from the schema with `z.infer`, or check the schema against an existing type with `satisfies z.ZodType<User>`. Never maintain both by hand.
- `z.input<typeof S>` and `z.output<typeof S>` differ when you use defaults, coercion or transforms. Forms use the input type, the server uses the output type.
- A schema shared between browser and server must not import server code or secrets. Keep it in its own file.

## 7. Prove it

Write table tests with real bad input: empty strings, `"false"`, `"1e3"`, huge strings, extra keys, nested arrays, `null`, wrong time zones, `javascript:` links. Check both the accepted value and the error path. Run them with every schema change.

## 8. Report back

List each entry point and the schema that guards it, entry points left unchecked and why, and behavior that changed, such as requests now rejected. Rejecting input that used to pass can break existing clients or imports, so get the user's approval before enabling it in production, and consider logging failures first.
