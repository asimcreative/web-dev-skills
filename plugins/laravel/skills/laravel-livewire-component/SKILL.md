---
name: laravel-livewire-component
description: Builds Livewire 4 components for Laravel with validation, loading states, authorization on every action, locked properties and small payloads, and tests them. Use when writing a Livewire form, table or modal, a user can change another record by editing wire:model or action arguments, CorruptComponentPayloadException or wire:key errors appear, a component is slow or sends huge payloads, or upgrading from Livewire 3.
license: MIT
---

# Laravel Livewire component

Every public property and every action argument of a Livewire component can be changed in the browser. Code that looks like a server-side method is an HTTP endpoint. Most Livewire bugs and leaks come from forgetting that.

## 1. Learn the setup first

```bash
composer show livewire/livewire
cat config/livewire.php
```

Livewire 4 (current) defaults to single-file components (`make:livewire` creates `resources/views/components/⚡name.blade.php` with PHP and Blade together). Class components still work; set `make_command.type` to `class` in config if the project uses them. Match the project's existing style.

Full-page components use `Route::livewire('/orders', 'pages::orders.index')` in v4.

## 2. Treat state and actions as input

```php
#[Locked]
public int $orderId;

public string $note = '';

public function mount(Order $order): void
{
    $this->authorize('update', $order);
    $this->orderId = $order->id;
}

#[Computed]
public function order(): Order
{
    return Order::query()->whereBelongsTo(auth()->user()->team)->findOrFail($this->orderId);
}

public function save(): void
{
    $this->authorize('update', $this->order);
    $validated = $this->validate(['note' => ['required', 'string', 'max:1000']]);
    $this->order->update($validated);
}
```

- `#[Locked]` throws if the browser changes the value. Use it for IDs and anything the user must not set.
- A public Eloquent model property cannot be swapped for another ID, but it is re-fetched without your query scopes on each request. Re-authorize before acting.
- Authorize inside each action. `mount()` runs once; later requests skip it.
- Action arguments are untrusted: `wire:click="delete({{ $id }})"` can be edited to any ID.
- Make helper methods `protected` or `private`. Public methods can be called from the browser even with no button.
- Route middleware such as `can:` is re-applied to later Livewire requests only for the middleware Livewire knows. Add your own with `Livewire::addPersistentMiddleware()`.

## 3. Keep the payload small

Public properties go to the browser and back on every request. Do not store collections or large arrays in them.

- Load lists in `#[Computed]` methods or in `render()`. They are not sent to the browser.
- Use `WithPagination` for tables.
- Every property value is visible in the page source, so do not put secrets or other users' data there.

## 4. wire:model timing

- `wire:model` syncs on the next action, not on each keystroke. `wire:model.live` sends on input (debounced). Use `.live` only where results must update while typing.
- In Livewire 4.1, `.blur` and `.change` also delay the client-side value. For the v3 behavior write `wire:model.live.blur`.
- Validate with `$this->validate()` in the action even when using `#[Validate]` attributes, so untouched fields are checked too. A `rules()` method only runs on `validate()`.

## 5. Lists and loading states

- Every element rendered in a loop needs a unique `wire:key`, and every child component in a loop needs `:key`. Missing keys cause wrong rows to update after sorting or deleting.
- Show loading state with `wire:loading` and `wire:target="save"`, or the `data-loading` attribute Livewire adds to the element that triggered the request. Disable submit buttons while saving to stop double submits; the server must still be safe if one gets through.
- Livewire 4 tags must be closed (`<livewire:orders.table />`). An unclosed tag swallows the content after it as a slot.

## 6. Uploads

Use `WithFileUploads`, validate with the same rules as a normal upload, then store with `->store()`. Temporary uploads go to a `livewire-tmp` folder; on S3 schedule the cleanup the Livewire docs describe. The name `upload` is reserved; do not use it for a method or property.

## 7. Test

```php
public function test_user_cannot_save_a_note_on_another_teams_order(): void
{
    $order = Order::factory()->create();

    Livewire::actingAs(User::factory()->create())
        ->test('orders.note', ['order' => $order])
        ->assertForbidden();
}

public function test_locked_order_id_cannot_be_changed(): void
{
    $order = Order::factory()->create();

    $this->expectException(CannotUpdateLockedPropertyException::class);

    Livewire::actingAs($order->team->owner)
        ->test('orders.note', ['order' => $order])
        ->set('orderId', Order::factory()->create()->id);
}
```

The exception class is `Livewire\Features\SupportLockedProperties\CannotUpdateLockedPropertyException`. Also test validation (`->set('note', '')->call('save')->assertHasErrors(['note' => 'required'])`) and the happy path with a database assertion.

## Report

List components created or changed, each public property (locked or not, why it is safe), each action and its authorization, payload size concerns addressed, and tests. Point out any v3 to v4 behavior change you relied on.
