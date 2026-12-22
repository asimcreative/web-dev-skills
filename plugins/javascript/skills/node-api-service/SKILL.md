---
name: node-api-service
description: Builds or fixes the process shell around a small Node.js HTTP service, such as an Express or node:http API, with config checked at startup, server timeouts, separate liveness and readiness checks, graceful shutdown on SIGTERM with a deadline, and crash handling. Use when deploys drop requests or cause 502s, docker stop waits 10 seconds then kills, shutdown hangs, a database blip restarts every instance, or ECONNRESET appears behind a load balancer. For unit files use linux-systemd-service.
license: MIT
---

# Node service: startup, health and shutdown

The route handlers are usually fine. Requests get lost around them: when a deploy kills the process mid-request, when the proxy reuses a connection Node already closed, and when a health check restarts every instance because the database was slow for a second.

## 1. Facts to collect

- `node -v`. Node 22 reaches end of life in April 2027; prefer 24 or 26.
- Framework. An Express app or Koa's `app.callback()` fits `http.createServer` as below. Fastify and NestJS own the server; use their close hooks with the same order of steps.
- What stops the process, and how long it waits before killing it: `docker stop` 10 s, Kubernetes `terminationGracePeriodSeconds` 30 s, systemd `TimeoutStopSec` 90 s, PM2 `kill_timeout` 1.6 s by default.
- What sits in front (Nginx, a cloud load balancer) and its idle timeout for upstream connections.
- Which dependencies the service cannot work without, and the longest legitimate request (uploads, exports).

## 2. The shell

`app` is the Express app or any `(req, res)` handler. `db` stands for the client the service needs, with a cheap `ping()` (for example `pool.query('SELECT 1')`) and `end()`.

```js
import http from 'node:http';
import { setTimeout as sleep } from 'node:timers/promises';
import { app } from './app.mjs';
import { db } from './db.mjs';

function num(name, fallback) {
  const value = Number(process.env[name] ?? fallback);
  if (!Number.isFinite(value)) throw new Error(`${name} must be a number`);
  return value;
}
const config = {
  port: num('PORT', 3000),
  host: process.env.HOST ?? '127.0.0.1',
  drainDelayMs: num('DRAIN_DELAY_MS', 0),
  shutdownTimeoutMs: num('SHUTDOWN_TIMEOUT_MS', 20_000),
};

const log = (level, msg, extra = {}) =>
  console.log(JSON.stringify({ time: new Date().toISOString(), level, msg, ...extra }));
const sendJson = (res, status, body) => {
  res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(body));
};

let ready = false;
let draining = false;

async function readyz(res) {
  if (!ready || draining) return sendJson(res, 503, { status: draining ? 'draining' : 'starting' });
  try {
    const timeout = sleep(1000, null, { ref: false }).then(() => { throw new Error('timed out after 1000 ms'); });
    await Promise.race([db.ping(), timeout]);
    sendJson(res, 200, { status: 'ready' });
  } catch (error) {
    log('warn', 'readiness check failed', { check: 'database', error: error.message });
    sendJson(res, 503, { status: 'unavailable', failed: 'database' });
  }
}

const server = http.createServer(
  { requestTimeout: 30_000, headersTimeout: 10_000, keepAliveTimeout: 65_000 },
  (req, res) => {
    if (draining) res.setHeader('Connection', 'close');
    const path = req.url.split('?')[0];
    if (path === '/livez') return sendJson(res, 200, { status: 'ok' });
    if (path === '/readyz') return void readyz(res);
    Promise.resolve(app(req, res)).catch((error) => {
      log('error', 'request failed', { error: error.stack });
      if (!res.headersSent) sendJson(res, 500, { error: 'internal' });
      else res.destroy();
    });
  },
);

async function shutdown(signal) {
  if (draining) return;
  draining = true;
  log('info', 'shutdown started', { signal });
  setTimeout(() => {
    log('error', 'shutdown deadline passed, forcing exit');
    process.exit(1);
  }, config.shutdownTimeoutMs).unref();

  await sleep(config.drainDelayMs);
  const closed = new Promise((resolve) => server.close(resolve));
  const reaper = setInterval(() => server.closeIdleConnections(), 500);
  await closed;
  clearInterval(reaper);
  await db.end();
  log('info', 'shutdown complete');
}

process.once('SIGTERM', () => shutdown('SIGTERM'));
process.once('SIGINT', () => shutdown('SIGINT'));
process.on('uncaughtException', (error) => {
  log('fatal', 'uncaught exception', { error: error.stack });
  process.exit(1);
});

server.listen(config.port, config.host, () => {
  ready = true;
  log('info', 'listening', { port: config.port, host: config.host });
});
```

## 3. Why each part is there

- **Config fails fast**, at start where the deploy notices, not on the first request at night.
- **`headersTimeout` must not exceed `requestTimeout`**, or Node throws `ERR_OUT_OF_RANGE` at startup. `requestTimeout` answers slow uploads with 408; size it to the longest real request.
- **`keepAliveTimeout` must outlive the proxy.** Node's default is 5 seconds; many load balancers keep idle upstream connections for 60. When Node closes first, the proxy sends a request into a closing socket and users get an occasional 502 or `ECONNRESET`.
- **Health routes bypass the app**: no auth, rate limit, session or request log, and `no-store`. Do not expose them publicly through the proxy.
- **Liveness checks only the process.** If it checked the database, a database outage would restart every instance and make things worse.
- **Readiness checks dependencies with a short timeout**, so a hanging database gives 503 in a second instead of holding the probe. The response names the failed check; the error text goes to the log. The timeout timer is not ref'd, so it never delays exit. Probes run often: keep the check cheap or cache it for a second or two.
- **Draining starts with readiness.** It turns 503 while the server still answers, so a polling load balancer stops sending traffic. Kubernetes removes the pod from endpoints at the same time as it sends `SIGTERM`, so a drain delay of 5 to 10 seconds there prevents refused connections.
- **`server.close()` alone can hang.** It closes idle keep-alive connections once, when called. A connection whose request finishes later stays open until `keepAliveTimeout`. In a test with a 65 second keep-alive, shutdown ran into the deadline and exited 1. `Connection: close` and the idle-connection loop fix that.
- **The deadline is a backstop.** Drain delay plus the longest request plus cleanup must fit under it, and it must be under the supervisor's kill timeout.
- **The process exits by emptying the event loop.** If "shutdown complete" is logged but the process lives until the deadline, an interval, client socket or queue consumer is still open; `process.getActiveResourcesInfo()` shows what. Close it in `shutdown()`.
- **Uncaught exceptions end the process.** State is unknown after one; log it and let the supervisor start a clean process. Unhandled rejections already crash by default; keep that.

## 4. Signals must reach Node

- Start `node server.mjs` directly. `npm start` and shell wrappers do not reliably pass `SIGTERM` on.
- In a Dockerfile use the exec form, `CMD ["node", "server.mjs"]`. The shell form can leave `/bin/sh` as process 1, which does not forward the signal, and `docker stop` kills the app after 10 seconds.
- As process 1 in a container, Node gets no default signal behavior: without a `SIGTERM` handler it ignores the signal. The handler above covers that; `docker run --init` also reaps zombie child processes.
- PM2 stops apps with `SIGINT`, handled above. Raise its `kill_timeout` to match the deadline, or it kills the process after 1.6 seconds.

## 5. Prove it

On Linux or macOS, with a route that takes a few seconds:

```bash
PORT=3999 DRAIN_DELAY_MS=2000 node server.mjs &
PID=$!
sleep 1
curl -s localhost:3999/livez; echo; curl -s localhost:3999/readyz; echo
curl -s -o /dev/null -w 'slow request %{http_code}\n' localhost:3999/reports/slow &
sleep 0.5
kill -TERM "$PID"
sleep 0.5
curl -s -w ' %{http_code}\n' localhost:3999/readyz
wait "$PID"; echo "exit code $?"
```

Expect readiness `503 draining` during the delay, the slow request to finish with 200, then exit code 0 soon after. Repeat with the database stopped: liveness 200, readiness 503 within about a second. Repeat with a request longer than `SHUTDOWN_TIMEOUT_MS`: the deadline message and exit code 1. Then run the real stop command (`docker stop`, `systemctl stop`) and time it.

## Report

State the timeouts chosen and the proxy value they were matched to, what each health endpoint checks, the shutdown order and deadline against the supervisor's limit, how the process is started, and the test results. Restarting or redeploying a production service, and changing load balancer or probe settings, need the user's approval.
