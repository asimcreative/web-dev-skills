---
name: git-conflict-resolution
description: Resolves Git merge, rebase, cherry-pick and stash conflicts by finding the intent of both sides, then proves that no change was lost. Use when Git prints "CONFLICT (content)", "Automatic merge failed", "both modified", "deleted by us", "needs merge" or "leftover conflict marker", when a lock file or migration conflicts, or when code vanished after someone else's merge.
license: MIT
---

# Git conflict resolution

The dangerous conflict is not the one Git reports. It is the one "resolved" by keeping one side, which silently drops a teammate's fix. Every resolution needs an answer to one question: what did each side want?

## 1. Know where you are

```bash
git status
git diff --name-only --diff-filter=U
```

`git status` names the operation in progress. This matters because the words change meaning:

| Operation | "ours" | "theirs" |
| --- | --- | --- |
| `merge` | Your current branch | The branch being merged in |
| `rebase` | The branch you rebase onto | **Your own commit** |
| `cherry-pick` | Your current branch | The picked commit |
| `stash apply` | Your current branch | The stash |

If the working tree had uncommitted edits when the merge began, stop and say so: an abort may not restore them fully.

To see conflicts before starting, without touching any file (Git 2.38 or newer, exit code 1 means conflicts):

```bash
git merge-tree --write-tree --name-only main feature
```

## 2. Find the intent

Show the original text between both sides. This turns most guesses into facts:

```bash
git checkout --conflict=zdiff3 path/to/file
git log --merge --left-right --oneline -p -- path/to/file
```

`zdiff3` adds a middle section with the common ancestor; use `diff3` before Git 2.35. The first command rebuilds the file from the index, so any partial resolution in it is lost. Run it before editing.

`git log --merge` lists only the commits from both sides that touched the conflicted file. Read their messages, and the pull requests they name. The three full versions are also available:

```bash
git show :1:path/to/file   # common ancestor
git show :2:path/to/file   # ours
git show :3:path/to/file   # theirs
```

## 3. Resolve by type

| Type | Approach |
| --- | --- |
| Both changed the same lines | Compare each side with the ancestor, then write a version with both changes |
| Both added lines at the same place | Usually keep both. Check order, duplicate keys and commas |
| One side moved or renamed code, the other edited it | Keep the move, then apply the edit at the new place |
| Modify/delete (`UD`, `DU`) | Find why it was deleted. If the code moved, port the edit to the new file, then `git rm` |
| Formatting against logic | Take the logic side, then run the formatter |
| Lock file | Never edit by hand, see below |
| Generated files (`dist`, compiled CSS) | Take either side, then rebuild |
| Database migrations | Two new files rarely conflict in Git but can in order. Check the sequence on an empty database |
| Binary files | Pick one with `git checkout --ours` or `--theirs`. Ask which |

**Lock files.** Resolve `composer.json` or `package.json` first, by hand. Then take the base branch's lock file and let the tool add your branch's change:

```bash
git checkout main -- composer.lock
composer update vendor/package --no-interaction
```

Name only the packages your branch changed. For npm, take the base branch's `package-lock.json` and run `npm install`. Do not delete the lock file and regenerate it: that upgrades every package in a merge commit.

If the two sides disagree on a business rule (a price, a limit, a permission), do not choose. Show both with their authors and ask.

## 4. Check before finishing

```bash
git diff --name-only --diff-filter=U
git add path/to/file
git diff --cached --check
```

`--check` finds leftover markers in what you are about to commit. Then look for conflicts Git cannot see: a function renamed on one side and newly called on the other merges cleanly and still breaks. Run the static analysis, the build and the tests, not only the files that conflicted.

Finish with `git commit` for a merge, or `git rebase --continue` for a rebase. In a script, prefix with `GIT_EDITOR=true` to accept the message.

## 5. Prove no change was lost

After a merge, show how the result differs from an automatic merge. Everything printed is a human decision and should be explainable:

```bash
git show --remerge-diff HEAD
```

This needs Git 2.35 or newer. For a rebase, compare the branch before and after:

```bash
git range-diff ORIG_HEAD...HEAD
```

`ORIG_HEAD` is overwritten by later resets and merges, so run this immediately, or use the reflog entry from before the rebase.

## 6. Traps

- **`git checkout --ours file` replaces the whole file**, including parts that merged cleanly. For conflicted hunks only, use `git merge -X ours`, and only when that is really the intent.
- **`-X ours` and `-s ours` differ.** `-s ours` throws away the other branch completely and still records it as merged.
- **A reverted merge does not come back.** After `git revert -m 1`, merging the same branch again says `Already up to date`. Revert the revert.
- **Repeated conflicts during a rebase.** Squash the branch first, merge instead, or run `git config rerere.enabled true` so Git replays your resolution. A wrong resolution is replayed too; clear it with `git rerere forget path`.
- **Resolving in the hosting site's web editor** skips local tests and merges the base branch into yours.

To start over: `git merge --abort`, `git rebase --abort` or `git cherry-pick --abort`. To redo one file before committing: `git checkout -m path/to/file`.

## Report

For each conflicted file, give one line: what each side wanted and what the result does. List any point where you had to choose, the tests run, and anything a teammate should confirm. Do not push a shared branch without the user's approval.
