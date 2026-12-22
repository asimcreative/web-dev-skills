---
name: laravel-reverb-realtime
description: Adds live updates to a Laravel app with broadcasting, Laravel Reverb and Echo, including private and presence channel authorization, queued broadcasts, Nginx proxying and production limits. Use when building notifications, chat, live order status or dashboards, when Echo never connects, /broadcasting/auth returns 403, events arrive late or never, the sender sees duplicates, or connections fail above about a thousand users. For polling-based updates no WebSocket server is needed.
license: MIT
---

# Laravel Reverb realtime

A broadcast passes through four parts: the event, a queue worker, the Reverb server, and the browser with Echo. When "nothing arrives", one of them is missing. And because channel names are guessable, every private channel needs a real authorization check.

## 1. Decide if WebSockets are needed

Polling every 10 to 30 seconds is simpler and enough for many dashboards and status pages. Use Reverb when updates must appear within a second, for chat, or when many clients would poll at once. Check the host can run a long-lived process on an open port behind a proxy; most shared hosting cannot.

## 2. Install

```bash
php artisan install:broadcasting
```

This installs Reverb, creates `routes/channels.php`, and adds Echo to the frontend. Then:

- `REVERB_SERVER_HOST` and `REVERB_SERVER_PORT` are where the server listens (for example `0.0.0.0:8080`). `REVERB_HOST`, `REVERB_PORT` and `REVERB_SCHEME` are the public address clients and Laravel use (for example `ws.example.com`, `443`, `https`). Mixing these two pairs is the most common setup error.
- The `VITE_REVERB_*` values are compiled into the JavaScript. After changing them, rebuild the assets.
- `allowed_origins` in `config/reverb.php` defaults to `['*']`. Set your domains.

## 3. Events

```php
class OrderStatusUpdated implements ShouldBroadcast, ShouldDispatchAfterCommit
{
    use Dispatchable, InteractsWithSockets, SerializesModels;

    public function __construct(public Order $order) {}

    public function broadcastOn(): array
    {
        return [new PrivateChannel('orders.'.$this->order->id)];
    }

    public function broadcastWith(): array
    {
        return ['id' => $this->order->id, 'status' => $this->order->status->value];
    }
}
```

- `ShouldBroadcast` goes through the queue. Without a running worker nothing is sent. `ShouldBroadcastNow` skips the queue but slows the request.
- `ShouldDispatchAfterCommit` stops broadcasts for changes that are rolled back.
- `broadcastWith()` controls the payload. Without it, every public property is serialized, including whole models with hidden relations. Reverb also rejects messages above its size limit (`REVERB_APP_MAX_MESSAGE_SIZE`, 10,000 bytes by default). Send ids and small values; let the client fetch details.
- `ShouldRescue` keeps a broken broadcast from turning the user's request into an error page.
- `broadcast($event)->toOthers()` stops the sender seeing its own update twice; it needs `InteractsWithSockets` and the `X-Socket-ID` header, which Echo adds to Axios requests. With `fetch`, add it yourself from `Echo.socketId()`.

## 4. Authorize every private channel

```php
Broadcast::channel('orders.{order}', function (User $user, Order $order) {
    return $user->id === $order->user_id || $user->can('view', $order);
});
```

- Reuse the same policy as HTTP routes. A callback that returns `true` lets any logged-in user watch any order by changing the number.
- Channel model binding does not apply scoping. Check ownership or tenant inside the callback.
- 403 on `/broadcasting/auth` usually means the user is not logged in on the guard used (pass `['guards' => [...]]`), the session cookie is not sent (domain or SameSite), or the callback returned false.
- Presence channels return an array of user data shown to all members. Return only id and name.
- `php artisan channel:list` shows registered channels.

## 5. Run it in production

- Run `php artisan reverb:start` under Supervisor or systemd, and `php artisan reverb:restart` on every deploy, because it keeps old code in memory.
- Proxy both `/app` (WebSocket) and `/apps` (HTTP API from Laravel) through Nginx with the `Upgrade` and `Connection` headers, and terminate TLS there.
- The default event loop handles about 1,024 open connections. Beyond that install the `uv` PHP extension, and raise `ulimit -n`, Nginx `worker_connections` and `worker_rlimit_nofile`, and Supervisor's `minfds`.
- More than one Reverb server needs `REVERB_SCALING_ENABLED=true` and a shared Redis.
- Use `php artisan reverb:start --debug` briefly to see traffic.

## 6. Debug in order

1. Browser devtools, Network, WS: does the socket open (101)? If not, check host, port, scheme and the proxy.
2. Does the private subscription get 200 from `/broadcasting/auth`?
3. Is the event in the queue and processed (`queue:work` output, `failed_jobs`)?
4. Does `reverb:start --debug` show the message?
5. Is the client listening for the right name? Echo expects `.OrderStatusUpdated` with a leading dot when you set `broadcastAs()`.

## 7. Test

Use `Event::fake()` and assert the event was dispatched with the right channel and payload. Test the channel callback directly for owner, other user and guest. One manual run with two browsers confirms the whole path.

## Report

Give channels with their authorization rule, events and payload sizes, the server and proxy setup, limits raised, the restart step in deploys, and test results. Opening ports or changing Nginx and Supervisor on a live server needs the user's approval.
