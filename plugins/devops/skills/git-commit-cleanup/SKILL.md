---
name: git-commit-cleanup
description: Turns messy local work into clear commits and edits Git history safely, including squash, fixup, split, reword, reorder and force push without erasing a teammate's commits. Use when a branch is full of "wip" and "fix again" commits, one commit mixes unrelated changes, a message is wrong, a pull request needs tidying, or a push fails with "non-fast-forward" or "stale info". To remove a leaked password from history use git-remove-secret-history.
license: MIT
---

# Git commit cleanup

History editing goes wrong in two ways: rewriting commits other people already use, and losing content while moving commits around. A backup branch and one diff at the end prevent the second. A question prevents the first.

## 1. Check that rewriting is allowed

```bash
git status --short
git fetch origin
git log --oneline --graph @{upstream}...HEAD
git log --format='%an' origin/main..HEAD | sort | uniq -c
```

| Situation | What to do |
| --- | --- |
| Commits are only local | Rewrite freely |
| Pushed to your own feature branch, nobody else builds on it | Rewrite, then force push with a lease |
| Another author appears, or a pull request is under review | Ask first. Rewriting detaches review comments |
| `main`, `develop`, release branches, tags | Do not rewrite. Use `git revert` |
| The team squash-merges pull requests | Skip the cleanup. Write a good pull request title and text instead |

Commit or stash uncommitted work, then make the backup:

```bash
git branch backup/my-feature
```

## 2. Decide the target commits

Write the list before running anything. A good commit is one reason to change, builds on its own, and can be reverted alone. Usual order: moves and renames, refactoring with no behavior change, the change with its tests, then formatting last or not at all.

Keep a mechanical change (formatter, rename, lock file update) separate from logic. Reviewers can then skip it, and so can `git blame` through a `.git-blame-ignore-revs` file.

## 3. Common edits

Interactive commands open an editor. These versions work without one, so an agent can run them.

**Fold a correction into an older commit:**

```bash
git add path/to/file
git commit --fixup=SHA
git rebase --autosquash origin/main
```

Git 2.44 or newer runs `--autosquash` without `-i`. On an older version, use `GIT_SEQUENCE_EDITOR=: git rebase -i --autosquash origin/main`.

**Reword an older commit** (the first line must match the old subject exactly, after `amend! `):

```bash
git commit --allow-empty -F - <<'MSG'
amend! wip two things

Add coupon expiry check

Expired coupons were accepted because the date was compared as text.
MSG
git rebase --autosquash origin/main
```

**Squash everything on the branch into one:**

```bash
git reset --soft "$(git merge-base origin/main HEAD)"
git commit
```

Use the merge base, not `origin/main`. If `main` moved on, a soft reset to its tip puts the reverse of your teammates' work into your commit.

**Split a commit:**

```bash
sha=$(git rev-parse --short SHA)
GIT_SEQUENCE_EDITOR="sed -i 's/^pick $sha/edit $sha/'" git rebase -i "$sha^"
git reset HEAD^
git add path/one && git commit -m "First part"
git add path/two && git commit -m "Second part"
git rebase --continue
```

On macOS write `sed -i ''`. To split inside one file, stage hunks with `git add -p`, or apply a trimmed patch with `git apply --cached part.patch`.

## 4. Message format

```text
Reject expired coupons at checkout

The date was compared as a string, so "9/1" sorted after "10/1".
Compare as dates in the shop time zone.

Refs #482
```

Subject in the imperative, about 50 to 70 characters. The body says why and what was surprising; the diff already shows what. Follow the repository's own style if `git log` shows one, such as `feat:` prefixes, because release tools may read them.

## 5. Prove nothing was lost

```bash
git diff --stat backup/my-feature HEAD
git range-diff origin/main backup/my-feature HEAD
git rebase -x 'composer test' origin/main
```

The first command must print nothing if you only reorganized commits. If the rebase also moved onto a newer base, that diff includes the base changes, so read `range-diff` instead. The third runs the tests on every commit; replace the command with the project's own.

## 6. Push safely

Plain `--force` overwrites whatever is on the server. `--force-with-lease` alone is weaker than people think: an editor that fetches in the background updates your remote-tracking branch, and the lease then passes although you never saw the new commits. Add the second flag:

```bash
git push --force-with-lease --force-if-includes origin my-feature
```

If it answers `remote ref updated since checkout` or `stale info`, someone pushed. Do not retry with `--force`. Fetch, look at `git log HEAD..origin/my-feature`, bring those commits in, then push.

## 7. Traps

- **Merge commits disappear in a rebase.** Use `--rebase-merges` if they must stay.
- **Stacked branches are left behind.** Add `--update-refs` to move local branches that point into the rewritten range.
- **`--amend` includes whatever is staged.** Check `git diff --cached` first, or use `--only` to change just the message.
- **Signatures are lost.** Rewritten commits must be signed again if the repository requires it.
- **Dates and authors.** Rebase keeps the author. A squash through `reset --soft` makes you the author, so add `Co-authored-by` lines for other people's work.

Lost in the middle? `git rebase --abort` returns to the start. After it finished, `git reset --hard backup/my-feature` does.

## Report

Show the old and new `git log --oneline`, the result of the empty-diff check, whether tests pass on each commit, and the name of the backup branch. Ask before any force push, and before deleting the backup.
