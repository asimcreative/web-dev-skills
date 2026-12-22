---
name: laravel-inertia-page
description: Builds Laravel Inertia pages (React, Vue or Svelte) with lean props, shared data that leaks nothing, partial reloads, deferred and optional props, forms with validation errors and redirects that behave. Use when adding an Inertia page, a page sends too much data or exposes hidden fields in the page source, partial reloads still run every query, forms lose errors, PUT or DELETE redirects misbehave, or upgrading to Inertia 3.
license: MIT
---

# Laravel Inertia page

Every prop is printed into the HTML as JSON on the first visit. If a controller passes a model, every visible column is public, and anything in shared data is public on every page. Most Inertia work is deciding what to send, when.

## 1. Learn the setup first

```bash
composer show inertiajs/inertia-laravel
grep -E '"@inertiajs/(react|vue3|svelte)"' package.json
```

Inertia 3 is current. It removed Axios from the client, renamed `Inertia::lazy()` to `Inertia::optional()`, restructured `config/inertia.php` (`pages` section) and renamed the client `invalid` and `exception` events. Read the upgrade guide before mixing examples from v1 or v2. Starter kits also use Wayfinder for typed routes; check if the project does.

## 2. Send only what the page shows

```php
public function index(Request $request): Response
{
    return Inertia::render('orders/index', [
        'filters' => $request->only(['status', 'search']),
        'orders' => fn () => OrderResource::collection(
            $request->user()->orders()
                ->with('customer:id,name')
                ->filter($request->only(['status', 'search']))
                ->latest('id')
                ->paginate(20)
                ->withQueryString()
        ),
        'stats' => Inertia::defer(fn () => $this->stats->forUser($request->user())),
        'exportFormats' => Inertia::optional(fn () => ExportFormat::cases()),
    ]);
}
```

- Use an API resource or `->only([...])` for every model. Never pass a model or `User` as is.
- Wrap props in closures. A plain value is computed on every request, including partial reloads that did not ask for it.
- `Inertia::defer()` loads after the first paint in a second request; good for slow widgets.
- `Inertia::optional()` is never sent unless a partial reload asks for it.
- `Inertia::always()` is sent even on partial reloads.

| Prop | First visit | Partial reload | Evaluated |
| --- | --- | --- | --- |
| Plain value | Yes | Only if requested | Always |
| Closure | Yes | Only if requested | Only when sent |
| `optional()` | No | Only if requested | Only when sent |
| `always()` | Yes | Yes | Always |
| `defer()` | After first render | If requested | Only when sent |

## 3. Shared data

```php
class HandleInertiaRequests extends Middleware
{
    public function share(Request $request): array
    {
        return [
            ...parent::share($request),
            'auth' => [
                'user' => fn () => $request->user()?->only(['id', 'name', 'avatar_url']),
                'can' => fn () => [
                    'manageBilling' => $request->user()?->can('manage-billing') ?? false,
                ],
            ],
            'flash' => fn () => ['success' => $request->session()->get('success')],
        ];
    }
}
```

Everything here goes to every page. Keep it to the user summary, permissions the layout needs and flash messages. Use `Inertia::once()` for data that rarely changes, so the client keeps it across visits.

Permission flags in props control the UI only. The controller must still authorize every action.

## 4. Forms and redirects

- Submit with `useForm` or the `<Form>` component; validation errors come back automatically as `errors` when the controller redirects back after a failed Form Request.
- After `POST`, `PUT`, `PATCH` or `DELETE`, redirect (`to_route()` or `back()`). The Inertia middleware turns 302 into 303 for `PUT`, `PATCH` and `DELETE` so the browser follows with `GET`.
- To send the browser outside the Inertia app (payment page, file download, another domain), return `Inertia::location($url)`.
- Use named error bags when one page has several forms.

## 5. Partial reloads, pagination and filters

Client calls such as `router.reload({ only: ['orders'] })` or a visit with `only` skip other props, but only props wrapped in closures skip their queries. Keep filters in the query string (`withQueryString()`) so links, back button and reload agree.

## 6. Version, errors and history

- `version()` in `HandleInertiaRequests` uses the Vite manifest hash by default. When it changes, the next visit returns 409 and a full reload; that is normal right after a deploy.
- In production, render error pages as Inertia responses from the exception handler, or users see a raw modal with an HTML error page.
- Sensitive pages: enable history encryption (`Inertia::encryptHistory()` or the config value) and call `Inertia::clearHistory()` on logout, so the back button does not show old data. It needs HTTPS.

## 7. Test

```php
public function test_orders_page_lists_only_the_users_orders(): void
{
    $user = User::factory()->hasOrders(3)->create();
    Order::factory()->create();

    $this->actingAs($user)
        ->get(route('orders.index'))
        ->assertInertia(fn (AssertableInertia $page) => $page
            ->component('orders/index')
            ->has('orders.data', 3)
            ->missing('orders.data.0.customer.email')
            ->where('auth.user.id', $user->id)
        );
}
```

With `testing.ensure_pages_exist` on (the default), the test fails if the page file is missing. Test deferred props with `->loadDeferredProps(...)` and partial reloads with `->reloadOnly(...)` where your version supports them.

## Report

List each page with its props (type, source, approximate size), shared data, deferred or optional props, form endpoints and redirects, and the tests. Flag any prop that exposes data the user should not see.
