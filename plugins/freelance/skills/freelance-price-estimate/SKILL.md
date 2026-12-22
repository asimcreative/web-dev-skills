---
name: freelance-price-estimate
description: Estimates freelance web work with task ranges, visible risk, assumptions and a price the freelancer can defend. Use when asked how much to charge for a website or feature, when a fixed-price job keeps overrunning, when a client wants a number in the first message, when working out an hourly rate, or when a client asks for a discount. Needs a scope first, see freelance-project-scope.
license: MIT
---

# Freelance price estimate

Estimates fail through forgotten work more than through wrong hours. Coding is guessed well. Access problems, content, review rounds, deployment and messages are left out.

## 1. Check that an estimate is possible

Need: a written scope, access to the old code if there is any, and answers to the questions which change the price most. If one is missing, give one of these and nothing firmer:

- **A rough range with its reason:** "Projects like this take me 60 to 140 hours. What moves it is whether product data can be imported." The user must be comfortable with the top number.
- **A paid discovery:** a few hours to read the code or map the data, ending with a written plan and price.

Never let a range from a first call turn into a quote. Write "rough, not a quote" beside it.

## 2. Break it down until tasks are half a day

Anything above one day hides a surprise. For each deliverable walk through this list:

| Group | Often forgotten |
| --- | --- |
| Start | Access, local setup, reading old code, backups |
| Build | Empty states, errors, permissions, emails, mobile view |
| Data | Import, cleaning, wrong rows, a second import before launch |
| Integrations | Account approval, sandbox faults, webhooks, refunds |
| Quality | Tests, browsers, speed, security updates |
| Client | Calls, written updates, collecting content, review rounds |
| Launch | Deploy, DNS, redirects, monitoring, first-week fixes |
| End | Training, documents, handover, invoice |

## 3. Give each task a range

Use a low value (known work, nothing goes wrong) and a high value (one thing goes wrong). Say what the "one thing" is.

```text
D3 Order export                               low   high   what makes it high
  Agree columns and filters                     1      2   finance wants a second format
  Export job in chunks                          3      6   orders without customers
  Filter screen                                 2      4
  Email with a signed link                      1      3   mail delivery on this host
  Tests                                         2      3
  Deploy and queue worker                       1      4   shared hosting without workers
  Review and fixes                              2      4
                                               --     --
                                               12     26
```

- A high value more than three times the low one means you do not know the task. Split it, or do a short test before quoting.
- Use the user's own history if there is any: planned and real hours of the last jobs. "I am usually 1.4 times over" is better than any general buffer.
- Do not add the buffer secretly to each line and again at the end.

A fair middle for a set of tasks is `low + (high - low) x 0.6`. Overruns are more common than gifts, so the plain average is too kind. It is a rule of thumb. Replace it with the user's record.

## 4. From hours to a rate

The floor, not the price:

```text
yearly need      = income wanted + business costs + tax set aside + savings
billable hours   = working weeks x billable hours per week
minimum rate     = yearly need / billable hours
```

Billable hours are well below working hours, since proposals, admin, learning and gaps are unpaid. Ask the user for their real number. If they do not know, let them track two weeks. Tax: take the figure from their adviser and not from you.

Then compare with the market for the same niche and level. Below the floor, the job loses money, however good the review might be.

## 5. Choose the pricing model

| Situation | Model |
| --- | --- |
| Clear scope, similar work done before | Fixed price with milestones |
| Old code, unknown faults, changing wishes | Hourly, with a weekly limit and a report |
| Clear start, unclear second half | Fixed phase 1, price for phase 2 after it |
| Ongoing small work | Monthly retainer with included hours |

For a fixed price, take the value near the high end. The freelancer carries the risk, and that has a price. For hourly work, show the range and promise a message at 70 percent of the high value, before the money is used.

Add outside costs (licences, hosting, transaction fees, platform fee, bank charges, exchange) as separate lines or say that they are included. On a marketplace, calculate what arrives after the fee.

## 6. Present it

```text
Order export with filters and emailed download (D3)
Price: USD 780, fixed. Delivery: 6 working days after access is ready.
Includes: tests, deployment, one review round, 30 days of fault fixing.
Based on: orders in one database, up to 200,000 rows, your current server.
Not included: accounting software link.
Valid until: 30 June.
```

- Plan first, price second, both on the same page.
- Offer two or three options which differ in **scope**, not in quality. Never sell "without tests" or "without security updates" as the cheap version.
- Round to a normal number. USD 1,183.50 suggests a precision which does not exist.
- Do not show the internal hour table for a fixed price. The client will discuss lines instead of the result. Give it for hourly work.

## 7. When the client pushes

| They say | Answer |
| --- | --- |
| "It is only a small change" | "The change is small. Testing the checkout after it takes most of the time." |
| "My budget is 500" | "For 500 I can do D1 and D2. D3 can follow later." |
| "Someone offered half" | "Then please check that data import and fixes after launch are in it. I stay with my price." |
| "Lower now, more work later" | "I give a lower rate for a signed block of hours, paid in advance." |
| "I need a number now" | "Between 1,500 and 3,000. I can fix it after two answers: ..." |

Reduce scope before price. Never invent other clients, a fake deadline or "only today" to push a decision.

## 8. Learn from it

After delivery, note planned and real hours per group and the main reason for the gap. Five projects give the user a personal correction factor. Without it each estimate starts from hope.

## Report

Give the task table with ranges and reasons, assumptions, the internal cost and recommended price kept apart, risks that could break the estimate, and the client-ready text. State which hours are your assumption and which come from the user's history. The user decides the price and sends it. If you are doing the coding work yourself, do not present these human hours as your own duration.
