---
name: laravel-form-requests
description: Writes Laravel Form Requests with correct validation rules, authorization, input preparation and messages, and fixes rules that let bad data through. Use when adding validation to a controller, moving $request->validate() into a FormRequest, a unique rule fails on update, nested arrays or JSON input are not validated, extra fields reach the database, or a request returns 403 or 422 unexpectedly.
license: MIT
---

# Laravel form requests

The rules usually look fine. The bugs are in what they do not say: keys nobody listed that still reach `create()`, an `exists` rule that accepts another company's ID, a `min:5` that counts characters instead of value.

## 1. Know the order Laravel runs things in

1. `prepareForValidation()` changes input.
2. `authorize()` runs. `false` returns 403 and no rules run.
3. `rules()` and then `after()` run. Failure redirects back with errors, or returns 422 JSON when the request expects JSON.
4. `passedValidation()` runs.
5. The controller gets the request. Use `$request->validated()` or `$request->safe()`, never `$request->all()`.

## 2. Write the request

```php
class UpdateOrderRequest extends FormRequest
{
    protected $stopOnFirstFailure = false;

    public function authorize(): bool
    {
        return $this->user()->can('update', $this->route('order'));
    }

    protected function prepareForValidation(): void
    {
        $this->merge([
            'email' => is_string($this->email) ? Str::lower(trim($this->email)) : $this->email,
            'phone' => is_string($this->phone) ? preg_replace('/\D+/', '', $this->phone) : $this->phone,
        ]);
    }

    public function rules(): array
    {
        $teamId = $this->user()->team_id;

        return [
            'email' => ['required', 'email:rfc', 'max:255',
                Rule::unique('customers')->where('team_id', $teamId)->ignore($this->route('order')->customer_id)],
            'phone' => ['nullable', 'string', 'max:20'],
            'status' => ['required', Rule::enum(OrderStatus::class)],
            'delivery_date' => ['nullable', 'date', 'after_or_equal:today'],
            'items' => ['required', 'array', 'min:1', 'max:100'],
            'items.*.product_id' => ['required', 'integer', 'distinct',
                Rule::exists('products', 'id')->where('team_id', $teamId)],
            'items.*.quantity' => ['required', 'integer', 'between:1,999'],
        ];
    }
}
```

## 3. Rules that do not do what they seem to

| Rule as written | What happens | Write instead |
| --- | --- | --- |
| `'qty' => 'min:5'` | For a string such as `"7"` it checks length | Add `integer` or `numeric` |
| `'active' => 'boolean'` | Rejects `"false"`, `"on"`, `"yes"` from forms and JSON clients | `boolean` for `0`, `1`, `true`, `false`; or read with `$request->boolean()` |
| `'meta' => 'array'` | `validated()` returns every key inside, including ones you never named | List children (`meta.color`) or use `array:color,size` |
| `'role' => 'string'` on a profile form | Any user can send `role=admin` if the model allows it | Do not accept the field; keep it out of `$fillable` |
| `'customer_id' => 'exists:customers,id'` | Accepts any customer in the database | `Rule::exists(...)->where('team_id', ...)` |
| `'email' => 'unique:users'` on update | Fails against the user's own row | `Rule::unique('users')->ignore($user->id)` with the ID from the route or auth, never from input |
| `unique` on a soft-deleted table | Deleted rows still block reuse | `->withoutTrashed()`, and match the database index |
| `'image' => 'image'` | Trusts the guessed MIME type; SVG rejected since Laravel 12 | `File::image()->max('5mb')->dimensions(...)`; see laravel-file-uploads |
| `'name' => 'string'` with an empty input | Empty strings become `null` (middleware), then fail `string` | Add `nullable` or `required` on purpose |

## 4. Choose required, nullable and sometimes deliberately

- `required`: present and not empty.
- `nullable`: may be `null`, so later rules are skipped for `null`.
- `sometimes`: only validate when the key is sent. Use it for partial updates (`PATCH`).
- `present`, `filled`, `missing`, `prohibited`, `exclude_if`: for fields that only apply in some states. `exclude_if` also removes the key from `validated()`.

## 5. Cross-field checks

Use `after()` for rules that need several fields or a query:

```php
public function after(): array
{
    return [
        function (Validator $validator) {
            if ($this->route('order')->isShipped() && $this->has('items')) {
                $validator->errors()->add('items', 'Items cannot change after shipping.');
            }
        },
    ];
}
```

A check here is still not a lock. If two requests can pass it at once (stock, seats, balances), enforce it again in a transaction; see laravel-transactions-locking.

## 6. Version-specific options

Laravel 13 adds class attributes such as `#[StopOnFirstFailure]`, `#[RedirectTo]`, `#[ErrorBag]` and `#[FailOnUnknownFields]`. The last one rejects keys that have no rule, and `FormRequest::failOnUnknownFields()` turns it on for every request. On Laravel 12 use the `$stopOnFirstFailure`, `$redirect` and `$errorBag` properties, and rely on `validated()` to drop unknown keys.

## 7. Prove it

Use a dataset so each rule has a failing case:

```php
#[DataProvider('invalidOrders')]
public function test_invalid_order_is_rejected(array $override, string $field): void
{
    $this->actingAs($this->owner)
        ->putJson(route('orders.update', $this->order), array_merge($this->validPayload(), $override))
        ->assertUnprocessable()
        ->assertJsonValidationErrors($field);
}

public static function invalidOrders(): array
{
    return [
        'quantity as text' => [['items' => [['product_id' => 1, 'quantity' => 'ten']]], 'items.0.quantity'],
        'no items' => [['items' => []], 'items'],
        'bad status' => [['status' => 'teleported'], 'status'],
    ];
}
```

Add one test with another team's `product_id` and one with an extra field such as `team_id`, and assert it is not saved.

## Report

List the requests created or changed, the rules fixed with the input that used to pass, where `$request->all()` was replaced, and the tests. Mention any rule that depends on a business decision you assumed.
