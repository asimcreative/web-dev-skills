---
name: react-data-fetching
description: Sets up data loading in React that shows loading, empty and error states correctly, never lets an old response win, avoids waterfalls and refetch storms, and refreshes after mutations, using server components, a query library such as TanStack Query, or a clean effect. Use when a list flashes old results, when requests fire again on every focus, when the same request runs many times, when data stays stale after saving, or when a page loads its data one request after another. For components that fetch inside effects use react-effects-cleanup.
license: MIT
---

# Loading data without races

Hand-written fetching in components tends to collect the same bugs: a slow old answer overwrites a new one, every component fetches the same thing, nothing refreshes after a save, and a page waits for one request before starting the next. Choose where loading happens, then let one tool own the cache.

## 1. Choose where data is loaded

| Situation | Load it with |
|---|---|
| Framework with Server Components or route loaders, data known from the URL | The server side of the framework; pass results as props |
| Data that changes while the page is open, depends on client state, or needs polling | A query library (TanStack Query, SWR) |
| One small request in an app without either | An effect with abort, as in react-effects-cleanup |
| Data that never changes during the session | Load once at a route or app level |

Do not mix two caches for the same data, such as server props copied into a query cache and also into `useState`. One owner per piece of data.

## 2. Query library setup

Check the library version first. The defaults below are for TanStack Query v5; read the docs of the installed version.

```jsx
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useState } from 'react';
import { ApiError } from './api.js';

function makeClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        retry: (failureCount, error) => {
          if (error instanceof ApiError && error.status >= 400 && error.status < 500) return false;
          return failureCount < 2;
        },
      },
    },
  });
}

export function Providers({ children }) {
  const [client] = useState(makeClient);
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}
```

- `staleTime` defaults to `0`: every mount, window focus and reconnect refetches. Set it per kind of data.
- Failed queries retry 3 times by default with growing delays, silently. A 404 then takes seconds to show. Do not retry client errors.
- Unused data is removed after `gcTime` (5 minutes by default).
- Create the client inside the component, not at module level. On a server-rendered app a module-level client is shared between requests and users.

## 3. Queries

```jsx
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from './api.js';

export function useProducts({ page, search }) {
  return useQuery({
    queryKey: ['products', { page, search }],
    queryFn: ({ signal }) => api(`/api/products?${new URLSearchParams({ page: String(page), search })}`, { signal }),
    placeholderData: keepPreviousData,
  });
}

export function useRenameProduct() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, name }) => api(`/api/products/${encodeURIComponent(id)}`, { method: 'PATCH', body: { name } }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['products'] }),
  });
}
```

- The query key must contain **every** input of the request. A missing `search` in the key shows the wrong results from the cache.
- Pass `signal` to `fetch`, so leaving a page or changing the key cancels the old request.
- `keepPreviousData` shows the last page while the next one loads, instead of a spinner. Mark it with `isPlaceholderData`.
- Returning the `invalidateQueries` promise keeps the mutation pending until fresh data has arrived, so the button does not re-enable over stale data.
- Use the states correctly: `isPending` means no data yet; `isFetching` means a request is running, possibly in the background. Show the full spinner only for the first.

## 4. States every view needs

Write and look at each one: first load, empty result, error with a retry button, refreshing in the background, offline, and "this item was deleted" (404). An empty array is not an error, and an error is not an empty list.

## 5. Waterfalls

A waterfall is a request that waits for another one it does not need. Find them in the network panel: requests that start one after another.

- Components that each fetch on mount, nested inside each other, create waterfalls. Start the requests at the route level, in parallel, and pass data down or prefetch into the cache.
- On the server, start independent promises first, then await them together with `Promise.all`.
- With `use(promise)` or suspense queries, the promise must be created outside render or cached. A promise created during render is new on every render and suspends for ever.

## 6. Race-free without a library

If no query library is used, every effect that fetches needs an `AbortController` and must check that the answer still belongs to the current input. Searches also need a small delay before sending, so each key press does not start a request. Once three or more components need this, add a query library instead of growing a home-made one.

## 7. Prove it

- Throttle the network to Slow 4G and change filters quickly: only the last choice is shown.
- Focus the window back and forth: no new request within `staleTime`.
- Save an item: the list updates without a reload.
- Return a 404 and a 500 from the API (Request blocking or a mock): the error view appears, with retries only for the 500.
- Count requests for the page load before and after.

## 8. Report back

List what is loaded where, the cache times chosen and why, invalidation after each mutation, and the request count before and after. Polling intervals and refetch rules change load on the API, so confirm large changes with the user and whoever runs the API.
