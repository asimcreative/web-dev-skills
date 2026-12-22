---
name: git-recover-lost-work
description: Recovers lost commits, deleted branches, dropped stashes and overwritten files using the reflog, dangling objects and editor history. Use after git reset --hard, a bad rebase or amend, git branch -D, git stash drop, a force push over someone's commits, "detached HEAD" work that disappeared, git checkout or git restore over unsaved edits, or git clean. Says clearly what cannot be recovered.
license: MIT
---

# Recover lost Git work

Anything that was committed, stashed or even staged is almost certainly still on disk. Anything that was never added to Git is not. Find out which case it is, and stop everything that could clean up in the meantime.

## 1. Freeze the scene

Tell the user to stop working in that folder. Do not run `git gc`, `git prune`, `git clean`, another `reset` or a fresh clone over it. If the work matters, copy the whole folder first, including `.git`:

```bash
cp -a project project-rescue
```

Work in the original only with commands that add references. Never recover with a second `reset --hard` while there are uncommitted changes.

## 2. Can it be recovered?

| What was lost | Chance | Where |
| --- | --- | --- |
| Commit after `reset --hard`, rebase, amend | High | Reflog |
| Deleted local branch | High | Reflog of `HEAD`, or the hash printed at deletion |
| Dropped or cleared stash | High | Unreachable commits |
| Commit made on a detached `HEAD` | High | Reflog |
| File that was staged with `git add`, never committed | Good | Dangling blobs, without file names |
| Commits overwritten on the server by a force push | Good | Someone's clone, CI, or the hosting site |
| Unstaged edits overwritten by `checkout`, `restore` or `reset --hard` | Not in Git | Editor history, backups |
| Untracked files removed by `git clean` | Not in Git | Editor history, backups |
| Untracked files in a dropped `git stash -u` | High | Third parent of the stash commit |

By default Git keeps reflog entries for 90 days, and 30 days for commits no longer reachable from the branch. The reflog is local. A new clone does not have it, and deleting a branch deletes that branch's own reflog, so use the one of `HEAD`.

## 3. Commits and branches

```bash
git reflog --date=iso
git reflog show my-branch --date=iso
```

Find the last line before the mistake, such as `rebase (start)` or `reset: moving to`. The entry just below it is the good state. Give it a name straight away, which protects it from cleanup and changes nothing else:

```bash
git branch rescue/my-work SHA
git log --oneline --stat -10 rescue/my-work
```

Compare before moving anything: `git diff HEAD rescue/my-work`. Then either merge it, `git cherry-pick` the missing commits, or, with a clean working tree, move the branch back.

Nothing useful in the reflog? List every unreachable commit by date:

```bash
git fsck --unreachable --no-reflogs 2>/dev/null \
  | awk '$2 == "commit" {print $3}' \
  | xargs git log --no-walk --date=iso --format='%h %cd %an %s'
```

## 4. Dropped stash

A stash is a merge commit, so filter for merges:

```bash
git fsck --unreachable --no-reflogs 2>/dev/null \
  | awk '$2 == "commit" {print $3}' \
  | xargs git log --no-walk --merges --date=iso --format='%h %cd %s'
```

Look for `WIP on` or your stash message. Inspect with `git stash show -p SHA`, then bring it back with `git stash apply SHA` or `git branch rescue/stash SHA`. If it was made with `-u`, the untracked files are in the third parent: `git show --stat SHA^3`.

If the search comes back empty, `xargs` runs `git log` with no arguments and shows the current commit. Do not mistake that for a find.

A stash that fails to pop because of conflicts is not dropped. It is still in `git stash list`.

## 5. Staged but never committed

`git add` stores the content. After `reset --hard` it becomes a dangling blob with no name:

```bash
git fsck --lost-found
grep -rl 'a phrase you remember' .git/lost-found/other/
```

Copy the right one out to its path. If there are many, sort them by size and search for a class or function name.

## 6. Overwritten by a force push

1. In any clone that had fetched before: `git reflog show origin/my-branch`. The old tip is there. Keep it with `git branch rescue/remote SHA`.
2. On GitHub, the pull request timeline shows the force push with the old hash, and the repository activity view lists pushes. If the hash is known, try `git fetch origin FULL_SHA`.
3. CI logs and deployment records contain commit hashes.

Restore by pushing the rescued commits to a **new** branch and agreeing with the team which version wins. Do not answer a force push with another one.

## 7. Never in Git

Be honest that Git cannot help, then check quickly, because some of these expire:

- Local history in the editor: "Timeline" in VS Code, "Local History" in JetBrains tools.
- An editor tab that is still open: undo may bring the text back.
- Windows File History or Previous Versions, macOS Time Machine, cloud drive versions.
- Built output, a running container, or a deployed copy on staging.
- Text already printed in a terminal by `git diff`.

## 8. After recovery

Check that the restored code is complete: run the tests, and ask the user to open the file they cared about. Then remove the cause:

- `git switch` and `git restore` instead of the overloaded `git checkout`.
- `git reset --keep` instead of `--hard`; it refuses to overwrite local changes.
- `git clean -n` before `git clean -f`.
- Push a work-in-progress branch at the end of the day.

## Report

State what was recovered, from which hash, the name of the rescue branch, what is still missing, and why. Keep the rescue branch until the user confirms. Ask before moving an existing branch, force pushing or deleting the copy.
