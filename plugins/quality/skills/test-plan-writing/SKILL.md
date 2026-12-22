---
name: test-plan-writing
description: Turns a feature, ticket or change into a short, risk-based test plan that says what to test, at which level, with which data, and what can be skipped. Use when the user asks "what should we test", before starting a feature, before a release, when a pull request has no tests, or when the team writes many tests but bugs still escape. Produces a table that becomes automated tests and a short manual list.
license: MIT
---

# Write a test plan

A test plan is useful when it is short and ranked by risk. A long list that treats a typo in a label like a wrong invoice total wastes time and still misses the real gap. Write one page, decide the level for each case, and name what you are deliberately not testing.

## 1. Understand the change

Read the ticket, the design and the diff if there is one. Then write in plain words:

- What the user can now do, or what changed for them.
- Business rules involved: prices, limits, permissions, dates, statuses.
- What it touches: data written, emails sent, payments, external APIs, jobs, reports.
- What existing behavior could break. Search where the changed code is used.

Write down every open question. Unclear rules are the biggest source of bugs; ask the user before testing guesses.

## 2. Rank the risks

For each area, rate the damage if it fails and the chance that it fails:

| Damage high when | Chance high when |
| --- | --- |
| Money, stock or legal data is wrong | Logic is new or complex |
| Private data leaks to other users | Many branches, states or roles |
| Users are blocked from a main path | Dates, time zones, currencies, rounding |
| Data is changed and cannot be restored | Concurrency, queues, retries |
| It runs often or for everyone | External services, imports, old data |

High damage and high chance get the most cases and automated tests. Low and low may get one check or nothing.

## 3. Find the cases

Use these techniques on the high-risk areas:

- **Equivalence classes and boundaries.** For "free shipping from 5,000", test 4,999, 5,000 and 5,001, plus zero, negative and very large.
- **States and transitions.** For an order: which status changes are allowed, which must be refused, what happens when two happen at once.
- **Roles.** A table of role by action. Include "logged out", "other customer's record" and "admin of another team".
- **Failure paths.** Payment declined, API timeout, empty file, duplicate submit, back button after submit, expired session.
- **Data shapes.** Empty, one, many, very long text, Unicode and right-to-left text, missing optional fields, records created before this change.
- **Time.** Month end, leap day, daylight saving, the user's time zone versus the server's.

## 4. Choose the level for each case

| Level | Use for |
| --- | --- |
| Unit test | Calculations, rules, parsing, formatting. Fast, many cases |
| Feature or integration test | A request through the app with a real database: permissions, validation, persistence, emails queued |
| Contract test or recorded response | The shape of an external API you depend on |
| End-to-end browser test | A few critical journeys only: sign up, checkout, payment |
| Manual check | Visual layout, real devices, real email clients, a payment in the provider's test mode, anything used once |

Push each case to the lowest level that can catch it. A rounding bug found by a browser test is slow to run and hard to diagnose.

## 5. Write the plan

```markdown
## Test plan: free shipping threshold

Open questions: Does the threshold use the total before or after discount? (asked on 21 Dec)

| # | Case | Risk | Level | Data |
| - | ---- | ---- | ----- | ---- |
| 1 | Total 4,999, 5,000, 5,001 after discount | High | Unit | Cart fixtures |
| 2 | Coupon brings total below threshold | High | Feature | Cart + 10% coupon |
| 3 | Threshold changed by admin, old carts | Medium | Feature | Cart created before change |
| 4 | Non-admin cannot change threshold | High | Feature | Staff user |
| 5 | Banner shows remaining amount on mobile | Low | Manual | Phone, Urdu locale |

Not tested: shipping rates of the courier API (unchanged, covered by contract test).
Done when: rows 1 to 4 automated and green in CI, row 5 checked on one Android and one iPhone.
```

Every row should be checkable by someone else. "Test shipping" is not a case; "4,999 shows the shipping fee" is.

## 6. Keep it alive

Link the plan from the pull request. When a bug escapes later, add the missing case and ask which technique in step 3 would have found it. That teaches more than the bug itself.

## Report

Give the plan table, the open questions, what is out of scope and why, and the done criteria. Note which cases already have tests and which are new. Testing against live payment, email or customer data needs the user's approval.
