---
name: laravel-multi-tenancy
description: Builds and audits tenant isolation in a Laravel app that keeps many customers in one database with a tenant_id column, covering every leak path (queries, validation, jobs, cache, files, search) and tests that prove one tenant cannot see another. Use when building a SaaS, adding teams or companies, a customer saw another company's data, or choosing between a shared database and a database per tenant.
license: MIT
---

# Laravel multi-tenancy

A global scope on the main models protects the obvious queries. Leaks come from everything that does not pass through those models: validation rules, `DB::table`, jobs, cache keys, file paths, search indexes and reports. Treat isolation as a list of paths to close, not one trait to add.

## 1. Choose the model

| Model | Fits | Cost |
| --- | --- | --- |
| Shared tables with `tenant_id` | Many small tenants, one codebase | Every query path must be scoped |
| Database per tenant | Fewer, larger tenants, contract or legal isolation | Migrations run per tenant, connection switching, harder reporting |
| Shared first, large tenants moved out later | Most SaaS products | Keep tenant lookup in one place so the connection can change |

For a database per tenant, a package such as stancl/tenancy handles connection switching, queues and storage. The rest of this skill covers shared tables.

## 2. Identify the tenant once, early

- Web: from the subdomain or custom domain, or from the user's current team. Never from a request parameter the client can change.
- API: from the token's user.
- Store it in one scoped service (for example `CurrentTenant`) and in `Context::add('tenant_id', $id)`. Context is copied into queued jobs automatically.

The middleware that sets the tenant must run before `SubstituteBindings`, or route model binding queries without a tenant. Set it with `$middleware->priority()` or `prependToPriorityList()` in `bootstrap/app.php`.

## 3. Scope models and refuse to run without a tenant

```php
trait BelongsToTenant
{
    public static function bootBelongsToTenant(): void
    {
        static::addGlobalScope('tenant', function (Builder $query) {
            $tenantId = app(CurrentTenant::class)->id()
                ?? throw new LogicException('No tenant set for '.static::class);

            $query->where($query->qualifyColumn('tenant_id'), $tenantId);
        });

        static::creating(function (Model $model) {
            $model->tenant_id ??= app(CurrentTenant::class)->id();
        });
    }
}
```

Throwing when no tenant is set turns a silent leak into a loud error. Admin tools that must cross tenants call `withoutGlobalScope('tenant')` explicitly, and that call is easy to grep and review.

## 4. Close the paths the scope does not cover

| Path | Leak | Fix |
| --- | --- | --- |
| `exists` and `unique` rules | Query the table directly, without scopes | `Rule::exists('customers', 'id')->where('tenant_id', $tenantId)` |
| `DB::table()`, raw SQL, `upsert`, reports | No scopes | Add the `tenant_id` condition by hand; grep for them |
| Queued jobs | Models are restored without global scopes; later queries in the job have no tenant | Pass the tenant ID, set the tenant in job middleware, or rely on Context and read it back |
| Scheduled commands | No tenant at all | Loop over tenants and set each one |
| Cache keys | Shared between tenants | Put the tenant ID in every key |
| Files | Shared paths | Prefix with `tenants/{id}/`, check the prefix when serving |
| Search (Scout, Meilisearch, Elastic) | Index holds all tenants | Filter on `tenant_id` in every search, or one index per tenant |
| Unique indexes | `email` unique across all tenants | `UNIQUE (tenant_id, email)` |
| Relations to shared tables | A foreign ID from another tenant | Validate ownership on write |
| Livewire, Filament | Restored models skip scopes | Re-query through scoped models before acting |

Laravel 13 changed one scope rule: removing a global scope inside a nested `where` closure now removes it from the whole query. Grep for `withoutGlobalScope` inside closures after upgrading.

## 5. Indexes

Every index used by tenant queries starts with `tenant_id`: `(tenant_id, status, created_at)`. Without it, one large tenant makes every tenant slow.

## 6. Prove isolation with tests

Create two tenants in each test and assert both directions:

```php
public function test_invoice_list_only_shows_current_tenant(): void
{
    [$a, $b] = Tenant::factory()->count(2)->create();
    $mine = Invoice::factory()->for($a)->create();
    $theirs = Invoice::factory()->for($b)->create();

    $this->actingAs(User::factory()->for($a)->create())
        ->get(route('invoices.index'))
        ->assertSee($mine->number)
        ->assertDontSee($theirs->number);

    $this->get(route('invoices.show', $theirs))->assertNotFound();
}
```

Add: posting another tenant's ID in a form fails validation; an export and a search exclude other tenants; a queued job processes the right tenant; a model created without a tenant throws. A shared helper that creates "the other tenant" in every feature test makes leaks visible early.

## Report

Give the isolation model, how the tenant is identified and where it is stored, the scoped models, each path from the table with its status (closed, open, not used), indexes added, and the tests. Treat any confirmed leak as a security incident: tell the user right away, before continuing other work.
