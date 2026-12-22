---
name: github-actions-php-ci
description: Creates or repairs GitHub Actions CI for PHP, Laravel, WordPress plugin or Composer package repositories, with a sensible version matrix, a real database service, Composer caching and safe permissions. Use when the user wants tests to run on every pull request, a workflow is slow or fails only in CI, a MySQL service refuses connections, secrets are empty on fork pull requests, or a required check stays pending forever.
license: MIT
---

# PHP CI with GitHub Actions

A CI job is useful when it fails for real reasons and only for those. Most PHP workflows fail that test: they run SQLite while production runs MySQL, they use whatever tool versions the runner has, or they are green because a step swallowed the error.

## 1. Learn the facts first

- Is it an application or a package? An application tests the one PHP version it runs in production, plus the next one if an upgrade is planned. A package tests every version its `composer.json` allows.
- The exact commands developers run locally: look at `scripts` in `composer.json`, then `phpunit.xml`, `phpstan.neon`, `pint.json`. CI must call the same ones.
- Database engine and version in production.
- Is `composer.lock` committed? Applications must commit it.
- Is the repository public? Fork pull requests get a read-only token and no secrets.
- Run the suite once locally first. CI cannot fix tests that are already red.

Check php.net's supported versions before writing the matrix. Drop versions that no longer get security fixes, unless production still runs one; then keep it and say so.

## 2. Workflow

```yaml
name: CI

on:
  push:
    branches: [main]
  pull_request:

permissions:
  contents: read

concurrency:
  group: ci-${{ github.ref }}
  cancel-in-progress: ${{ github.event_name == 'pull_request' }}

jobs:
  quality:
    runs-on: ubuntu-24.04
    timeout-minutes: 10
    steps:
      - uses: actions/checkout@v7
        with:
          persist-credentials: false
      - uses: shivammathur/setup-php@v2
        with:
          php-version: '8.4'
          coverage: none
      - run: composer validate --strict
      - uses: ramsey/composer-install@v4
      - run: vendor/bin/pint --test
      - run: vendor/bin/phpstan analyse --no-progress

  tests:
    runs-on: ubuntu-24.04
    timeout-minutes: 20
    strategy:
      fail-fast: false
      matrix:
        php: ['8.4', '8.5']
    services:
      mysql:
        image: mysql:8.4
        env:
          MYSQL_DATABASE: testing
          MYSQL_ROOT_PASSWORD: password
        ports:
          - 3306/tcp
        options: >-
          --health-cmd="mysqladmin ping -h 127.0.0.1 --silent"
          --health-interval=5s --health-timeout=5s --health-retries=20
    env:
      DB_CONNECTION: mysql
      DB_HOST: 127.0.0.1
      DB_DATABASE: testing
      DB_USERNAME: root
      DB_PASSWORD: password
    steps:
      - uses: actions/checkout@v7
        with:
          persist-credentials: false
      - uses: shivammathur/setup-php@v2
        with:
          php-version: ${{ matrix.php }}
          extensions: pdo_mysql, intl, gd
          coverage: none
          fail-fast: true
      - uses: ramsey/composer-install@v4
      - run: cp .env.example .env && php artisan key:generate
      - run: php artisan test
        env:
          DB_PORT: ${{ job.services.mysql.ports['3306'] }}

  ci-ok:
    if: always()
    needs: [quality, tests]
    runs-on: ubuntu-24.04
    timeout-minutes: 2
    steps:
      - env:
          RESULTS: ${{ join(needs.*.result, ' ') }}
        run: |
          echo "$RESULTS"
          for r in $RESULTS; do [ "$r" = success ] || exit 1; done
```

Use the PHP versions, extensions and commands you found in step 1. These major versions were current in late 2026; check each action's releases page before copying them.

## 3. Why these choices

- **`ci-ok` is the only required check.** Matrix job names contain the PHP version, so branch rules break when the matrix changes. `if: always()` matters: a job that is skipped because something it needs failed counts as passing for branch rules.
- **`fail-fast` appears twice and means two things.** In `strategy` it cancels the other matrix jobs. In `setup-php` it fails the step when an extension could not be installed; the default only prints a warning.
- **A fixed runner version.** `ubuntu-latest` moves to a new release on GitHub's schedule and brings different tools.
- **`coverage: none`.** Coverage drivers slow the suite a lot. Collect coverage in one job at most, with `coverage: pcov`.
- **Cache Composer's download cache, never `vendor`.** `ramsey/composer-install` already does the right thing. A cached `vendor` hides missing packages and mixes PHP versions.
- **DB settings are real environment variables.** They win over `.env`. Values in `phpunit.xml` with `force="true"` still override them, which is the usual reason tests ignore the MySQL service.

For a package, add a job with `dependency-versions: lowest` on the oldest PHP version. It proves the lower limits in `composer.json` are true.

## 4. Safety

- Keep `permissions: contents: read` at the top and widen it per job.
- Do not use `pull_request_target` to give forks access to secrets. It runs with the base repository's token, and running the fork's code there hands over that access. `actions/checkout` v7 refuses this checkout by default; do not switch the protection off.
- Do not place `${{ github.event.pull_request.title }}` or a branch name inside `run:`. Pass it through `env:` and quote it. Otherwise a title can execute commands.
- Tags of third-party actions can move. Pin to a commit hash, or record all of them in `.github/workflows/actions.lock` with the `gh actions-lock` extension, and let an update bot open pull requests.

## 5. When it fails only in CI

| Symptom | Likely cause |
| --- | --- |
| `Connection refused` on the database | `DB_PORT` is not the mapped port, or no health check |
| `Access denied ... using password: NO` | Config cached before the variables were set, or `phpunit.xml` overrides them |
| Class not found, works on Windows or macOS | File name case. Linux is case-sensitive |
| `Your lock file does not contain a compatible set of packages` | The lock was made on a newer PHP. Set `config.platform.php` |
| Date or currency assertions differ | Time zone, or a different ICU version |
| Secrets are empty | Fork or bot pull request. Skip those steps with a condition |
| Check pending forever | The workflow has a `paths` filter and never started. Filter inside a job instead |
| Vite manifest not found | Build assets in CI, or call `withoutVite()` in the test case |
| Passes when rerun | A flaky test. Do not add automatic retries; use the skill for flaky tests |

Known vulnerabilities appear without any commit, so run `composer audit` in a separate scheduled workflow. Failing pull requests for them blocks unrelated work.

## 6. Prove it

1. Open a pull request and watch it pass.
2. Push a commit with a failing assertion, a style error and a type error. All must turn the check red. Then remove the commit.
3. Check the log to confirm the tests ran against MySQL and the test count matches the local count.
4. Compare the run time with and without a warm cache.

## Report

Give the workflow file, the versions tested and why, the required check to set in branch rules, the proof that it fails when it should, and the run time. Changing branch rules, adding secrets and pushing to the default branch need the user's approval.
