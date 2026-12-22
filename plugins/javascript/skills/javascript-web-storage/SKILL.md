---
name: javascript-web-storage
description: Chooses and writes browser storage that survives full disks, blocked storage, old data shapes and several open tabs, with localStorage, sessionStorage and IndexedDB. Use when a page crashes on QuotaExceededError or "Access is denied for this document", when JSON.parse fails on saved data, when IndexedDB says "The transaction has finished" or an upgrade hangs, when drafts or carts vanish, or when tabs overwrite each other. For caching pages and files offline use javascript-service-worker.
license: MIT
---

# Browser storage that does not break the page

Storage code usually works for its author and fails for a visitor who has storage blocked, a full disk, a second tab, or data saved by last year's version. Treat stored data as outside input that may be missing, old or damaged.

## 1. Pick the store

| Need | Use |
|---|---|
| A setting or small draft, a few KB | `localStorage` |
| State for one tab only | `sessionStorage` |
| Lists, files, offline queues, more than about 100 KB | IndexedDB |
| Copies of HTTP responses | Cache API, from a service worker |
| Login session | `HttpOnly`, `Secure`, `SameSite` cookie set by the server |
| Anything the business must not lose | The server |

Facts that decide it:

- `localStorage` and `sessionStorage` hold about 5 MiB each per origin, only strings, and block the main thread on every call.
- Any script on the page can read all of them. One injected script then reads every token, so keep session tokens and personal data out.
- An origin is scheme, host and port. `www` and the bare domain do not share storage.
- A duplicated tab, or a window opened by the page, can start with a copy of `sessionStorage`. Do not use it as a unique tab ID.
- Browsers may evict an origin when the disk is short. Safari also deletes script-written storage after seven days of browser use without a visit to the site. Home screen web apps are exempt.

## 2. Small values

Even reading `window.localStorage` can throw when the user blocks site data, so the property access belongs inside the `try`. Save a version with the data.

```js
const memory = new Map();

export function save(key, version, data) {
  const text = JSON.stringify({ version, data });
  try {
    window.localStorage.setItem(key, text);
    memory.delete(key);
    return true;
  } catch {
    memory.set(key, text);
    return false;
  }
}

export function load(key, migrations, current, isValid) {
  let text = memory.get(key);
  try {
    text ??= window.localStorage.getItem(key);
  } catch { /* storage is blocked */ }
  if (!text) return null;
  try {
    let { version, data } = JSON.parse(text);
    if (!Number.isInteger(version) || version > current) return null;
    while (version < current) data = migrations[version++](data);
    return isValid(data) ? data : null;
  } catch {
    return null;
  }
}
```

- `save` returns `false` when the value will not survive a reload. Tell the user if it was their work, such as a long draft.
- `version > current` happens after a rollback, or when an old tab is still open. Do not overwrite that newer data without thinking.
- Prefix the keys with the app name. Never call `localStorage.clear()`: other apps on the same origin lose their data.
- Server rendering has no `window`. Read storage after the page is mounted, or the first render will not match.

## 3. IndexedDB

Use a small wrapper library if the project has one. Whichever API is used, the same four rules prevent most bugs.

```js
const request = (req) => new Promise((resolve, reject) => {
  req.onsuccess = () => resolve(req.result);
  req.onerror = () => reject(req.error);
});

const finished = (tx) => new Promise((resolve, reject) => {
  tx.oncomplete = () => resolve();
  tx.onabort = () => reject(tx.error ?? new DOMException('Aborted', 'AbortError'));
});

export function openDb({ onBlocked, onOutdated }) {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open('shop', 2);
    req.onupgradeneeded = ({ oldVersion }) => {
      const db = req.result;
      if (oldVersion < 1) db.createObjectStore('drafts', { keyPath: 'id' });
      if (oldVersion < 2) req.transaction.objectStore('drafts').createIndex('byDate', 'savedAt');
    };
    req.onblocked = () => onBlocked?.();
    req.onerror = () => reject(req.error);
    req.onsuccess = () => {
      const db = req.result;
      db.onversionchange = () => { db.close(); onOutdated?.(); };
      resolve(db);
    };
  });
}

export async function editDraft(db, id, change) {
  const tx = db.transaction('drafts', 'readwrite');
  const done = finished(tx);
  const store = tx.objectStore('drafts');
  const old = await request(store.get(id));
  store.put({ ...change(old), id, savedAt: Date.now() });
  await done;
}
```

1. **Do not await anything else inside a transaction.** After a `fetch` or a timer the transaction has already committed, and the next call throws `TransactionInactiveError` or "The transaction has finished". Fetch first, then open the transaction.
2. **Success means `complete`, not `onsuccess`.** A write request can succeed and the commit can still fail, for example on a full disk.
3. **Handle `versionchange`.** Without `db.close()` an old tab blocks the upgrade in the new one, and the page hangs with no error.
4. **Never edit a shipped upgrade step.** Add `if (oldVersion < 3)`. Test the upgrade from every old version still in use, not only from zero.

## 4. Several tabs

- The `storage` event fires in the **other** tabs, not in the one that wrote. Update the current tab yourself.
- Read, change, write on `localStorage` is a race between tabs. Put the change in one IndexedDB transaction, or in `navigator.locks.request('cart', async () => { ... })`.
- For messages without storing anything, use `BroadcastChannel`.
- On logout, delete the user's local data and tell the other tabs. On a shared computer the next person can otherwise open it.

## 5. Space

Check `await navigator.storage.estimate()` before saving large files, and treat the numbers as rough. `navigator.storage.persist()` asks the browser not to evict the origin. It may refuse, so check the returned boolean. Give every cache a limit and delete the oldest entries, or it grows until writes fail.

## 6. Prove it

1. Block site data in the browser settings and load the page. It must still work.
2. Save data with the previous release, then open the new one.
3. Put `{broken` in the key by hand and reload.
4. Open two tabs, start the version upgrade in one, and edit the same record in both.
5. Limit the quota: in Chrome, Application, Storage, "Simulate custom storage quota".

## 7. Report back

List each key or database, what is in it, who can read it, how old versions are handled, and what the user sees when saving fails. Ask before deleting or renaming keys that already hold visitors' data, because that cannot be undone from the server.
