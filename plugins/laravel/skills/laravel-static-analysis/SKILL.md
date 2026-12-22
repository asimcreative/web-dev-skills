---
name: laravel-static-analysis
description: Adds Larastan (PHPStan for Laravel) and Laravel Pint to an existing Laravel codebase with a baseline, so new code is checked from day one while old errors are fixed over time, and wires both into CI. Use when introducing static analysis to an old project, when PHPStan reports thousands of errors, model properties show as undefined, a custom Eloquent builder loses types, Pint creates a huge diff, or CI should block new type errors. For PHP projects without Laravel use php-phpstan-setup.
license: MIT
---

# Laravel static analysis

The usual failure is all or nothing: someone runs level 8 on a ten-year-old app, gets 4,000 errors, and gives up. A baseline records today's errors, so the tool only complains about new ones, and the team raises the bar step by step.

## 1. Install

```bash
composer require --dev larastan/larastan laravel/pint
```

Larastan 3 runs on PHPStan 2, where levels go from 0 to 10. Check the installed version supports the app's Laravel version (`composer why-not larastan/larastan`).

```neon
includes:
    - vendor/larastan/larastan/extension.neon
    - vendor/nesbot/carbon/extension.neon
    - phpstan-baseline.neon

parameters:
    paths:
        - app
        - routes
        - database
    level: 5
    reportUnmatchedIgnoredErrors: true
```

Start at the level where the baseline is a size the team accepts. Level 5 (argument types) catches most real bugs in Laravel code. Raise it later.

## 2. Create the baseline

```bash
vendor/bin/phpstan analyse --memory-limit=1G --generate-baseline
```

Commit `phpstan-baseline.neon`. From now on `vendor/bin/phpstan analyse` must pass. `reportUnmatchedIgnoredErrors` makes it fail when a baselined error is fixed, which reminds people to regenerate and shrink the file.

Before generating, skim the errors once. Look for real bugs worth fixing right away: calls to methods that do not exist, wrong argument counts, `env()` outside config (a Larastan rule, on by default), and possibly-null values used as objects.

## 3. Teach it about Laravel

- **Model properties:** Larastan reads migrations to know columns. If migrations are squashed into a schema dump, set `squashedMigrationsPath`. If it still cannot tell, add `@property` tags.
- **Relations:** add generics so related models are typed: `/** @return HasMany<Post, $this> */`.
- **Factories:** `/** @use HasFactory<UserFactory> */` on the model.
- **Custom builders:** use the `HasBuilder` trait with `/** @use HasBuilder<OrderBuilder<static>> */`, and give the builder `@template TModel` and `@extends Builder<TModel>`. Without these, `Order::query()->open()->first()` is typed as plain `Model` and every property access becomes an error.
- **Optional checks:** Larastan has extra rules off by default, such as `checkModelProperties`, `checkOctaneCompatibility` and `checkDispatchInTransactionAfterCommit`. Turn them on one at a time.

Do not hide errors with `@phpstan-ignore` or wide `mixed` types to make the run pass. Each ignore should name the error identifier and say why.

## 4. Pint without a giant diff

Formatting the whole repo in one commit buries history but is still the cleanest path when agreed:

```bash
vendor/bin/pint
git add -A && git commit -m "style: apply Pint"
```

Add that commit hash to `.git-blame-ignore-revs` so `git blame` skips it (`git config blame.ignoreRevsFile .git-blame-ignore-revs`).

If the team will not accept one big commit, format only changed files: `vendor/bin/pint --dirty` locally and `vendor/bin/pint --test --diff=main` in CI.

Keep a `pint.json` with the preset (`laravel` is the default) and any agreed rule changes, so editors and CI agree.

## 5. CI

```bash
vendor/bin/pint --test
vendor/bin/phpstan analyse --memory-limit=1G --no-progress --error-format=github
```

Cache PHPStan's result cache between runs to keep it fast. Fail the build on either. Agree who may regenerate the baseline; regenerating to "make CI green" hides new errors.

## 6. Raise the bar

Each sprint: fix one baselined file or one error type, regenerate, and watch the count fall. When the baseline is small, raise the level by one and baseline again. Track the error count in the README or CI summary so progress is visible.

## Report

Give the versions, level, paths, baseline error count by type, real bugs found and fixed during setup, the Pint approach chosen, and the CI commands. A repository-wide formatting commit needs the team's agreement because it touches every open branch.
