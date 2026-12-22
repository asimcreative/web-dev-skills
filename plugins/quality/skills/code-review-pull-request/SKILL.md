---
name: code-review-pull-request
description: Reviews any pull request or diff for defects that matter, such as wrong logic, security holes, data loss, missing tests and risky deploys, and writes comments that are specific, ranked and easy to act on. Use when the user asks to review a PR, a branch, a patch or "my changes", wants a second opinion before merging, or wants review comments posted. For Laravel, React or WordPress code, the stack-specific review skills add checks.
license: MIT
---

# Review a pull request

A useful review finds the few things that would hurt after merge and explains them so the author can fix them quickly. Twenty style remarks bury the one bug. Rank everything, and keep personal taste out of blocking comments.

## 1. Understand the intent first

- Read the description, the linked issue and any design. Write one sentence: what should change for the user.
- If the intent is unclear, ask before reviewing the code. Reviewing code against a guess produces wrong comments.
- Check the size. Over about 400 changed lines of logic, reviews miss more. Suggest splitting, but still review what is there.

```bash
gh pr view 123 --json title,body,files,commits,baseRefName
gh pr diff 123
gh pr checks 123
```

## 2. Read in a useful order

1. **Tests first.** They show what the author thinks the code does. Missing tests for new behavior is itself a finding.
2. **Data changes:** migrations, schema, stored formats, queue payloads. These are the hardest to undo.
3. **Entry points:** routes, controllers, commands, event listeners, public functions. Follow each to the end.
4. **Everything else.**

Read the whole function around a change, not only the changed lines. Many bugs sit in the line that was **not** changed but now receives new input. Search for other callers of anything whose behavior changed.

Run the code when you can: check out the branch, run tests and static analysis, try the main path once.

## 3. What to look for

| Area | Questions |
| --- | --- |
| Correctness | Off by one, wrong comparison, null and empty cases, time zones, rounding of money, error paths that continue as if it worked |
| Security | Is every input validated? Can a user reach another user's record by changing an ID? Raw SQL with input, unescaped output, file paths from users, secrets in code or logs |
| Data | Can a migration lock a big table, lose data, or fail halfway? Are writes that belong together in a transaction? |
| Concurrency | Two requests at once, a job running twice, a retry after a timeout |
| Performance | Queries in loops, missing indexes for new filters, loading whole tables, unbounded lists, external calls without timeouts |
| Compatibility | Old data, old clients, old queued jobs, public APIs, config keys renamed |
| Operations | New settings documented, logs useful, feature flag or rollback path, deploy order |
| Tests | Do they fail without the change? Do they test behavior or only mocks? |

Leave formatting and naming preferences to automatic tools. If there is no formatter, suggest adding one once instead of commenting on each line.

## 4. Write comments that get acted on

Each comment has a label, the problem, why it matters, and a concrete suggestion:

```text
[blocking] OrderController@show: the order is loaded by ID without checking its owner,
so any logged-in customer can view any order by changing the URL.
Suggest: scope the query to the user (`$request->user()->orders()->findOrFail($id)`)
or authorize with the existing OrderPolicy. A feature test with a second user would catch it.
```

Labels:

- **blocking:** must change before merge. Bugs, security, data loss, broken deploys.
- **should:** strong recommendation, author decides with a reason.
- **question:** you do not understand something. Often the most useful comment.
- **nit:** small and optional. Use rarely, and never more nits than real comments.

Rules:

- Point to the exact file and line. Quote the input that breaks it, if you have one.
- Say what to do, not only what is wrong. Offer a snippet for anything non-obvious.
- Be certain or say you are not: "I think this can be null when the coupon is deleted; can you confirm?"
- Comment on the code, not the person. "This query" instead of "you forgot".
- Mention what is good when it is specifically good, such as a clear test. It tells the author what to keep doing.

## 5. Summarize

Start the review with a short summary:

```text
Summary: Adds coupon expiry. Logic is right for normal cases; one blocking access
problem in OrderController and a migration that will lock `orders` for minutes on
production size. Two questions about time zones. Tests cover the happy path only.
Verdict: changes requested.
```

Verdicts: approve, approve with small suggestions, or changes requested. Do not approve with open blocking comments.

## 6. When you are the author's tool

If asked to review the user's own changes before they open the pull request, use the same steps and give the findings as a list they can fix directly. Offer to apply fixes, but do not commit or push without asking.

## Report

Give the summary, the verdict, and the comments ordered by severity with file and line. State what you ran (tests, analysis, manual check) and what you only read. Posting comments on the pull request, approving it, or merging it needs the user's approval.
