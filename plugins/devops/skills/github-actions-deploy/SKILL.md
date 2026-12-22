---
name: github-actions-deploy
description: Builds a GitHub Actions pipeline that deploys to a VPS over SSH with a tested artifact, a restricted key, host key checking, approval, a health check and rollback. Use when the user wants automatic deployment on push or tag, replaces FTP or git pull on the server, sees "Host key verification failed", "Permission denied (publickey)" or a green deploy on a broken site. For the server-side release folders see zero-downtime-deploy.
license: MIT
---

# Deploy with GitHub Actions over SSH

The pipeline holds a key to production, so it is part of the attack surface. It also tends to report success when the remote command failed. Fix both before adding features.

## 1. Learn the facts first

- Server access: host, port, deploy user, PHP version, and whether that user can reload PHP-FPM.
- What must happen on a release: migrations, caches, queue restart, assets.
- Who may deploy, and from which branch or tag.
- How to go back today. If the answer is "we cannot", build that first.
- Whether the server allows SSH from changing addresses. Hosted runners have no fixed IP. If port 22 is limited to an office IP, use a self-hosted runner in the private network, a VPN step, or let the server pull.

## 2. Prepare the server and the key

Create a key for this pipeline only. Do not reuse a person's key.

```bash
ssh-keygen -t ed25519 -N '' -C 'ci-deploy-shop' -f ci-deploy
ssh-keyscan -p 22 -t ed25519 shop.example.com > known_hosts.txt
ssh-keygen -lf known_hosts.txt
```

Compare that fingerprint with the server's own, read through an existing trusted session with `ssh-keygen -lf /etc/ssh/ssh_host_ed25519_key.pub`. Never run `ssh-keyscan` inside the workflow and never set `StrictHostKeyChecking=no`: both accept any server that answers.

Limit the key in `authorized_keys` on the server:

```text
restrict,command="/home/deploy/bin/ci-gate" ssh-ed25519 AAAA... ci-deploy-shop
```

The gate accepts two actions and nothing else, so a stolen key cannot open a shell:

```bash
#!/usr/bin/env bash
set -euo pipefail
export BASE=/var/www/shop
export HEALTH_URL=https://shop.example.com/up
export BEFORE_SWITCH='php artisan migrate --force && php artisan optimize'
export AFTER_SWITCH='sudo systemctl reload php8.4-fpm && php artisan queue:restart'

case "${SSH_ORIGINAL_COMMAND:-}" in
  deploy)
    file=$(mktemp)
    trap 'rm -f "$file"' EXIT
    cat > "$file"
    /home/deploy/bin/release.sh deploy "$file"
    ;;
  rollback) /home/deploy/bin/release.sh rollback ;;
  *) echo "not allowed" >&2; exit 1 ;;
esac
```

`release.sh` is the script from the `zero-downtime-deploy` skill. Allow exactly one `sudo` command for the deploy user, the PHP-FPM reload.

In GitHub, create an environment named `production`. Store `SSH_KEY`, `SSH_KNOWN_HOSTS`, `SSH_HOST` and `SSH_USER` there, not as repository secrets. Limit it to the deploy branch, and add required reviewers if the plan offers them. A workflow on another branch then cannot read the key.

## 3. Workflow

```yaml
name: Deploy

on:
  push:
    branches: [main]
  workflow_dispatch:
    inputs:
      action:
        type: choice
        options: [deploy, rollback]
        default: deploy

permissions:
  contents: read

concurrency:
  group: production
  cancel-in-progress: false

jobs:
  build:
    if: inputs.action != 'rollback'
    runs-on: ubuntu-24.04
    timeout-minutes: 15
    steps:
      - uses: actions/checkout@v7
        with:
          persist-credentials: false
      - uses: shivammathur/setup-php@v2
        with:
          php-version: '8.4'
          coverage: none
      - run: composer install --no-dev --prefer-dist --optimize-autoloader --no-interaction
      - uses: actions/setup-node@v7
        with:
          node-version: 24
      - run: npm ci && npm run build
      - run: >-
          tar -czf "$RUNNER_TEMP/build.tar.gz"
          --exclude=./.git --exclude=./node_modules --exclude=./tests --exclude='./.env*' .
      - uses: actions/upload-artifact@v7
        with:
          name: build
          path: ${{ runner.temp }}/build.tar.gz
          retention-days: 7
          if-no-files-found: error

  release:
    needs: build
    if: ${{ !cancelled() && (needs.build.result == 'success' || inputs.action == 'rollback') }}
    runs-on: ubuntu-24.04
    timeout-minutes: 15
    environment: production
    env:
      HOST: ${{ secrets.SSH_HOST }}
      REMOTE_USER: ${{ secrets.SSH_USER }}
    steps:
      - name: Load the key
        env:
          SSH_KEY: ${{ secrets.SSH_KEY }}
          KNOWN_HOSTS: ${{ secrets.SSH_KNOWN_HOSTS }}
        run: |
          install -m 700 -d ~/.ssh
          (umask 077; printf '%s\n' "$SSH_KEY" > ~/.ssh/id_ed25519)
          printf '%s\n' "$KNOWN_HOSTS" > ~/.ssh/known_hosts
      - uses: actions/download-artifact@v8
        if: inputs.action != 'rollback'
        with:
          name: build
      - name: Deploy
        if: inputs.action != 'rollback'
        run: ssh -o BatchMode=yes -o ConnectTimeout=15 "$REMOTE_USER@$HOST" deploy < build.tar.gz
      - name: Roll back
        if: inputs.action == 'rollback'
        run: ssh -o BatchMode=yes -o ConnectTimeout=15 "$REMOTE_USER@$HOST" rollback
```

Make the tests a condition: call the CI workflow as a reusable workflow and add it to `needs`, or protect `main` so only tested commits reach it. The major versions of the actions were current in late 2026; check them, and pin them to commit hashes or a lockfile, because this workflow handles a production key.

## 4. Traps

- **A remote script without `set -e` returns the status of its last line.** A failed migration followed by `echo done` is a green deploy.
- **`cancel-in-progress: true` on a deploy** can stop it halfway through a migration. Keep it false. By default only the newest waiting run is kept, which is right for deploys.
- **Build once.** Running `composer install` or `npm run build` on the server uses its memory, needs registry access at the worst time, and can produce something the tests never saw.
- **The artifact upload skips hidden files by default** and loses file modes. Packing a tar first avoids both.
- **`Permission denied (publickey)`:** the secret lost its final newline or line breaks, the key belongs to another user, or the server's `~/.ssh` is writable by others. Test the key from your own machine with `ssh -i ci-deploy -v`.
- **`Host key verification failed`:** the server was rebuilt or another key type was offered. Find out why before updating the secret.
- **Secrets on the command line** appear in the server's process list. Keep application secrets in the server's shared `.env`, not in the workflow.

## 5. Prove it

Test on staging, or in a quiet hour with the user present:

1. A normal deploy. Confirm the live commit, for example through a version file or header.
2. A deploy that must fail, such as a build that breaks the health URL. The job must be red and the old release still live.
3. A rollback through the manual run.
4. `ssh -i ci-deploy deploy@host 'ls /'` must answer `not allowed`.

## Report

List the files added, the secrets and environment rules the user must create, the results of the four tests, the exact rollback steps for a person at night, and what rollback does not cover (database changes, sent emails). Adding keys to a server, creating secrets and the first production run need the user's approval.
