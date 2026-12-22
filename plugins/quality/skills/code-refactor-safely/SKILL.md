---
name: code-refactor-safely
description: Restructures code in small, reversible steps that keep behavior identical, with tests or characterization first, mechanical changes separated from logic, and proof after each step. Use when the user wants to clean up, split a large class or controller, rename across a codebase, remove duplication, upgrade a pattern, or "refactor without breaking anything". Covers PHP, Laravel, WordPress and JavaScript, including string references that tools miss.
license: MIT
---

# Refactor safely

A refactor changes structure, not behavior. It goes wrong when behavior changes anyway and nobody notices: a renamed class still referenced by a string, a reordered side effect, a cached file. Small steps with a check after each one catch that while the cause is still obvious.

## 1. Set the goal and the boundary

Write down what should be better afterwards, in one or two sentences: "OrderController has 1,400 lines; move checkout logic into actions so it can be tested." A refactor without a goal grows until it is a rewrite.

List what must not change: public URLs, API responses, database schema, event names, hooks, CLI commands, queued job classes, config keys. Treat them as contracts. Changing one is a separate, planned change.

Agree with the user that the pull request contains no behavior change. Bugs found on the way go into a list, not into this change.

## 2. Make sure you would notice a change

- Run the existing tests and note coverage for the area.
- If the area is not covered, write characterization tests first (see test-legacy-characterization).
- Run static analysis (PHPStan or Psalm for PHP, the TypeScript compiler, ESLint) and save the current output. New warnings later are a signal.
- For output-heavy code (reports, emails, exports), save sample outputs to compare.

Without this step, you are not refactoring; you are rewriting with hope.

## 3. Take small steps

Each step leaves the code working, passes the checks, and is one commit. Typical steps:

1. Rename for clarity.
2. Extract a method, then a class.
3. Move the class.
4. Replace a conditional with polymorphism, or a long parameter list with an object.
5. Delete the old path once nothing uses it.

Prefer automated refactorings in the IDE or tools such as Rector, which update every reference consistently. Review their diff anyway.

Keep mechanical changes (renames, moves, formatting) in their own commits, separate from changes that need thought. Reviewers can then check the mechanical ones quickly, and `git blame` can skip them.

## 4. Change interfaces in parallel

When callers you cannot update at once depend on something, use expand and contract:

1. Add the new method, class or endpoint next to the old one.
2. Make the old one call the new one.
3. Move callers over, one by one, across releases if needed.
4. Remove the old one when logs or searches show no callers.

For a large module, put the new code behind the old entry point and route parts of the traffic to it step by step, optionally with a feature flag. This keeps every release deployable.

## 5. References tools do not see

Before renaming or moving anything, search for its name as text, not only as a symbol:

```bash
grep -rn --include='*.php' --include='*.blade.php' --include='*.js' --include='*.json' --include='*.yml' 'OrderService' .
```

Places that hold names as strings:

- **Laravel:** container bindings, `config/*.php`, route action strings, `morphMap` and the `*_type` columns of polymorphic relations in the database, event and listener registration, policies registered by name, Blade components, scheduled command names.
- **Queued jobs and cache:** serialized objects in the queue and cache contain the class name. Renaming a job class breaks jobs already waiting. Keep the old class as a thin alias until the queue is empty.
- **WordPress:** hook names, callbacks given as strings, option names, shortcodes, class names stored in options.
- **JavaScript:** dynamic imports, string keys in maps, CSS class names used in scripts, test IDs.
- **Outside the repository:** cron entries, server config, other services calling an API, documentation.

## 6. Check after every step

- Tests and static analysis pass, with no new warnings.
- For risky steps, compare saved outputs.
- Run the app and use the changed path once.
- Clear caches that hold old names: `php artisan optimize:clear`, Composer's optimized autoloader (`composer dump-autoload`), OPcache in a running server.

If a step breaks something and the cause is not obvious in a few minutes, revert the step and take a smaller one.

## 7. Deliver

Keep the pull request reviewable: under a few hundred lines of real change, or a series of pull requests. Describe the goal, the steps, and how behavior was verified. Deploy it like any other change, and watch the error logs after release, because string references and queued jobs show up only in production.

## Report

Give the goal, the list of steps and commits, the checks run after each, any references found outside the code, bugs noticed and left for later, and what reviewers should look at most closely. Changes to public contracts, database data or production config need the user's approval.
