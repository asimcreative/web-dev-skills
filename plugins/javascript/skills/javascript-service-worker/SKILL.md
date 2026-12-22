---
name: javascript-service-worker
description: Adds or repairs a service worker so a site works offline and still updates safely, with versioned caches, correct cache rules and a way to switch it off. Use when users stay on an old version after a deploy, when "ChunkLoadError" or a white page appears after release, when a PWA needs an offline page, when private pages show up after logout, or when a worker will not update or unregister. For saving app data use javascript-web-storage.
license: MIT
---

# Service workers that update safely

A bad service worker is worse than none: it sits between the site and every visitor, and a broken one can keep serving old pages after you fix the server. Design the update and the off switch before the caching.

## 1. Decide if it is needed

HTTP caching with hashed file names already makes repeat visits fast. A service worker is worth it for offline use, unreliable networks, or push messages. If the only goal is speed, set `Cache-Control` headers first and measure.

Check what exists: DevTools, Application, Service workers. Search the code for `serviceWorker.register` and for a build plugin that generates the file. If a plugin owns it, change its configuration, not the output.

## 2. Choose a rule per request type

| Request | Rule |
|---|---|
| HTML pages | Network first, offline page as fallback |
| Files with a hash in the name | Cache first |
| Images and fonts without a hash | Cached copy now, refresh in the background |
| API data | Network only, or network first if showing old data is acceptable and labelled |
| POST, PUT, DELETE, login, checkout, account pages, admin | Do not touch |
| Other origins, analytics, payment scripts | Do not touch |

Cache-first HTML is the usual cause of "users are stuck on the old version". Old HTML asks for old script files, the server has deleted them, and the page is blank.

## 3. The worker

```js
const VERSION = 'v12';
const PAGES = `pages-${VERSION}`;
const ASSETS = 'assets-hashed';
const OFFLINE_URL = '/offline.html';

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(PAGES).then((cache) => (
    cache.add(new Request(OFFLINE_URL, { cache: 'reload' }))
  )));
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keep = new Set([PAGES, ASSETS]);
    const names = await caches.keys();
    await Promise.all(names
      .filter((name) => /^(pages|assets)-/.test(name) && !keep.has(name))
      .map((name) => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener('message', (event) => {
  if (event.data?.type === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    event.respondWith(fetch(request).catch(async () => (
      (await caches.match(OFFLINE_URL)) ?? Response.error()
    )));
  } else if (url.pathname.startsWith('/assets/')) {
    event.respondWith(cacheFirst(event));
  }
});

async function cacheFirst(event) {
  const cache = await caches.open(ASSETS);
  const hit = await cache.match(event.request);
  if (hit) return hit;
  const response = await fetch(event.request);
  if (response.status === 200) {
    event.waitUntil(cache.put(event.request, response.clone()).catch(() => {}));
  }
  return response;
}
```

- `/assets/` must contain only files whose name changes with their content. Change the path to match the build.
- Do not list every file in `install`. One 404 in `cache.addAll` makes the whole install fail, and the old worker stays.
- This version stores only the offline page, never visited HTML. If you store visited pages, exclude everything behind login and delete that cache on logout.
- Check `response.status`. Without it, a 500 is cached and served for ever. Responses from other origins without CORS are opaque: the status is hidden and the browser counts them as very large against the quota.
- The hashed cache grows with each release. Delete entries over a limit, oldest first.
- Keep all state in caches or IndexedDB. The browser stops the worker when idle, so variables vanish.

## 4. Register and update

```js
async function registerWorker(showUpdateButton) {
  if (!('serviceWorker' in navigator)) return;
  const registration = await navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' });

  const offer = (worker) => showUpdateButton(() => worker.postMessage({ type: 'SKIP_WAITING' }));
  if (registration.waiting && navigator.serviceWorker.controller) offer(registration.waiting);
  registration.addEventListener('updatefound', () => {
    const worker = registration.installing;
    worker?.addEventListener('statechange', () => {
      if (worker.state === 'installed' && navigator.serviceWorker.controller) offer(worker);
    });
  });

  let hadController = Boolean(navigator.serviceWorker.controller);
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (hadController) window.location.reload();
    hadController = true;
  });
}
```

- A new worker waits until every tab of the site is closed. Reloading one tab is not enough.
- Do not call `skipWaiting()` in `install` without thinking. The new worker then controls pages loaded by the old version, and lazy-loaded files may not match. Let the user press "Update", because the reload can lose a half-filled form.
- Every open tab reloads on `controllerchange`. Save drafts first if tabs hold unsaved work.
- An app that stays open for days should call `registration.update()` now and then.

Server rules:

- Serve `/sw.js` with `Cache-Control: no-cache` and a JavaScript content type, and never redirect it. Keep its name fixed. A hashed worker name is a trap: old cached HTML keeps registering the old file.
- The worker controls only its own folder and below. Put it at the root, or send `Service-Worker-Allowed: /`.
- Keep the previous release's hashed files on the server for some days, so open tabs can still load them.
- HTTPS is required, except on `localhost`.

## 5. The off switch

Write this file before the first release and keep it in the repository. To switch off, deploy it **at the same URL** as the real worker. Deleting `sw.js` is not a dependable off switch.

```js
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.map((name) => caches.delete(name)));
    await self.registration.unregister();
    const windows = await self.clients.matchAll({ type: 'window' });
    await Promise.allSettled(windows.map((client) => client.navigate(client.url)));
  })());
});
```

It deletes every cache of the origin and reloads open tabs. Narrow it if another app shares the origin.

## 6. Prove it

Turn off "Update on reload" and "Bypass for network" in DevTools, or the test hides the real behavior.

1. Load once, go offline, open a page: the offline page appears.
2. Deploy a visible change: a normal online reload shows it at once.
3. Change only `sw.js`: the update button appears, and pressing it reloads once, not in a loop.
4. Log in, log out, go offline, press Back: no private page from the worker.
5. Deploy the off switch to staging and confirm that caches and registration are gone.

## 7. Report back

Say which requests the worker touches, which it ignores, how an update reaches users, and that the off switch was tested. Get approval before the first production release and before using the off switch, since both reach every returning visitor.
