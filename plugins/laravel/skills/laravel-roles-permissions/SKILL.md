---
name: laravel-roles-permissions
description: Designs the role and permission model for a Laravel app, either with plain gates and an enum or with spatie/laravel-permission, including super admin, teams, caching and seeding. Use when adding admin, manager and staff roles, choosing whether to install a permission package, permissions not taking effect until cache reset, "There is no permission named", or roles that must differ per team or company. For checking ownership of single records, see laravel-policy-authorization.
license: MIT
---

# Laravel roles and permissions

Roles answer "what kind of user is this". Permissions answer "may they do this action". Apps get into trouble when code checks role names everywhere, so adding one role means editing forty `if` statements.

## 1. Learn the facts first

- How many roles, and who creates them: developers only, or customers in a settings screen?
- Does a user have one role or several?
- Is the role per company or team (owner in one workspace, viewer in another)?
- Do rules depend on the record (only your own orders)? That part belongs in policies, whatever you choose here.

## 2. Choose the smallest design that fits

| Need | Design |
| --- | --- |
| 2 to 5 fixed roles, one per user | A `role` column cast to a PHP enum, gates in `AppServiceProvider` |
| Fixed roles, many permissions, maybe several roles per user | spatie/laravel-permission with roles and permissions seeded by code |
| Customers create their own roles | spatie/laravel-permission, permissions fixed in code, roles editable |
| Roles per team or company | spatie/laravel-permission with `teams` enabled, set before the first migration |

The enum design is easy to read and test:

```php
enum Role: string
{
    case Admin = 'admin';
    case Manager = 'manager';
    case Staff = 'staff';

    public function can(string $permission): bool
    {
        return in_array($permission, match ($this) {
            self::Admin => [], // allowed everything by Gate::before below
            self::Manager => ['orders.view', 'orders.refund', 'reports.view'],
            self::Staff => ['orders.view'],
        }, true);
    }
}

Gate::before(fn (User $user, string $ability) => $user->role === Role::Admin ? true : null);
Gate::define('orders.refund', fn (User $user) => $user->role->can('orders.refund'));
```

Keep the `role` column out of `$fillable` and out of any form request a user can send.

## 3. With spatie/laravel-permission

Version 8 needs PHP 8.3 and Laravel 12 or newer. Check the installed version's docs before copying older examples, since namespaces and event names changed between majors.

```bash
composer require spatie/laravel-permission
php artisan vendor:publish --provider="Spatie\Permission\PermissionServiceProvider"
```

Decide on `teams` and on UUID keys before running the migration. Changing either later means a data migration.

Rules that keep it maintainable:

- **Check permissions, not roles.** Use `$user->can('orders.refund')`, `@can`, policies and `can:` middleware. Check roles only in `Gate::before` for a super admin.
- **Super admin through `Gate::before`**, returning `true` or `null`, never `false`. Direct calls such as `hasPermissionTo()` skip the Gate, so they ignore the super admin rule.
- **Permissions are code.** Seed them with `firstOrCreate` in a seeder that runs on every deploy. A permission missing in production throws `PermissionDoesNotExist` from `hasPermissionTo()`, while `can()` just returns false.
- **Give permissions to roles, roles to users.** Direct user permissions become impossible to audit.
- **Register middleware aliases yourself** in `bootstrap/app.php` (`role`, `permission`, `role_or_permission`) if you use them.

## 4. Caching traps

- Role and permission definitions are cached (24 hours by default). The package clears the cache when you use its methods. If you change the tables with SQL, a migration or a seeder that writes directly, run `php artisan permission:cache-reset`.
- In tests, seed roles and permissions, then call `app(PermissionRegistrar::class)->forgetCachedPermissions()`.
- Each app sharing one cache store needs its own `CACHE_PREFIX`, or one app reads the other's permissions.
- With multi-tenancy, a global scope on `Role` or `Permission` can poison the shared cache with one tenant's view. Read the package's cache docs before adding such a scope.

## 5. Teams

With `teams` on, set the current team early in each request, usually in middleware, with `setPermissionsTeamId($team->id)`. Queued jobs and commands have no request, so set it there too. After switching teams in the same request, `unsetRelation('roles')` on the user, or it keeps the old team's roles.

## 6. Prove it

- One test per role for each sensitive route: allowed and denied.
- A test that every permission named in code exists in the seeder. A simple version: grep `can('...')` names and compare with the seeded list.
- A test that a user cannot give themselves a role through the profile or registration form.

## Report

Show the role and permission matrix, the chosen design and why, the seeder, where checks happen (middleware, policies, Blade), how the super admin works, and the tests. Ask before changing roles of existing production users or running a seeder against production.
