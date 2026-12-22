---
name: redis-data-patterns
description: Designs Redis keys, expiry, locks, rate limits, counters and queues for a web app so they stay correct under load and when memory runs out. Use when choosing key names and TTLs, when a lock lets two workers run the same job, when Redis memory grows without limit or keys vanish, for OOM "command not allowed when used memory > maxmemory", when KEYS or a large DEL blocks the server, or when picking lists or streams for a queue.
license: MIT
---

# Redis data patterns

Redis is fast and forgiving until memory fills up or two clients race. Then cache keys without expiry, locks without owners and queues that lose jobs all fail at the same moment. Decide for each kind of data what may be lost.

## 1. Learn the setup

```bash
redis-cli INFO server | grep -E 'redis_version|redis_mode'
redis-cli INFO memory | grep -E 'used_memory_human|maxmemory_human|maxmemory_policy|mem_fragmentation_ratio'
redis-cli INFO persistence | grep -E 'aof_enabled|rdb_last_bgsave_status'
redis-cli INFO keyspace
```

Ask whether this Redis holds cache only, or also sessions, queues and locks. They need different rules, and the safest answer is often two instances (or two managed databases): one cache that may evict, and one for data that must stay.

Managed services and forks (Valkey, cloud offerings) differ in versions and commands. Check the server's own documentation before using a new command. Redis Open Source 8 is offered under AGPLv3 among other licences, which matters only if you change and distribute Redis itself.

## 2. Name keys and give them a life

Use `app:env:type:id`, such as `shop:prod:cart:8812`. The prefix lets two apps share an instance and lets you find keys with `SCAN`.

- Every cache key gets a TTL when it is written. Add a small random part (for example 3600 plus up to 300 seconds) so that keys made together do not all expire in the same second.
- `SET key value` **without** `EX` removes the existing TTL. A refresh that forgets the TTL makes the key permanent.
- `INCR` on a missing key creates it without a TTL. Set the expiry when the key is created (see the rate limit below).
- Keep values small. A hash or JSON string of a few KB is fine; a 50 MB value blocks the server while it is read or deleted.

Never run `KEYS *` on production. It blocks everything until it has walked all keys. Use `SCAN` with a pattern and a count, and `UNLINK` instead of `DEL` for large keys, so the memory is freed in the background:

```bash
redis-cli --scan --pattern 'shop:prod:cache:product:*' --count 1000 | head
```

## 3. Choose the memory policy

| Instance holds | `maxmemory-policy` |
| --- | --- |
| Cache only | `allkeys-lru` or `allkeys-lfu` |
| Cache and data that must stay, all with TTLs on cache keys | `volatile-lru`. Works only if cache keys have TTLs |
| Queues, sessions, locks | `noeviction`, with an alert well before the limit |

Without `maxmemory`, Redis grows until the operating system kills it. With `noeviction`, writes fail with "OOM command not allowed" when full, and the application must handle that error. The `volatile-*` policies behave like `noeviction` when no key has a TTL. Redis 8.6 added least-recently-modified policies (`allkeys-lrm`, `volatile-lrm`).

## 4. Locks

```bash
SET shop:prod:lock:order:42 3f9a7c1e NX PX 30000
```

- `NX` sets only if missing, `PX` makes the lock expire if the holder dies. Never `SETNX` followed by `EXPIRE`: a crash between the two leaves a lock forever.
- The value is a random token for this holder. Release only if the token is still yours, otherwise a slow worker deletes the lock that a second worker took after expiry:

```php
$token = bin2hex(random_bytes(16));
$key = 'shop:prod:lock:order:42';
if ($redis->set($key, $token, ['nx', 'px' => 30000])) {
    try {
        processOrder(42);
    } finally {
        $release = "if redis.call('GET', KEYS[1]) == ARGV[1] then return redis.call('DEL', KEYS[1]) else return 0 end";
        $redis->eval($release, [$key, $token], 1);
    }
}
```

On Redis 8.4 and later, `DELEX key IFEQ token` does the same without a script.

- A lock with expiry is a hint, not a guarantee. A pause longer than the TTL (garbage collection, a slow API) lets a second worker in. If a double run would cause harm, such as charging a card twice, also protect the write in the database: a unique key, or a version check. The Redis documentation calls this a fencing token.
- Set the TTL longer than the slowest normal run, and extend it from the worker for long jobs.
- Laravel's `Cache::lock()` and `ShouldBeUnique` jobs use this pattern. Check which cache store they use: the `array` or `file` store does not lock across servers.

## 5. Rate limits and counters

Fixed window per IP, created with its expiry in one step:

```text
SET shop:prod:rl:login:203.0.113.7 0 EX 60 NX
INCR shop:prod:rl:login:203.0.113.7
```

Run both in a `MULTI` or a pipeline. Refuse when `INCR` returns more than the limit. A fixed window allows twice the limit around the border of two windows. If that matters, use a sliding window with a sorted set, or the framework's limiter.

Counters such as page views: `INCR` in Redis, and copy them to the database on a schedule. Anything that must not be lost (money, stock) belongs in the database, with Redis only as a cache in front of it.

## 6. Queues

| Need | Structure |
| --- | --- |
| Simple job queue, loss of a running job on crash is acceptable | List with `LPUSH` and `BRPOP` |
| Jobs must survive a worker crash | List with `BLMOVE` into a processing list, or a stream |
| Several consumer groups, replay, acknowledgements | Stream with `XREADGROUP`, `XACK`, and `XAUTOCLAIM` (6.2) to take over stuck jobs |
| Delayed jobs | Sorted set with the run time as score |

- A stream grows until trimmed. Add `MAXLEN ~ 100000` to `XADD`, or trim on a schedule.
- Check `XPENDING` regularly. Entries that nobody acknowledges are jobs that failed silently.
- Framework queues (Laravel Horizon, Sidekiq, BullMQ) already implement this. Configure them rather than writing your own.

## 7. Persistence and sessions

With `appendonly yes` and `appendfsync everysec`, a crash can lose about one second of writes. With RDB snapshots only, everything since the last snapshot is lost. For sessions that is a mass logout; for queues it is lost jobs. Decide per instance and write it down. Snapshots fork the process, which needs spare memory and can pause a large instance briefly.

A hash with per-field expiry (`HEXPIRE`, 7.4) can replace many small keys, for example one hash per user with fields that expire.

## 8. Prove it

- Run two workers against the same lock in a loop and count double runs: must be zero.
- Fill a test instance to `maxmemory` and watch what the application does.
- Restart Redis during a queue test and count jobs before and after.
- `redis-cli --bigkeys` and `--memkeys` on a replica or a copy show the largest keys.

## Report

Give the key naming scheme, TTL per key type, the memory policy and limit per instance, lock and queue code with the test results, persistence settings and what a crash would lose. Ask before running `FLUSHDB`, `FLUSHALL`, changing `maxmemory-policy` or restarting a production Redis.
