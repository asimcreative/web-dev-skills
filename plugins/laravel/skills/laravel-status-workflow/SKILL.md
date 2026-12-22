---
name: laravel-status-workflow
description: Models order, approval or ticket states in Laravel with a backed enum, an explicit transition table, a locked transition action, history rows and events after commit. Use when statuses are set directly from controllers, an order went from cancelled back to paid, two admins changed the same record at once, emails fire for a change that was rolled back, or the team asks for an approval flow. For payment retries and double orders use laravel-idempotent-checkout.
license: MIT
---

# Laravel status workflow

`$order->update(['status' => $request->status])` lets any state follow any other, loses who did it, and races with the next request. Put every change through one action that checks the move, locks the row, writes history and announces it after commit.

## 1. Draw the states with the owner

Write the states and allowed moves as a table, and for each move ask: who may do it, what must be true first, what happens after (mail, stock, refund), and can it be undone? Agree on final states. Get this approved before coding; it is a business document.

## 2. Enum with its moves

```php
enum OrderStatus: string
{
    case Pending = 'pending';
    case Paid = 'paid';
    case Shipped = 'shipped';
    case Cancelled = 'cancelled';

    /** @return list<self> */
    public function next(): array
    {
        return match ($this) {
            self::Pending => [self::Paid, self::Cancelled],
            self::Paid => [self::Shipped, self::Cancelled],
            self::Shipped, self::Cancelled => [],
        };
    }

    public function canBecome(self $to): bool
    {
        return in_array($to, $this->next(), true);
    }
}
```

`match` without a `default` fails when a case is added and not mapped, which is what you want. Store the string value; cast the column to the enum. Before deploying the cast, check the table for values that are not cases, because reading one throws `ValueError`.

## 3. One action does every change

```php
public function handle(Order $order, OrderStatus $to, ?User $by = null, ?string $reason = null): Order
{
    return DB::transaction(function () use ($order, $to, $by, $reason) {
        $locked = Order::lockForUpdate()->findOrFail($order->getKey());
        $from = $locked->status;

        if ($from === $to) {
            return $locked;
        }

        if (! $from->canBecome($to)) {
            throw new InvalidTransition($from, $to);
        }

        $locked->status = $to;
        $locked->save();

        $locked->statusChanges()->create([
            'from' => $from,
            'to' => $to,
            'user_id' => $by?->getKey(),
            'reason' => $reason,
        ]);

        OrderStatusChanged::dispatch($locked, $from, $to);

        return $locked;
    });
}
```

- **Lock and re-read.** The `$order` passed in may be minutes old. Two admins clicking "ship" and "cancel" at once would both pass the check on stale data.
- **Same state is a no-op**, not an error. Double clicks and webhook retries then do nothing.
- **Permission is separate.** Check it with a policy (`can('ship', $order)`) before calling the action; the enum only knows what is possible, not who may do it.
- **Guards that need data** (stock available, payment captured) run inside the transaction after the lock.
- If you cannot lock, use a conditional update and check the count: `Order::whereKey($id)->where('status', $from)->update(['status' => $to])` returns 0 when someone else moved first.

## 4. Side effects only after commit

Make the event implement `ShouldDispatchAfterCommit`, or queued listeners with `$afterCommit = true`. Otherwise a mail can go out for a change that was rolled back. Queue anything slow or external. Listeners must be safe to run twice.

## 5. Show the error properly

`InvalidTransition` is a user error, not a server fault. Implement `ShouldntReport` so it does not fill the error tracker, and turn it into a response: 409 with a message for JSON, `back()->withErrors(['status' => $e->getMessage()])` in a controller for HTML. If its `render()` returns `false` for HTML requests, the user sees a 500 page.

In the UI, offer only `$order->status->next()` filtered by policy, so most invalid moves never get requested.

## 6. Remove the back doors

Search for every other writer: `grep -rn "status' =>\|->status =\|'status', " app/ database/ routes/`. Replace each with the action, including seeders that create realistic data, imports, admin panels (Filament and Nova actions), and console commands. Remove `status` from `$fillable` so `update($request->all())` cannot set it. Raw `DB::table()->update()` still can; add a database check constraint on allowed values if the data is critical.

## 7. Test the table, not just one path

Generate a test for every pair of states: allowed pairs succeed and write one history row; all others throw and change nothing. Add tests for the no-op, the policy, events not dispatched when the transaction rolls back, and the conditional-update count under a simulated race.

## Report

Give the approved state table, the action and where it is called, the back doors removed, how errors appear to users, and the tests. Converting existing status values or adding constraints to live data needs the user's approval.
