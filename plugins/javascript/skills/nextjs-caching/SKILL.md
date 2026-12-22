---
name: nextjs-caching
description: Explains and controls what Next.js caches in the installed version, with or without Cache Components, then sets cache lifetimes, tags and on-demand invalidation with updateTag, revalidateTag, revalidatePath or refresh. Use when a page shows old data after saving, when data is fetched on every request by mistake, when "Uncached data was accessed outside of Suspense" appears, when revalidateTag shows a deprecation error, when production differs from dev, or when old answers from version 13 or 14 do not match. For page structure use nextjs-app-router-page.
license: MIT
---

# Next.js caching by version

Caching advice for Next.js goes out of date with almost every major release. Version 14 cached `fetch` by default, version 15 stopped, and version 16 added Cache Components, where nothing is cached unless you say so. Before changing code, find out which model the app runs.

## 1. Identify the model

1. Read the installed version and open `node_modules/next/dist/docs/` for the matching guides.
2. Check `next.config.*` for `cacheComponents: true`.

| Version and setting | Default for data | You control it with |
|---|---|---|
| 13 and 14 | `fetch` cached for ever; routes static when possible | `cache: 'no-store'`, `next.revalidate`, segment `revalidate`/`dynamic` |
| 15, and 16 without Cache Components | `fetch` not cached; GET route handlers not cached; routes static unless they read request data | `cache: 'force-cache'`, `next: { revalidate, tags }`, `unstable_cache`, segment config |
| 16 with `cacheComponents: true` | Nothing cached; everything dynamic | `'use cache'`, `cacheLife`, `cacheTag`, `<Suspense>` |

Since 16.4, new apps created with `create-next-app` turn Cache Components on, and the docs recommend it for every app. Do not switch an existing app between models as a side task: it changes the behavior of every route. Recommend it to the user as its own change.

## 2. The layers

- **Data cache**: results of cached functions or `fetch` calls, on the server, shared by all users.
- **Prerendered output**: HTML and payload built at build time or on revalidation.
- **Client router cache**: pages already visited or prefetched, kept in the browser for a short time.
- **HTTP caches**: CDN and browser, controlled by `Cache-Control`. Next.js invalidation does **not** purge your CDN.

"Old data after saving" can come from any of them. Find which one before fixing: reload with the cache disabled, then compare the server log, the HTML from `curl`, and a client-side navigation.

## 3. With Cache Components

```ts
import { cacheLife, cacheTag } from 'next/cache';
import { db } from '@/lib/db';

export async function getProduct(id: string) {
  'use cache';
  cacheLife('hours');
  cacheTag(`product-${id}`, 'products');
  const row = await db.product.findUnique({ where: { id } });
  return row && { id: row.id, name: row.name, priceCents: row.priceCents };
}
```

- Enable it with `cacheComponents: true` and, in current versions, set `partialPrefetching` explicitly too; the config docs say a missing value logs a warning.
- Arguments and closed-over values become part of the cache key. They must be serializable: no class instances or `URL` objects.
- `cookies()`, `headers()` and `searchParams` cannot be read inside `'use cache'`. Read them outside and pass the needed value as an argument.
- Everything not cached must sit inside `<Suspense>`. The build error "Uncached data was accessed outside of <Suspense>" names the route: either cache that data or wrap the component.
- `new Date()`, `Math.random()` and random IDs need `await connection()` (or `await io()` from `next/cache` in 16.3 and later) before them, or must be inside a cached scope.
- Always set `cacheLife` explicitly. Profiles: `seconds`, `minutes`, `hours`, `days`, `weeks`, `max`, or your own in `next.config`. Very short lives are left out of the prerendered page and render per request.
- Segment exports `dynamic`, `revalidate`, `fetchCache` and `dynamicParams` are not allowed in this mode, and `runtime` must be removed.
- The default store is memory per server instance. Several instances or serverless functions each have their own cache. For a shared cache use `'use cache: remote'` with a configured cache handler.

## 4. Without Cache Components

```ts
import { unstable_cache } from 'next/cache';

export async function getCategories() {
  const response = await fetch('https://api.example.com/categories', {
    next: { revalidate: 3600, tags: ['categories'] },
  });
  if (!response.ok) throw new Error(`Categories failed: ${response.status}`);
  return response.json();
}

export const getStock = unstable_cache(
  async (sku: string) => db.stock.findUnique({ where: { sku } }),
  ['stock'],
  { revalidate: 60, tags: ['stock'] },
);
```

- Database calls are not `fetch`, so they are never cached unless wrapped.
- The route's lowest `revalidate` wins. One `revalidate: 10` fetch makes the whole page refresh every 10 seconds.
- `export const revalidate = 60` must be a literal number; an expression is ignored or fails the build.
- Reading `cookies()`, `headers()` or `searchParams` makes the whole route dynamic.

## 5. Invalidate after changes

| Call | Where | Effect |
|---|---|---|
| `updateTag(tag)` | Server Actions only | Expires at once; the user who saved sees the new data in the same response |
| `revalidateTag(tag, 'max')` | Server Actions, route handlers | Marks stale; the next visitor gets old data while it refreshes |
| `revalidateTag(tag, { expire: 0 })` | Webhooks, route handlers | Expires at once when `updateTag` cannot be used |
| `revalidatePath('/blog/hello')` or `revalidatePath('/blog/[slug]', 'page')` | Server Actions, route handlers | By URL, or by route pattern with a type |
| `refresh()` | Server Actions only | Re-renders the client view; does not clear any cache |

- `revalidateTag` with one argument is deprecated in 16 and a type error. Choose `'max'`, a profile, or `{ expire: 0 }`.
- Tag by entity (`product-42`) and by list (`products`), and invalidate both after a change.
- Call invalidation before `redirect()`, which throws and ends the function.
- Purge the CDN separately if pages are cached there.

## 6. Traps

- `next dev` does not cache pages like production. Judge caching only with `next build` and `next start`.
- User-specific data in a shared cache leaks between users. Key it by user ID passed as an argument, or do not cache it.
- Values read at build time, such as environment variables or "today", stay frozen in prerendered pages.
- An API route returning cached data needs its own rules; GET handlers are not cached by default since 15.

## 7. Prove it

Run `next build` and read the route table and the build errors. Start with `next start`, load a page twice and watch server logs or a counter in the data function. Change the data through the real action and check the page as the same user and as another user. With `logging: { fetches: { fullUrl: true } }` in `next.config`, development logs show fetch cache hits and misses.

## 8. Report back

State the version and model, what is cached with which lifetime and tags, what invalidates each tag, and what is still per request. Turning on Cache Components for an existing app, changing CDN rules, and purging production caches need the user's approval.
