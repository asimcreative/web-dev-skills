---
name: laravel-events-listeners
description: Uses Laravel events, listeners and model observers where they help, with queued and after-commit listeners, and fixes listeners that run twice, run before the data is saved, or never run. Use when deciding between an event and a direct call, a listener fires twice, model events do not fire on bulk updates, Event::fake breaks factories, or side effects happen even though the transaction rolled back.
license: MIT
---

# Laravel events and listeners

Events decouple code, which also hides it. A reader of `PlaceOrder` cannot see that five listeners send mail, call an ERP and update stock. Use events when several independent reactions exist or a package must hook in. For one required step, call it directly.

## 1. Choose the tool

| Need | Use |
| --- | --- |
| One required follow-up step | A direct call, or a job dispatched from the action |
| Several independent reactions, possibly added later | An event with listeners |
| React to every save of a model, wherever it happens | An observer, kept small |
| A reaction that may be slow or call other services | A queued listener |

## 2. Know how listeners are registered

Since Laravel 11, listeners in `app/Listeners` are discovered by the type of their `handle()` argument. If the same listener is also registered with `Event::listen()` or an old `EventServiceProvider` `$listen` array, it runs twice. Check with:

```bash
php artisan event:list --event="App\Events\OrderPlaced"
```

A listener listed twice is registered twice. Remove the manual line. In production run `php artisan event:cache` (or `optimize`) during deploy, and `event:clear` if listeners change and the cache is stale.

## 3. Respect transactions

An event dispatched inside a transaction reaches its listeners before the commit. If the transaction rolls back, the email is already sent. If the listener is queued, the job may run before the row exists.

```php
class OrderPlaced implements ShouldDispatchAfterCommit
{
    public function __construct(public Order $order) {}
}

class SyncOrderToErp implements ShouldQueueAfterCommit
{
    public function handle(OrderPlaced $event): void
    {
        // ...
    }
}
```

`ShouldDispatchAfterCommit` on the event delays every listener. `ShouldQueueAfterCommit` on a listener delays that queued listener only. Observers use `ShouldHandleEventsAfterCommit`. Outside a transaction they all run at once.

## 4. Model events do not cover everything

Observers and `creating`, `updated`, `deleted` events fire only when Eloquent loads and saves models one by one. These skip them:

- `Order::where(...)->update([...])` and `->delete()` on a query
- `insert()`, `upsert()`, `DB::table()`
- `saveQuietly()`, `incrementQuietly()` and anything inside `Model::withoutEvents()`

If an audit log or cache invalidation depends on model events, grep for these calls, or do the work in the action instead.

Do not put slow or remote work in model observers. A loop that updates 1,000 models then makes 1,000 API calls inside the request.

## 5. Queued listeners

- Implement `ShouldQueue`. Set `$tries`, `backoff()`, `$timeout` and the queue as for jobs (attributes such as `#[Tries]` and `#[Queue]` on Laravel 13).
- Add `shouldQueue($event)` to skip queuing when nothing needs doing.
- The event is serialized. Models in it are re-fetched when the listener runs, so a deleted model fails the listener unless you handle it.
- Each queued listener is its own job. One failing listener does not stop the others, but sync listeners run in order and an exception in one stops the rest and the request.
- Laravel 13 adds `#[DebounceFor]` for listeners that should handle only the latest of many events, such as reindexing a product.

## 6. Testing

```php
public function test_placing_an_order_dispatches_order_placed(): void
{
    $customer = Customer::factory()->create();
    Event::fake([OrderPlaced::class]);

    app(PlaceOrder::class)->handle($customer, $this->lines());

    Event::assertDispatched(OrderPlaced::class, fn ($e) => $e->order->customer->is($customer));
}
```

- `Event::fake()` with no list stops all listeners, including model events that factories need (for example UUID generation in `creating`). Fake only the events you assert, or create factory data first.
- `Event::assertListening(OrderPlaced::class, SyncOrderToErp::class)` checks the wiring.
- Test each listener by calling `handle()` with a real event object.

## Report

List the events, their listeners (sync or queued, after commit or not), observers, any duplicate registration removed, bulk queries that bypass model events, and the tests. Ask before enabling listeners that send mail or call external systems in production.
