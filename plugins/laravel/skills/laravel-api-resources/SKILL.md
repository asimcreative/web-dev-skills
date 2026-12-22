---
name: laravel-api-resources
description: Shapes Laravel JSON responses with API resources, covering stable field names, conditional and relationship fields without N+1, pagination meta, status codes, and optional JSON:API format. Use when returning models from an API, a response leaks hidden columns, nested data triggers hundreds of queries, the "data" wrapper or pagination links are wrong, or the API contract changed by accident after a model edit.
license: MIT
---

# Laravel API resources

Returning a model directly makes the database schema your public contract. Rename a column and every mobile app breaks. A resource is the contract. The common bugs are relations loaded inside the resource, fields that appear only sometimes, and secrets that pass through.

## 1. Decide the contract first

- Who consumes it: your own frontend, mobile apps you cannot force to update, or other companies?
- Field naming (`snake_case` or `camelCase`) and date format, applied everywhere.
- Money as integer minor units or as a decimal string. Never a float.
- IDs: auto-increment integers reveal record counts. Consider a public UUID or ULID column.
- Plain resources or the JSON:API format. Laravel 13 ships `JsonApiResource` (`make:resource --json-api`) with includes and sparse fieldsets. Use it only if clients want that spec.

## 2. Write the resource

```php
class OrderResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->public_id,
            'status' => $this->status->value,
            'total' => ['amount' => $this->total_cents, 'currency' => $this->currency],
            'placed_at' => $this->created_at?->toIso8601String(),
            'customer' => CustomerResource::make($this->whenLoaded('customer')),
            'items' => OrderItemResource::collection($this->whenLoaded('items')),
            'items_count' => $this->whenCounted('items'),
            'internal_notes' => $this->when($request->user()?->can('viewInternal', $this->resource), $this->internal_notes),
            'links' => ['self' => route('api.orders.show', $this->public_id)],
        ];
    }
}
```

- `whenLoaded`, `whenCounted` and `whenAggregated` print a relation only if the controller loaded it. Plain `$this->customer` in a resource lazy loads, once per row of a list.
- Never use `parent::toArray($request)` in a public API. It returns every visible column, and the next migration adds to the contract.
- `$this->when(false, ...)` removes the key. Clients must accept missing keys, so document which keys are conditional.

## 3. Load what the resource prints, in the controller

```php
public function index(Request $request)
{
    $orders = $request->user()->orders()
        ->with(['customer', 'items.product'])
        ->withCount('items')
        ->latest('id')
        ->paginate(min($request->integer('per_page', 25), 100));

    return OrderResource::collection($orders);
}
```

Cap `per_page`. Without a maximum, `?per_page=1000000` loads the whole table.

## 4. Responses and status codes

| Action | Return |
| --- | --- |
| Create | `OrderResource::make($order)->response()->setStatusCode(201)` |
| Show or update | `OrderResource::make($order)` |
| Delete | `response()->noContent()` (204) |
| Validation failure | 422, automatic from Form Requests |
| Not found or not allowed to know | 404 |

For an API, make every error JSON. New apps already have `shouldRenderJsonWhen()` in `bootstrap/app.php` for `api/*`; older apps may not. Without it, a client that forgets the `Accept: application/json` header gets an HTML redirect to `/login`.

## 5. Wrapping and pagination

- A single resource is wrapped in `data`. `JsonResource::withoutWrapping()` in a service provider removes that for single resources and plain collections, but paginated responses keep `data`, `links` and `meta`.
- Paginated `links` use the current URL. Behind a proxy, set trusted proxies or the links point to `http://` or the internal host.
- `cursorPaginate()` returns `next_cursor` and no total. It is faster on large tables but cannot jump to page 7. Choose before clients depend on the shape.
- Customize `links` and `meta` with `paginationInformation()` on a collection class.

## 6. Keep the contract from drifting

- Hidden on the model is not enough. A resource that names `$this->api_token` prints it anyway.
- A field you cannot remove yet: keep it, mark it deprecated in the docs, and add the replacement next to it. Remove fields only in a new API version.
- Enum values and date formats are part of the contract. Changing a case value breaks clients.

Lock the shape with a test:

```php
public function test_order_show_has_a_stable_shape(): void
{
    $order = Order::factory()->for($this->user)->hasItems(2)->create();

    $this->actingAs($this->user)
        ->getJson(route('api.orders.show', $order->public_id))
        ->assertOk()
        ->assertJsonStructure(['data' => ['id', 'status', 'total' => ['amount', 'currency'], 'placed_at', 'links']])
        ->assertJsonMissingPath('data.internal_notes')
        ->assertJsonPath('data.total.currency', $order->currency);
}
```

Add a list test that asserts the query count does not grow with the number of rows; see laravel-slow-query-fix.

## Report

Show an example response for show and index, the list of conditional fields, the relations each endpoint loads, status codes, and the tests. Point out any field removed or renamed, since that is a breaking change for clients, and ask before shipping it.
