---
name: php-composer-packages
description: Adds, updates and audits Composer dependencies in an application without surprise upgrades. Use when composer shows "Your requirements could not be resolved to an installable set of packages", a lock file conflict, "does not satisfy that requirement", a security advisory or abandoned package, a blocked version, when composer.json and composer.lock are out of sync, or when choosing between ^ and ~ constraints. For publishing your own package use php-composer-library-release.
license: MIT
---

# PHP Composer packages

`composer.json` says what is allowed; `composer.lock` says what runs. Most accidents are a full `composer update` run to fix one thing, or an `update` on the server.

## 1. Learn the state first

```bash
composer --version
composer validate --strict
composer install --dry-run
composer outdated --direct
composer audit --locked
git status composer.json composer.lock
```

For an application the lock file must be in Git. Servers and CI run `composer install`, never `update`.

## 2. Change one thing at a time

```bash
composer require vendor/package:^2.1
composer update vendor/package --with-dependencies --dry-run
composer update vendor/package --with-dependencies
composer update --lock
```

- `-w` also updates that package's own dependencies; `-W` may move packages you require directly. Start with `-w`.
- `--minimal-changes` (`-m`) keeps everything else as still as possible.
- `composer update --lock` refreshes the lock file hash only, after a harmless edit of `composer.json`.
- Read the lock file diff: a major version change in an indirect package is worth a look at its changelog.

## 3. Constraints

| Constraint | Allows | Use for |
| --- | --- | --- |
| `^2.3` | 2.3.0 up to below 3.0 | Almost everything |
| `^0.3` | 0.3.0 up to below 0.4 | Pre-1.0 packages; each 0.x minor may break |
| `~2.3` | 2.3.0 up to below 3.0 | Same as `^2.3` |
| `~2.3.1` | 2.3.1 up to below 2.4 | Pinning to a minor |
| `2.3.4` | Only that | Short workaround, with a note why |
| `*`, `>=2`, `dev-main` | Anything later | Avoid: a future major arrives unasked |

State what the code uses directly: every extension as `"ext-gd": "*"`, and every package whose classes you call, even if another package already brings it in.

## 4. Solve a conflict

```bash
composer why-not vendor/package 3.0
composer why vendor/other
composer prohibits php 8.5
```

Read the message from the bottom up: the last lines hold the real clash. Then, in this order:

1. Update the package that holds the old constraint.
2. Ask for a lower version of the new package that fits.
3. Replace the blocking package if it is abandoned.
4. Use a fork through a `vcs` repository, with a date to remove it.

Do not use `--ignore-platform-reqs` to get past a missing extension or a wrong PHP version. It installs code that dies at runtime. If your laptop differs from the server, set the server's version so both resolve the same way:

```json
{
    "config": {
        "platform": { "php": "8.3.20" }
    }
}
```

Update that value when the server changes. A forgotten platform setting keeps packages old for years.

**Merge conflict in the lock file:** never edit it by hand. Take the target branch's `composer.lock`, keep the merged `composer.json`, then run `composer update vendor/package` for only the packages your branch added or changed.

## 5. Security

- `composer audit` exits with an error for advisories and, since 2.7, for abandoned packages. Run it in CI, and on a schedule, because new advisories appear without a commit.
- Composer 2.9 and later refuses to update to versions with a known advisory. If an update fails for that reason, find the fixed version; do not switch the block off.
- Composer 2.10 moved these settings to `config.policy` and also blocks packages flagged as malware during install. The older `config.audit` keys still work as a fallback. To accept one advisory, record the reason:

```json
{
    "config": {
        "policy": {
            "advisories": {
                "ignore-id": { "CVE-2099-0001": "We never call the affected parser." }
            }
        }
    }
}
```

- Composer 2.11 can hold back brand new releases with `policy.cooldown.period`, for example `"7 days"`. Most hijacked releases are found within days. Use `--no-cooldown` for an urgent security fix.
- `allow-plugins` decides which packages may run code inside Composer. Approve by name; never set it to `true`. Composer does not run scripts from dependencies, only from your root `composer.json`.
- Before adding a package, look at its last release, open issues, number of dependencies and license. Twenty lines of your own code can be cheaper than a new dependency.
- Keep tokens in `auth.json` outside the repository or in the `COMPOSER_AUTH` variable, not in a repository URL.

## 6. Production install

```bash
composer install --no-dev --prefer-dist --optimize-autoloader --no-interaction
composer check-platform-reqs --no-dev
```

- "Class not found" only in production is usually a `require-dev` package used in real code, or a file name whose letter case does not match the class on Linux. `composer dump-autoload --optimize --strict-psr` reports mismatched files.
- `--classmap-authoritative` is faster but never looks for classes created at runtime.
- `vendor/` must not be reachable from the web. If the document root is wrong, fix that first.
- Never edit files in `vendor/`. The next install removes the change. Use a patch plugin or a fork, and send the fix upstream.

## 7. Clean up

`composer show --tree` shows what brings in what. Before removing a package, search config files, service providers and templates too, not only `use` lines. `composer remove vendor/package` also drops the dependencies only it needed.

## Report

Give a table of packages with old and new version and reason, advisories closed or accepted with the reason, constraints changed, tests run, and any package left behind with what blocks it. Major upgrades and changes to security settings need the user's approval.
