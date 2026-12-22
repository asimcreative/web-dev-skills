---
name: debug-root-cause
description: A disciplined method for finding the real cause of a bug, instead of patching the symptom, for any stack. Use when a bug "makes no sense", a fix did not hold, the same issue keeps coming back, several guesses already failed, or the user asks why something happens rather than how to hide it. For PHP white screens, browser-only bugs or production-only bugs, the more specific skills add stack details.
license: MIT
---

# Find the root cause

Most wasted debugging time comes from acting on a belief that was never checked: the wrong file is running, the config is cached, the data is not what the code expects. This method turns beliefs into observations one at a time.

## 1. Write down the bug precisely

Before touching code, write four lines:

- **Expected:** what should happen, and who says so (spec, old behavior, user).
- **Actual:** what happens, with the exact error text, status code or wrong value.
- **Where and when:** environment, user, input, time, frequency ("always", "1 in 20", "only on Mondays").
- **Since when:** the first known bad occurrence, and the last known good one.

If the report says "checkout is broken", ask for one concrete case before starting. A vague bug gets a vague fix.

## 2. Reproduce it on demand

A bug you cannot trigger is a bug you cannot prove fixed. Find the shortest path that shows it every time:

1. Repeat the user's steps with their data, or a copy of it.
2. Turn the steps into a script or a failing test as soon as possible: a `curl` command, a test case, a CLI call.
3. Shrink it. Remove steps, fields and records until removing one more makes the bug go away. What remains is the cause's neighborhood.

Cannot reproduce? Compare your environment with theirs line by line (version, config, data, browser, time zone, user role). The difference is your first lead. If it only happens in production, switch to the production-only skill.

## 3. Check the facts you are standing on

Spend five minutes confirming things everyone "knows":

| Belief | How to check |
| --- | --- |
| This code runs | Add a log line or breakpoint and see it fire |
| This version is deployed | Version file, commit hash in a header, file date on the server |
| The config value is X | Print it at runtime, not from the file. Caches and environment variables win |
| The data looks like Y | Query the actual row. Look for nulls, spaces, encoding, duplicates |
| The error message is the first error | Scroll up. The first failure causes the rest |
| The library does Z | Read its source or docs for the installed version |

Read the whole error and stack trace. The useful line is often the first frame in the project's own code, not the top line.

## 4. Narrow down with experiments

Work as a loop, one change at a time:

1. State a hypothesis that can be wrong: "the discount is applied twice because the event fires on both save and update".
2. Predict what you will see if it is true.
3. Run the cheapest test that can prove it false: a log line, a breakpoint, a query, a reverted line.
4. Write down the result, even when it is "no".

Ways to cut the search space in half:

- **By history:** a known good version exists, so search commits with `git bisect`.
- **By layer:** check the data at the boundary (request, service call, query, response). The first boundary with wrong data contains the bug before it.
- **By input:** the shrunken case from step 2, halved again.
- **By environment:** same code, different config or data. Swap one thing at a time.

If three hypotheses in a row failed, stop guessing. Go back to step 3: a "fact" is wrong.

## 5. Ask why until it stops being useful

When you find the line that misbehaves, keep going one or two levels:

- Why did this value arrive here? (The direct cause.)
- Why did nothing stop it earlier? (A missing validation, constraint, type or test.)
- Where else does the same pattern exist? (`grep` for siblings of the faulty code.)

Stop when the next "why" is outside the team's control or no longer changes the fix.

## 6. Fix and prove

1. Write a test that fails for the reported case. Watch it fail.
2. Fix the cause, in the smallest change that makes sense.
3. Watch the test pass, then run the full suite.
4. Remove every temporary log line, `dd()`, `console.log` and debug flag.
5. Check the original user path again, by hand, with the original data.

If the fix only hides the symptom (a `try/catch` that swallows the error, a null check far from the source, a retry), say so openly and name the real cause as follow-up work.

## 7. Traps

- **Two changes at once.** When it works, you do not know which change did it.
- **Caches.** OPcache, Laravel config and route caches, the browser, a CDN, a service worker. Rule them out early.
- **Fixing the reporter's theory.** Users describe what they saw, and guess why. Test the guess like any other.
- **Coincidence in time.** The deploy at 14:00 and the error at 14:05 may share nothing. Check that the bad path touches the changed code.
- **Debugging on production.** A stray `dd()` or verbose log on a live server can expose data or take the site down.

## Report

Give the cause in one or two sentences, the evidence that proves it, the fix, the test that now guards it, other places with the same pattern, and why existing checks missed it. Mark anything unconfirmed as a hypothesis. Changes on live systems or data need the user's approval.
