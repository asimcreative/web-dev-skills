---
name: javascript-memory-leaks
description: Finds what keeps memory alive in a web page or Node process with repeatable measurements and heap snapshots, then removes it. Use when a tab gets slower the longer it is open, when a single-page app grows on every route change, when DevTools shows "Detached" elements, when Node dies with "JavaScript heap out of memory", or when a server's memory climbs until it restarts.
license: MIT
---

# JavaScript memory leaks

A leak is memory that is still reachable but no longer needed. A rising graph alone proves nothing, because the engine collects lazily. Prove growth per repeated action first, then find the one reference that holds the data.

## 1. Prove that it grows

Choose one action that should return to the same state: open and close a modal, go to a route and back, send the same request. Repeat it and measure after forced garbage collection.

For a page, use [scripts/leak-check.mjs](scripts/leak-check.mjs) with Playwright. Edit the `action` function, then:

```bash
node leak-check.mjs http://localhost:3000 30
```

It prints heap size, DOM nodes and listener counts per round.

| Result | Meaning |
| --- | --- |
| Grows in the first rounds, then flat | Caches and lazy code. Not a leak |
| Nodes and listeners grow by the same amount each round | Detached DOM or listeners that are never removed |
| Heap grows, nodes flat | Arrays, maps, closures, a store or a log buffer |
| Memory in the task manager grows, JS heap flat | Images, canvas, video, `ArrayBuffer` or object URLs |

Measure a production build in a clean profile. Development mode, extensions and an open console keep extra objects.

## 2. Compare snapshots

1. Load the page, do the action once as a warm-up, take snapshot 1 in the Memory panel.
2. Repeat the action exactly seven times. Take snapshot 2.
3. Choose "Objects allocated between Snapshot 1 and Snapshot 2" and look for counts that are multiples of seven.
4. Type `Detached` in the class filter to list removed DOM nodes that are still held.
5. Select one object and read **Retainers** from the top. Skip engine internals. The first name from your own code, such as `cache in store.js` or `handler in modal.js`, is the owner.

An object logged to the console, or kept as `$0` in DevTools, is held by DevTools itself. Clear the console before you decide.

## 3. Usual owners

| Owner | Fix |
| --- | --- |
| Listener on `window`, `document` or a long-lived emitter | One `AbortController` per component, `abort()` on teardown |
| `setInterval`, polling, a `requestAnimationFrame` loop | Clear it on teardown. A closure in it holds everything it names |
| `IntersectionObserver`, `ResizeObserver`, `MutationObserver` | `disconnect()` |
| Store, socket or event bus subscription | Keep and call the unsubscribe function |
| `Map` or plain object used as a cache | Limit the size, or `WeakMap` when the key is the object itself |
| Chart, map, editor or player library | Call its own `destroy()` or `dispose()` before removing the node |
| `URL.createObjectURL` | `URL.revokeObjectURL` after use |
| Promise that never settles | Timeout or abort. Everything after its `await` stays in memory |
| Module-level array of logs, errors or undo steps | Keep the last N |

A `WeakMap` helps only if the value does not point back to something that keeps the key alive from elsewhere. A `Map` keyed by id strings cannot be made weak, so it needs a limit:

```js
class LruCache {
  #map = new Map();
  constructor(max) { this.max = max; }
  get(key) {
    if (!this.#map.has(key)) return undefined;
    const value = this.#map.get(key);
    this.#map.delete(key);
    this.#map.set(key, value);
    return value;
  }
  set(key, value) {
    this.#map.delete(key);
    this.#map.set(key, value);
    if (this.#map.size > this.max) this.#map.delete(this.#map.keys().next().value);
  }
}
```

## 4. Node processes

"heap out of memory" is not always a leak. Loading one huge file or query result does the same. Check whether memory falls after the work ends.

```bash
node --heapsnapshot-signal=SIGUSR2 server.js
kill -USR2 "$(pgrep -f server.js)"
node --heapsnapshot-near-heap-limit=2 server.js
```

- The first pair writes a snapshot on demand on Linux and macOS. The last writes one shortly before the crash.
- Open the `.heapsnapshot` files in the Chrome Memory panel and compare them as above.
- Writing a snapshot stops the process and needs memory of about twice the heap. Take the instance out of the load balancer first.
- Snapshots contain raw strings from memory: tokens, passwords, customer data. Treat the file as a secret and delete it after use.
- Log `process.memoryUsage()`. If `rss` or `external` grows while `heapUsed` is flat, look at buffers, native addons and the allocator, not at JS objects.
- `MaxListenersExceededWarning` prints the emitter that collects listeners. Fix it, do not raise the limit.

Raising `--max-old-space-size` is right only when the measured steady need is higher than the limit. For a leak it only delays the crash.

## 5. Prove the fix

Run the same check again. After the warm-up, nodes, listeners and heap should stay within a small band for at least thirty rounds. For a server, compare memory at the same load for as long as the crash used to take.

## Report

Give the action that leaked, growth per round before and after, the retaining reference with file and line, and the fix. Note other places with the same pattern.

Ask the user before taking a snapshot or restarting a process on production.
