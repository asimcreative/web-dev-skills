---
name: javascript-fetch-wrapper
description: Writes a small dependable API client around fetch with timeouts, typed errors, safe retries, JSON handling and cancellation, or repairs an existing wrapper. Use when fetch calls are copied around the code, when a 404 or 500 is treated as success, when "Unexpected token '<'" or "Unexpected end of JSON input" appears, when requests hang, when retries created duplicate records, or when replacing axios.
license: MIT
---

# A small fetch wrapper

`fetch` rejects only when no response arrives. A 500 or a login page in HTML is a success for it. It also has no total timeout, and a retry can create a second order. Put these rules in one file and let the rest of the code call that.

## 1. Agree on the contract

Read a few real responses first. Find out:

- How errors look: `{ message, errors }`, a problem document, plain text or HTML from a proxy.
- Which responses have no body (204, 205, 304, HEAD).
- How login works: cookie, bearer token, CSRF header.
- Which writes accept an idempotency key.

Then choose one behavior: the wrapper returns parsed data, or throws `ApiError`. Do not return `{ data, error }` in some calls and throw in others.

## 2. The client

```js
export class ApiError extends Error {
  constructor(message, { status = 0, body, url, cause } = {}) {
    super(message, { cause });
    this.name = 'ApiError';
    this.status = status;
    this.body = body;
    this.url = url;
  }
}

const RETRY_STATUS = new Set([408, 429, 502, 503, 504]);
const SAFE = new Set(['GET', 'HEAD']);

const sleep = (ms, signal) => new Promise((resolve, reject) => {
  if (signal?.aborted) return reject(signal.reason);
  const stop = () => { clearTimeout(timer); reject(signal.reason); };
  const timer = setTimeout(() => { signal?.removeEventListener('abort', stop); resolve(); }, ms);
  signal?.addEventListener('abort', stop, { once: true });
});

function retryDelay(response, attempt) {
  const header = response?.headers.get('retry-after');
  const seconds = Number(header);
  if (header && Number.isFinite(seconds)) return seconds * 1000;
  if (header && !Number.isNaN(Date.parse(header))) return Math.max(0, Date.parse(header) - Date.now());
  return Math.random() * 300 * 2 ** attempt;
}

async function readBody(response) {
  const text = await response.text();
  if (!text) return null;
  if (!/[/+]json\b/i.test(response.headers.get('content-type') ?? '')) return text;
  try {
    return JSON.parse(text);
  } catch (cause) {
    throw new ApiError('The server sent invalid JSON', { status: response.status, body: text.slice(0, 200), url: response.url, cause });
  }
}

export function createApi({ baseUrl, headers = () => ({}), timeout = 10_000, retries = 2, maxWait = 10_000 }) {
  return async function request(path, { method = 'GET', query, json, body, signal, idempotencyKey, ...init } = {}) {
    const verb = method.toUpperCase();
    const url = new URL(path.replace(/^\/+/, ''), baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`);
    if (url.origin !== new URL(baseUrl).origin) throw new TypeError('Absolute URLs are not allowed here');
    for (const [key, value] of Object.entries(query ?? {})) if (value != null) url.searchParams.set(key, value);

    const allHeaders = new Headers({ accept: 'application/json', ...(await headers()) });
    new Headers(init.headers).forEach((value, key) => allHeaders.set(key, value));
    if (json !== undefined) allHeaders.set('content-type', 'application/json');
    if (idempotencyKey) allHeaders.set('idempotency-key', idempotencyKey);
    const canRetry = SAFE.has(verb) || Boolean(idempotencyKey);

    for (let attempt = 0; ; attempt++) {
      const limit = AbortSignal.timeout(timeout);
      let response;
      let failure;
      try {
        response = await fetch(url, {
          ...init,
          method: verb,
          headers: allHeaders,
          body: json === undefined ? body : JSON.stringify(json),
          signal: signal ? AbortSignal.any([signal, limit]) : limit,
        });
        const data = await readBody(response);
        if (response.ok) return data;
        failure = new ApiError(data?.message ?? `Request failed with ${response.status}`, { status: response.status, body: data, url: url.href });
      } catch (error) {
        if (signal?.aborted) throw signal.reason;
        failure = error instanceof ApiError ? error : new ApiError(limit.aborted ? 'The request timed out' : 'Could not reach the server', { url: url.href, cause: error });
      }

      const retryable = failure.status === 0 || RETRY_STATUS.has(failure.status);
      const wait = retryDelay(response, attempt);
      if (!canRetry || !retryable || attempt >= retries || wait > maxWait) throw failure;
      await sleep(wait, signal);
    }
  };
}
```

Use it like this:

```js
const api = createApi({ baseUrl: 'https://api.example.com/v1' });
const products = await api('products', { query: { page: 2 } });
const order = await api('orders', { method: 'POST', json: { sku: 'A1' }, idempotencyKey: crypto.randomUUID() });
```

Create the key once per user action, before the first try, not inside a retry loop.

## 3. Decisions to keep

- **Retry only GET and HEAD by default.** A timed out POST may have worked. Retry it only with an idempotency key that the server really honors.
- **Do not retry 400, 401, 403, 404, 409 or 422.** The answer will not change.
- **Honor `Retry-After`, with a limit.** If the server says ten minutes, stop and tell the user. Browser code can read this header across origins only if the server lists it in `Access-Control-Expose-Headers`.
- **The timeout covers headers and body** and is per attempt. With retries, the total wait is several times longer.
- **Pin the origin.** If callers can pass a full URL, your token can be sent to another host.
- **Large downloads and streams** should not go through `readBody`. Add a separate function.

## 4. Traps

- With `FormData`, do not set `content-type`. The browser must add the boundary.
- `credentials` defaults to `same-origin`. Cookies to another origin need `credentials: 'include'`, an exact allowed origin on the server and `Access-Control-Allow-Credentials: true`.
- On 401, refresh the token once and share that one refresh promise between parallel requests. Otherwise ten requests start ten refreshes.
- An expired session often redirects to an HTML login page with status 200. Send `accept: application/json` so the server answers 401, and treat text where you expect an object as an error.
- `mode: 'no-cors'` does not fix a CORS error. It gives an empty, unreadable response.
- Messages from the server may be technical or in another language. Map statuses to text for users and log the details without tokens.

## 5. Prove it

Start a small local server and test: 200 JSON, 204, 404 with JSON, 500 with HTML, invalid JSON, a hanging response, a hanging body, 503 twice then 200, 429 with `Retry-After`, abort during the wait, and a POST that returns 503. The POST must reach the server exactly once.

## Report

List the contract, the defaults (timeout, retries, which methods), call sites moved, call sites left alone and why, and the test results. Point out every write that still has no protection against a double send.
