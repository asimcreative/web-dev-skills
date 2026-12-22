---
name: security-threat-model
description: Produces a short, practical threat model for one new feature before it is built, listing what can go wrong, the decisions that prevent it, and the tests that prove them. Use when planning a feature that touches money, accounts, files, invitations, sharing, roles, webhooks or personal data, when a client asks for a security design review, or before an API is opened to partners. Aims for one page in under an hour, not a formal document.
license: MIT
---

# Threat model for a feature

A threat model is useful only if it changes the plan. Long documents listing every attack type end up in a folder. Keep it to one feature, one page, and turn every risk into a decision and a test.

## 1. Describe the feature in five lines

Ask the user and write:

- What it does, for whom, in one sentence.
- Who uses it (roles), and who must not.
- What data it reads and writes, and how sensitive it is.
- Which other systems it talks to.
- What would hurt most if it went wrong: money lost, data exposed, account taken over, service down, reputation.

## 2. Draw the flow in text

List the steps a request takes and mark every point where trust changes, meaning data crosses from someone less trusted to someone more trusted:

```text
Browser (any user) -> POST /team/invite -> InviteController -> invitations table
Mail provider <- invite email with link
Browser (invitee, not logged in) -> GET /invite/{token} -> accept -> team_user row with role
```

Trust changes here: browser to server, email link to server, invitee becoming a member.

## 3. Ask what can go wrong at each boundary

Use these questions; they cover the usual categories without needing the names:

| Question | Typical finding |
| --- | --- |
| Can someone pretend to be someone else? | Token guessable, link works for any logged-in user |
| Can someone change data they should not? | Role sent from the browser, price in a hidden field |
| Can someone deny doing it? | No record of who sent or accepted |
| Can someone see data they should not? | Invite page shows the team's member list to anyone with the link |
| Can someone make it unavailable or expensive? | Unlimited invite emails, large file processing |
| Can someone gain more rights? | Invitee accepts as admin, member invites with a higher role than their own |
| What if two requests arrive at once? | Same invite accepted twice, coupon used twice |
| What if a step is skipped or repeated? | Accepting an invite that was revoked or expired |
| What if the other system lies or is down? | Webhook forged, payment confirmed twice |

Write each finding as one sentence: who, does what, with what result.

## 4. Decide and rank

For each finding choose: prevent, detect, accept, or drop the feature part. Rank by impact times how easy it is.

| # | Risk | Decision | Test |
| --- | --- | --- | --- |
| 1 | Invite link usable by anyone who sees it | Token 32 random bytes, stored hashed, 7-day expiry, single use, must match invitee email on accept | Accept with another account's email is refused |
| 2 | Member invites someone as owner | Role chosen from a list, never above the inviter's own role | Member POSTs `role=owner`, gets 422 |
| 3 | Invite spam to strangers | 20 invites per team per day, alert on more | 21st invite refused |
| 4 | Removed member keeps access through an old session | Membership checked on every request, not cached in session | Removed user's next request is 403 |
| 5 | Invite email leaks the team name to wrong address | Accepted risk, low impact | None |

Accepted risks need the owner's name next to them.

## 5. Check the plan, not the idea

Before closing:

- Every decision has a test, and the tests are part of the feature's ticket.
- Logging: which events from `security-logging-monitoring` this feature adds.
- Abuse limits: per user, per team, per IP.
- What happens on error: does the feature fail closed?
- Personal data added to the map (`security-privacy-data-map`).

Then answer the last question honestly: was anything skipped for time? Write it down as open.

## 6. Keep it alive

Store the page next to the feature's code or ticket. When the feature changes, re-read the table and update it. A threat model older than the code it describes misleads reviewers.

## Report

Return the one-page model: description, flow, risk table with decisions and tests, accepted risks with owner, and open questions. Point out decisions that need the owner's input (limits, retention, what to accept). The model changes the plan only after the team agrees, so present it as a proposal.
