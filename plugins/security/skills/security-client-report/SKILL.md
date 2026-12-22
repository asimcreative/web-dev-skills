---
name: security-client-report
description: Turns security findings into a clear report for a non-technical business owner, with plain-language risk, cost of fixing, and decisions they need to make. Use when a review, scan or penetration test must be explained to a client or manager, when a client asks "is my site safe?", when a scary scanner PDF needs translating, or when asking a client to approve paid security work. Not for writing the technical findings themselves.
license: MIT
---

# Security report for a non-technical owner

Owners receive scanner output with red badges and technical words and react in one of two ways: panic, or ignoring it. Both are wrong. The report should let them decide what to fund in ten minutes, and trust you with the rest.

## 1. Know the reader before writing

Ask or find out:

- What the business fears: lost sales, leaked customer data, a fine, the site going down, bad press.
- How much technical language they handle. Write for the least technical person who will decide.
- Their budget and timing constraints, and who else reads it (partner, investor, insurer).

## 2. Translate each finding

For each finding, four short parts:

1. **What could happen**, in business terms: "Any customer could see other customers' orders, including addresses and phone numbers."
2. **How likely**, honestly: "Someone would need an account and would have to try changing a number in the address bar. It takes no special skill."
3. **What fixing costs**: hours or a range, and any side effects (downtime, users must log in again).
4. **What we recommend and by when.**

Replace terms with effects:

| Technical | Plain |
| --- | --- |
| IDOR, broken access control | Customers can open records that are not theirs |
| SQL injection | An outsider could read or change the database through a form |
| XSS | Someone could plant code in a page that runs for other visitors or staff |
| Missing security headers | Small extra protections are off; low urgency |
| Outdated dependency with CVE | A building block has a known weakness; update planned |
| Weak password hashing | If the database leaked, passwords could be recovered quickly |

Never exaggerate to win work, and never hide a serious finding to keep the client calm. Avoid fear words ("devastating", "hackers could destroy"); describe the effect and let it speak.

## 3. Structure

```text
1. Summary (half a page)
   - Overall state in one sentence
   - Number of issues by urgency
   - The 1 to 3 decisions needed from you
2. What needs action now (each finding: what could happen, likelihood, cost, recommendation)
3. What should be planned (same format, shorter)
4. What is already in good shape
5. What was checked and what was not
6. Appendix for developers (technical details, file and line, steps)
```

Urgency in plain categories:

| Label | Meaning |
| --- | --- |
| Act this week | Real risk to customers, money or the site now |
| Plan this month | Real but needs special conditions |
| Next maintenance | Improves protection, no known way to cause harm alone |

## 4. Be honest about scope

State what was checked (code, staging, production pages), dates, and what was out of scope (hosting, email, third-party services, staff laptops). Say that no review finds everything. "No serious issues found in the areas checked" is accurate; "the site is secure" is not.

## 5. Handle a scanner report the client brought

Go through it and sort each line into: real and urgent, real but minor, false alarm (with a one-line reason), already fixed. Owners often think a long list means a bad site; most lines are usually minor. Explain that, with the count of each.

## 6. Delivery

- Send the report privately, not in a shared public folder or group chat, and not by plain email if it lists unfixed holes in detail. Put technical exploit details only in the developer appendix.
- Offer a short call to walk through the summary.
- After fixes, send a one-page update: what was done, retested, and what remains.

## Report

Produce the document in the structure above, plus a short message for the client that states the overall result and the decisions needed. Confirm with the user before sending anything to the client, and check that cost estimates match what the user is willing to quote.
