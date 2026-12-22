---
name: laravel-action-classes
description: Moves business logic out of Laravel controllers, Livewire components and jobs into small single-purpose action classes that are easy to test and reuse from HTTP, console and queues. Use when a controller is hundreds of lines long, the same logic is copied between a controller, an API and a command, a fat model or service class grows, or tests need HTTP for every rule. Not for adding layers to code that is already simple.
license: MIT
---

# Laravel action classes

The goal is one place for each business operation, callable from anywhere, with the side effects in a known order. Moving code into an action without fixing its inputs just relocates the mess: an action that takes the `Request` is still a controller.

## 1. Decide if it is worth it

Extract an action when at least one is true:

- The same operation is triggered from two places (web form and API, controller and import, admin and customer).
- The controller method does more than validate, authorize, call, and respond.
- The operation has several writes and side effects that must happen in order.

Leave simple CRUD in the controller. Three lines that call `create()` gain nothing from a class.

## 2. Shape of an action

```php
final class PlaceOrder
{
    public function __construct(
        private readonly PriceCalculator $prices,
    ) {}

    /** @param array<int, array{product_id: int, quantity: int}> $lines */
    public function handle(Customer $customer, array $lines, ?string $couponCode = null): Order
    {
        $order = DB::transaction(function () use ($customer, $lines, $couponCode) {
            $order = $customer->orders()->create([
                'status' => OrderStatus::Pending,
                'coupon_code' => $couponCode,
            ]);

            foreach ($lines as $line) {
                $product = Product::whereKey($line['product_id'])->lockForUpdate()->firstOrFail();

                if ($product->stock < $line['quantity']) {
                    throw new OutOfStock($product);
                }

                $product->decrement('stock', $line['quantity']);
                $order->items()->create([
                    'product_id' => $product->id,
                    'quantity' => $line['quantity'],
                    'unit_price_cents' => $product->price_cents,
                ]);
            }

            $order->update(['total_cents' => $this->prices->total($order->fresh('items'), $couponCode)]);

            return $order;
        });

        SendOrderConfirmation::dispatch($order);

        return $order;
    }
}
```

Rules:

- **Plain inputs.** Models, scalars, enums or a small data object. Never `Request`, never `$request->all()`. Validation and authorization stay at the edge (Form Request, policy) because each caller has different rules.
- **One public method.** `handle()` or `__invoke()`; pick one name for the whole codebase.
- **Dependencies in the constructor**, resolved by the container. Then `app(PlaceOrder::class)` or method injection works everywhere.
- **Transactions inside, side effects after.** Jobs, mail and HTTP calls go after the commit, or use `afterCommit()`.
- **Return the result.** Throw a named exception for business failures (`OutOfStock`) and let the caller turn it into a 422, a console error or a failed job.
- **No state between calls.** The container may reuse the instance, and under Octane it lives for many requests.

## 3. Call it from each edge

```php
public function store(StoreOrderRequest $request, PlaceOrder $placeOrder): RedirectResponse
{
    try {
        $order = $placeOrder->handle($request->user()->customer, $request->validated('lines'), $request->validated('coupon'));
    } catch (OutOfStock $e) {
        return back()->withErrors(['lines' => $e->getMessage()])->withInput();
    }

    return to_route('orders.show', $order);
}
```

An import command and an API controller call the same `handle()` with their own validation.

## 4. Refactor safely

1. Write a feature test for the current behavior through HTTP first, including one failure case.
2. Move the code into the action unchanged, call it from the controller, run the tests.
3. Only then clean up inside the action.
4. Replace the other copies one at a time, with a test for each caller.

## 5. Test the action directly

```php
public function test_placing_an_order_reduces_stock_and_queues_confirmation(): void
{
    Queue::fake();
    $product = Product::factory()->create(['stock' => 5, 'price_cents' => 1000]);
    $customer = Customer::factory()->create();

    $order = app(PlaceOrder::class)->handle($customer, [['product_id' => $product->id, 'quantity' => 2]]);

    $this->assertSame(3, $product->fresh()->stock);
    $this->assertSame(2000, $order->total_cents);
    Queue::assertPushed(SendOrderConfirmation::class);
}
```

Keep one HTTP test per caller for validation and authorization; test business rules on the action.

## Report

List the actions created, their inputs and outputs, the callers switched over, side effects and when they run, and the tests before and after. Note any behavior that changed on purpose.
