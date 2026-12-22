---
name: git-remove-secret-history
description: Removes a committed secret, .env file, private key, customer data or huge file from Git history with git-filter-repo, then cleans the remote and every clone. Use when a password or API key was pushed, a repository is about to be made public, push protection blocked a push, or a file added to .gitignore still shows in old commits. For the full incident response around a leaked key, start with security-secrets-leak.
license: MIT
---

# Remove a secret from Git history

Rewriting history does not make a leaked secret safe. Copies stay in clones, forks, caches, CI logs and pull requests, and bots scan public pushes quickly. **Rotate first.** After rotation a rewrite is often not needed at all.

## 1. Rotate, then decide

Have the user revoke or change the credential at its source and confirm the old one is refused. Check the provider's access log for use since the commit date. Then choose:

| Situation | Action |
| --- | --- |
| Not pushed yet | Amend or rebase locally. Simple and complete |
| Pushed, secret rotated, nothing else sensitive | Delete it from the current code. A rewrite is optional and usually not worth the disruption |
| Cannot be rotated: customer data, a private key in the field, contract files | Rewrite |
| Private repository about to become public | Rewrite, or publish a fresh repository without history |
| Large file only | Rewrite if clone size hurts |

A rewrite changes the hash of every later commit, breaks open pull requests, drops signatures, and needs all contributors to act on the same day. Say this before starting.

**Not pushed yet:** run `git rm --cached .env`, add it to `.gitignore`, then fold that into the commit that added it with `git commit --fixup=SHA` and `git rebase --autosquash SHA^`.

## 2. Find every place it lives

The secret may exist under other names, in other files and on other branches:

```bash
git log --all --oneline -- .env '*.env' 'config/*.local.php'
git log --all --oneline -S 'part-of-the-secret'
git grep -l 'part-of-the-secret' $(git rev-list --all)
```

Use a fragment, not the whole value, so it does not land in shell history. In a very large repository the last command can exceed the argument limit; rely on `-S` there. Also run a scanner over the full history, for example `gitleaks git .`, because one leak often has company. Check encoded forms (Base64, URL-encoded) for keys that were embedded in config.

## 3. Prepare

1. Merge or close open pull requests. Note the ones that remain.
2. Ask everyone to push and then stop pushing.
3. Keep an offline copy: `git clone --mirror URL backup.git`. It contains the secret, so store it safely and delete it later.
4. Make a **fresh** clone to work in. `git-filter-repo` refuses to run elsewhere for good reason.
5. Turn off branch protection that blocks force pushes, and plan to turn it on again.

Install `git-filter-repo` 2.47 or newer, which has `--sensitive-data-removal`. Do not use `git filter-branch`; Git's own manual warns against it.

## 4. Rewrite

Remove files from all of history:

```bash
git filter-repo --sensitive-data-removal --invert-paths --path .env --path config/old-name.env
```

Replace text inside files that must stay. Put the rules in a file outside the repository:

```text
literal-secret-value==>REMOVED
regex:sk_live_[A-Za-z0-9]+==>REMOVED
```

```bash
git filter-repo --sensitive-data-removal --replace-text ../replacements.txt
```

A path must be the full path in the repository. A renamed file needs one `--path` for each old name. Text replacement does not touch commit messages; use `--replace-message` for those. Binary files are skipped.

Write down `First Changed Commit(s)` from the output, and count the affected pull requests:

```bash
grep -c '^refs/pull/.*/head$' .git/filter-repo/changed-refs
```

## 5. Verify, then push

```bash
git log --all --oneline -S 'part-of-the-secret'
git log --all --oneline -- .env
git log --oneline -5
```

The first two must print nothing. Build the project and run its tests from this clone. The removal must not have broken the current code.

After the user approves, and not before:

```bash
git push --force --mirror origin
```

`--mirror` also deletes remote branches that this clone does not have, so the clone must be fresh. On GitHub, refs under `refs/pull/` are read-only and those lines will fail. That is expected. Any other rejected ref means protection is still on.

## 6. Clean what the push did not

- **GitHub** keeps old commits reachable by hash and through pull requests. For data that cannot be rotated, contact support with the repository name, the number of affected pull requests and the first changed commits. They decline when rotation would solve it.
- **Forks** keep everything. Only their owners can fix them.
- **Every clone** must be deleted and cloned again. One `git pull` and `git push` from an old clone brings the secret back. Local branches need a rebase, never a merge, onto the new history.
- **Other copies:** CI caches and artifacts, release archives, container images, deployed servers with a `.git` folder, backups, and quotes in issues or chat.

A day later, fetch again and repeat the search from step 2, to catch a push from an old clone.

## 7. Prevent the next one

- `.gitignore` entry plus a committed `.env.example` without values. Remember that `.gitignore` does nothing for a file that is already tracked.
- Push protection or secret scanning on the host.
- A scanner in a pre-commit hook and in CI. A developer can skip a local hook, so the CI check is the one that counts.

## Report

State what was exposed and for how long, confirmation that it was rotated, the commits and branches rewritten, the empty verification output, what still holds a copy, and what each teammate must run. Never print the secret itself. Rewriting, force pushing, changing branch protection and contacting support all need the user's approval.
