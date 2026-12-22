---
name: git-bisect-regression
description: Finds the exact commit that introduced a bug, slowdown or failing test with git bisect, including automated runs, commits that do not build, dependency changes and flaky checks. Use when something "worked last week" or "worked in v2.3", nobody knows what broke it, the diff between good and bad is too large to read, or a bisect blamed a commit that makes no sense.
license: MIT
---

# Find a regression with git bisect

Bisect needs about 10 checks for 1,000 commits, but it trusts every answer. One wrong "good" sends it to an innocent commit. Spend the effort on the check, not on the search.

## 1. Is it a regression in the code?

Before bisecting, test the old version **today**, in the same environment:

```bash
git worktree add --detach ../bisect GOOD_SHA
```

Use this separate worktree for the whole search. The user's working folder, uncommitted changes and running dev server stay untouched. It has no `.env`, `vendor` or `node_modules` yet.

- Old version fails too: the code is not the cause. Look at the database, configuration, an external API, the PHP or browser version, or an expired certificate. Stop here.
- Old version works: you have a real good commit. Never accept "it worked in March" without running it.

## 2. Write the check

The script decides good or bad through its exit code:

| Exit code | Meaning for `git bisect run` |
| --- | --- |
| 0 | Good |
| 1 to 124, 126, 127 | Bad |
| 125 | Cannot tell, skip this commit |
| 128 or more | Abort the whole run |

A missing command returns 127, which normally counts as **bad**, so a broken setup looks like a result. Test for setup problems yourself and return 125:

```bash
#!/usr/bin/env bash
# Keep this file outside the repository, or checkouts will remove it.
composer install --no-interaction --quiet || exit 125
php artisan migrate:fresh --seed --quiet --env=testing || exit 125

timeout 120 php vendor/bin/phpunit "$BISECT_TEST"
code=$?
[ "$code" -eq 0 ] && exit 0
[ "$code" -eq 1 ] && exit 1
exit 125
```

`migrate:fresh` drops all tables. Point the worktree at a throwaway database, and confirm the name before the first run.

Points that decide whether the answer is right:

- **Test the symptom, not "tests pass".** Old commits may have unrelated failures. Check the one wrong value or message.
- **The test must exist in old commits.** Keep it outside the repository and point to it by absolute path.
- **Reinstall dependencies on every step** when a lock file is in the range. Without this you test old code with new packages.
- **Clear caches** that survive a checkout: compiled views, config cache, `node_modules/.cache`, OPcache in a running server.
- **Flaky symptom:** run the check several times and call it bad if any run fails. If it fails 1 time in 5, ten clean runs still miss it about 1 time in 10, so use 20 or more.

Run the script by hand on the known good and the known bad commit. It must return 0 and 1. If it does not, fix it now.

## 3. Run

```bash
cd ../bisect
git bisect start BAD_SHA GOOD_SHA
BISECT_TEST=/abs/path/CouponRegressionTest.php git bisect run bash /abs/path/check.sh
git bisect log > ../bisect.log
```

Narrow the range when you know the area: `git bisect start BAD_SHA GOOD_SHA -- app/Billing composer.lock`. Include lock files and config. A path limit that leaves out the real cause gives a confident wrong answer.

For a manual check, answer with `git bisect good`, `bad` or `skip`. When the search is not about a bug, custom words avoid mistakes:

```bash
git bisect start --term-old=fast --term-new=slow
```

For slowness, measure a median of several runs against a fixed limit placed halfway between the good and the bad timing.

If history is full of broken feature commits but every merge to `main` worked, use `--first-parent` to test only the merges.

A wrong answer in the middle: edit the saved log, remove the bad line and later ones, then `git bisect reset` and `git bisect replay ../bisect.log`.

## 4. Verify the verdict

Bisect names a commit. Prove it is the cause:

```bash
git show --stat FOUND_SHA
git bisect reset
git switch --detach BAD_SHA
git revert --no-commit FOUND_SHA
```

Run the check. If the symptom is gone, it is confirmed. If the revert conflicts, test the found commit and its parent (`FOUND_SHA^`) by hand instead.

If the commit looks unrelated, consider: a merge commit where both parents are good (two correct changes that clash), a lock file update (repeat the search inside that package's own versions), a skipped neighbor (Git then lists several candidates), or a flaky check.

## 5. Fix forward

The commit shows when it broke, not always what is wrong. It may have exposed an older bug. Read why the change was made before undoing it, or the old problem returns. For a large commit, revert it file by file to find the lines that matter.

Keep the check as a permanent test. Clean up the worktree; `--force` is needed because it still holds the test revert:

```bash
cd ../project
git worktree remove --force ../bisect
```

## Report

Give the commit hash, author date and subject, the good and bad versions tested, the check used, the proof (symptom gone after revert, or parent good and commit bad), the lines responsible, and a proposed fix with its test. Name the commit, not the person. Ask before reverting on a shared branch.
