---
name: api-rate-limit-client
description: Makes code that calls a third-party API stay inside its limits, with pacing, Retry-After, backoff with jitter, shared limits across workers and a retry budget. Use when a job fails with 429 Too Many Requests, "rate limit exceeded", "quota exceeded" or "throttled", when a bulk import or sync gets blocked, when retries make an outage worse, or before running a large backfill against someone else's API. For limiting your own API's callers see laravel-rate-limiting.
license: MIT
---

# Staying inside API limits

Retrying a 429 is the second-best answer. The best is to send at the allowed speed, so the 429 rarely comes. Code that only retries turns one rejected request into five.

## 1. Learn the real limits

From the provider's docs and from real responses, fill in:

- **What is counted:** requests, cost points, tokens, or requests in progress at once.
- **Per what:** key, account, user, IP address, or shop. Two of your apps may share one limit.
- **Which windows:** many APIs have two, such as 10 per second **and** 10,000 per day.
- **What a rejection looks like.** Mostly 429, but some send 403, 503, or 200 with an error in the body (common with GraphQL).
- **Whether rejected calls count.** Some providers extend the block when you keep calling.

Print the headers of a normal response:

```bash
curl -sS -D - -o /dev/null -H "Authorization: Bearer $TOKEN" https://api.example.com/v1/orders | grep -iE '^(ratelimit|x-ratelimit|retry-after|x-.*limit)'
```

Reset headers are a trap. The same name can mean "seconds from now" at one provider and "Unix time" at another. The IETF draft uses `RateLimit: "default";a=50;w=30`: 50 left for the next 30 seconds. Older drafts used other fields, so parse only what this provider documents.

## 2. Send less first

- Ask for bigger pages, and use batch or bulk endpoints.
- Cache what does not change. Use `ETag` with `If-None-Match`; some providers do not count a 304 against the limit.
- Replace polling with webhooks, plus one slow poll as a safety net.
- Skip records that have not changed, by comparing a hash before sending an update.
- Merge several updates of one record into a single call.

Then calculate the time before starting: 60,000 records at 2 per second is 8.3 hours. Tell the user. The answer may be a different plan, not better code.

## 3. Pace, with one limiter for everyone

A limiter inside each process does not work when there are 10 workers. Keep the shared state in Redis or a database row, or give all calls for one account to a single worker.

- Aim for about 80% of the limit. Other tools may use the same key, and clocks differ.
- Keep a separate limit per account or shop, so one large customer does not block the rest.
- Keep some room for interactive calls. A nightly sync must not make checkout wait.
- Limit requests in progress as well. If the API slows down, "10 per second" can mean hundreds of open connections.

In Laravel, `Redis::throttle($name)->allow(2)->every(1)->then(...)` or the `RateLimited` job middleware does this. In a queue, **release the job with a delay** instead of sleeping: a sleeping worker does no other work and can hit its timeout. Releases count as attempts, so set `retryUntil()` instead of a small `$tries`.

## 4. Retry only what can succeed

| Result | Retry? |
| --- | --- |
| 429, or 503 with `Retry-After` | Yes, after that time |
| 408, 500, 502, 503, 504, connection reset, timeout | Only if the call is safe to repeat: `GET`, `PUT`, `DELETE`, or `POST` with an idempotency key |
| 400, 401, 403, 404, 422 | No. The same request will fail again |
| 429 because the **daily** quota is used up | Not now. Stop and continue after the reset |

```js
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function retryAfterMs(value) {
  if (!value) return null;
  if (/^\d+$/.test(value.trim())) return Number(value) * 1000;
  const date = Date.parse(value);
  return Number.isNaN(date) ? null : Math.max(0, date - Date.now());
}

export async function callApi(url, options = {}, { attempts = 5, timeoutMs = 15000, maxWaitMs = 60000 } = {}) {
  const method = (options.method ?? 'GET').toUpperCase();
  const headers = new Headers(options.headers);
  const repeatable = ['GET', 'HEAD', 'PUT', 'DELETE'].includes(method) || headers.has('idempotency-key');

  for (let attempt = 1; ; attempt++) {
    let response = null;
    let failure = null;
    try {
      response = await fetch(url, { ...options, headers, signal: AbortSignal.timeout(timeoutMs) });
    } catch (error) {
      failure = error;
    }

    const limited = response?.status === 429;
    const unsure = failure !== null || [408, 500, 502, 503, 504].includes(response?.status);
    if (!limited && !unsure) return response;

    const asked = retryAfterMs(response?.headers.get('retry-after'));
    const backoff = Math.random() * Math.min(maxWaitMs, 500 * 2 ** attempt);
    const wait = asked === null ? backoff : asked + Math.random() * 1000;
    const mayRetry = attempt < attempts && wait <= maxWaitMs && (limited || repeatable);

    if (!mayRetry) {
      if (failure) throw failure;
      return response;
    }
    await response?.body?.cancel();
    await sleep(wait);
  }
}
```

- **Random jitter** matters more than the exact formula. Without it, all workers wake up together and hit the limit together.
- **`Retry-After` is a minimum.** Never cut it to fit your own maximum. If it is too long to wait here, hand the work back to the queue.
- `options.body` must be a string or buffer. A stream can be sent only once.
- Check whether the provider's SDK already retries. Three retries in the SDK inside three job attempts is nine calls.

## 5. Stop when it does not help

- **Retry budget:** if more than about 10% of recent calls are retries, stop retrying and slow down.
- **Pause for everyone:** when one worker gets a 429 with `Retry-After: 30`, store "paused until" in the shared state so the others stop too.
- **Circuit breaker:** after repeated failures, stop calling for a while, then send one test request.
- **Make long jobs resumable.** Save the last finished ID or cursor. A backfill that restarts at zero after a block will never finish.

## 6. Prove it

Do not test by flooding the real API. Run a small local server that allows N requests per window, answers 429 with `Retry-After`, sometimes returns 503 and sometimes hangs. Check:

1. Every record is processed once, and none is lost.
2. The server never sees more than the allowed rate with **all** workers running.
3. The number of retries stays small.
4. Killing the process in the middle and starting again continues from the right place.

## Report

State the limits found and their source, the old and new request rate, the expected duration of the full run, what happens when the daily quota ends, and the metric to watch (429s per hour). Ask before a large run against a live account, before using more than one key, and before buying a higher limit. Extra keys to get around a limit usually break the provider's terms.
