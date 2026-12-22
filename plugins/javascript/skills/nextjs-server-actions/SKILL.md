---
name: nextjs-server-actions
description: Writes and audits Next.js Server Actions (Server Functions) so each one checks the session, checks ownership, validates every field, returns only safe data and refreshes the right cache, then redirects correctly. Use when adding a mutation with 'use server', when an action trusts a hidden id or bound argument, when "Failed to find Server Action" appears after a deploy, when redirect inside try/catch stops working, when actions fail behind a proxy, or when data stays stale after an action. For form markup and pending states use react-forms.
license: MIT
---

# Server Actions that are safe to expose

A Server Action looks like a function call, but it is a public POST endpoint. Anyone can call it with any arguments, without opening the page that shows the button. Checks in the page, the layout or `proxy.ts` do not protect it. Treat each action like an API route.

## 1. Find them all

```bash
grep -rln "use server" app src lib --include='*.ts' --include='*.tsx' --include='*.js' 2>/dev/null
```

- A file starting with `'use server'` makes **every export** an action.
- A function with `'use server'` inside its body, written in a Server Component, is an action too. Values it closes over are encrypted and sent to the client, then sent back.
- Next.js removes unused actions from the client bundle, but the docs still say to treat every action as reachable by direct POST. Read the data security guide in `node_modules/next/dist/docs/` for the installed version.

## 2. The order inside each action

1. Read the session. No session: return an error or redirect to login.
2. Parse and validate the input with a schema. Lengths, formats, enums.
3. Load the record and check that **this user** may change it. A hidden `id` field or a `bind` argument is input like any other; the user can change it.
4. Do the change. For payments, emails and other repeated side effects, use an idempotency key or a unique constraint.
5. Refresh caches (see nextjs-caching).
6. Return a small result, or `redirect()`.

```ts
'use server';

import * as z from 'zod';
import { updateTag } from 'next/cache';
import { getSession } from '@/lib/auth';
import { db } from '@/lib/db';

export type RenameState = { message: string | null; fieldErrors?: Record<string, string[]> };

const Rename = z.object({
  id: z.string().min(1).max(40),
  name: z.string().trim().min(1).max(120),
});

export async function renameProduct(_prev: RenameState, formData: FormData): Promise<RenameState> {
  const session = await getSession();
  if (!session) return { message: 'Your session has ended. Please sign in again.' };

  const parsed = Rename.safeParse({ id: formData.get('id'), name: formData.get('name') });
  if (!parsed.success) {
    return { message: 'Please fix the marked fields.', fieldErrors: z.flattenError(parsed.error).fieldErrors };
  }

  const product = await db.product.findUnique({ where: { id: parsed.data.id } });
  if (!product || product.ownerId !== session.userId) return { message: 'Product not found.' };

  await db.product.update({ where: { id: product.id }, data: { name: parsed.data.name } });
  updateTag(`product-${product.id}`);
  updateTag('products');
  return { message: 'Saved.' };
}
```

- Read named fields. `Object.fromEntries(formData)` also picks up internal `$ACTION_` keys added by React, and spreading it into a database update lets the client set any column.
- "Not found" for both a missing record and someone else's record, so IDs cannot be probed.
- The returned value is sent to the browser. Return messages and the fields the UI shows, never the whole record.
- With `useActionState`, the first parameter is the previous state. A plain `<form action={fn}>` passes only `formData`.

## 3. Errors and redirects

- Return expected problems as data. Thrown errors reach the error boundary, and in production the message is replaced by a generic one with a `digest`.
- `redirect()` and `notFound()` work by throwing. Calling them inside `try` with a broad `catch` swallows them. Put them after the `try`, or rethrow with `unstable_rethrow(error)` at the top of the `catch`.
- Refresh caches before `redirect()`, because nothing after it runs.
- `redirect()` from an action answers with a 303, so the browser does not resubmit the form.

## 4. Configuration and deploys

| Problem | Cause and fix |
|---|---|
| Actions fail behind a reverse proxy or tunnel | Next.js compares the `Origin` host with `x-forwarded-host` or `host` against CSRF. Forward the right host, or add it to `experimental.serverActions.allowedOrigins` |
| Upload fails with a body size error | Default limit is 1 MB. Raise `experimental.serverActions.bodySizeLimit` only for the routes that need it, or upload files straight to storage |
| "Failed to find Server Action" after a deploy | Open tabs hold action IDs from the old build; IDs change with new builds and at least every 14 days. Show a "reload and try again" message instead of a crash, and prefer rolling deploys |
| "Failed to find Server Action" across several servers | Every instance needs the same build and the same `NEXT_SERVER_ACTIONS_ENCRYPTION_KEY`: a base64 AES key of 16, 24 or 32 bytes, set when running `next build` |

## 5. Things actions are bad at

- Reading data: actions run one at a time from the client and are POST requests, so they are not cached. Load data in Server Components or route handlers.
- Webhooks and calls from other systems: use a route handler with its own signature check.
- Heavy or slow work: return quickly and run the rest after the response with `after()`, or in a job queue.
- Cookies set in an action cause the current page to re-render on the server.

## 6. Prove it

- Unit-test each action function in Node with the session helper mocked: no session, wrong owner, bad input, success.
- In a browser test, submit the form as user A on user B's record by changing the hidden ID in DevTools. It must fail.
- After success, check that the page shows the new data and that another user sees it on next load.
- Run `next build` to catch type and serialization errors.

## 7. Report back

List each action with its auth check, ownership check, schema and invalidated tags, and any action that was missing one of them. Fixing a missing ownership check in production is urgent: tell the user at once, and ask before changing data or rotating the encryption key, since open pages then fail their next action.
