---
name: freelance-project-scope
description: Turns a vague client request into a written scope with deliverables, limits, assumptions and acceptance checks that both sides can sign. Use when a client says "a site like Airbnb" or "just a simple app", when a brief is a voice note or a one-line message, before quoting a fixed price, or when a project drifts because nobody wrote down what is included. For the price use freelance-price-estimate.
license: MIT
---

# Freelance project scope

A scope fails on the nouns. "Admin panel", "SEO" and "mobile friendly" mean a day to one side and a month to the other. The job here is to replace each noun with something that can be checked.

## 1. Collect what already exists

Read everything first: messages, voice notes, the old site, sketches, competitor links, spreadsheets the business uses today. Write three lists:

- **Said:** direct requests, in the client's words, with the source.
- **Implied:** things the request needs but does not mention. "Customers can order" implies stock, emails, refunds and somebody who handles them.
- **Unknown:** what would change the price by more than about 10 percent.

Do not fill an unknown with your own guess silently. It becomes a question or a written assumption.

## 2. Find the one result that matters

Ask: "What will be different in your business when this works?" The answer ranks everything else. If the result is "staff stop typing orders twice", then the animated home page is phase two.

When the client names a famous product ("like Uber"), ask which **one** screen or action they mean. List what the famous product has that is not included.

## 3. Rewrite each request as something testable

| The client says | The scope says |
| --- | --- |
| Contact form | Form with name, email, message. Sends to one address, saves to the admin, spam protection. No CRM link |
| Admin panel | Staff can add, edit and hide products, and change order status. Two roles: owner, staff. No reports |
| SEO | Titles and descriptions editable per page, sitemap, redirects from the old URLs supplied by the client. No keyword research, no ranking promise |
| Fast website | Agreed pages reach the agreed score or time, measured with the agreed tool on staging, before third-party chat and ads are added |
| Payment | One provider, card and refund from the admin. The client opens the merchant account |
| Multi-language | Two languages, switcher, translated by the client in a supplied sheet. Right-to-left layout included or not |
| Move the old data | Products and customers from the export file seen on [date], up to [number] rows. Orders not included |

Count things: pages, templates, forms, roles, integrations, languages, rows, revision rounds. A number that turns out wrong is a clear reason for a change request. An adjective is not.

## 4. Write what is not included

This list prevents most arguments. Think through it every time:

content writing, photos, logo, translation, legal texts, hosting and domain fees, plugin or font licences, app store accounts, data clean-up, email setup, training beyond one session, browser versions, accessibility level, old devices, marketing, support after the warranty.

Write it neutrally: "Not included, can be quoted separately". Leave out items nobody would expect, or the list reads like a threat.

## 5. Assumptions and client duties

Each needs a consequence, or it is decoration:

```text
- The client supplies all texts and photos by 12 May. If they arrive later,
  the dates move by the same number of working days.
- The existing server allows PHP 8.3. If not, a server move is quoted separately.
- One person, [name], collects feedback and approves. Comments from others count
  when they come through this person.
- Test access to the payment provider is available before week 2.
```

The single approver line saves more time than any other. Three managers with three opinions is the usual reason for round five.

## 6. The document

Two pages for a normal project. Plain words, no jargon the client must look up.

```text
PROJECT SCOPE   Version 1.0   [date]
Project:  [name]        Client: [name]        Prepared by: [name]

Goal          One or two sentences with the business result.
Deliverables  Numbered list, each one testable.
Not included  Short list.
You provide   Item, person, date.
Assumptions   Each with its consequence.
Milestones    Name, what can be seen or clicked, date.
Revisions     [n] rounds per milestone. A round is one collected list.
Acceptance    How each milestone is checked, by whom, within how many working days.
After launch  Faults in the delivered work fixed free for [n] days.
Changes       New wishes are priced and approved in writing before work starts.
Open points   Questions still unanswered, with owner and date.
```

Number the deliverables (D1, D2). Later messages, invoices and change requests can point to them.

Acceptance is a list of actions and not a feeling: "A visitor can order a product with a test card, receives the email within 5 minutes, and the order appears in the admin as Paid."

## 7. Test the scope before sending

1. Could another developer build and price it without asking you? If not, find the soft word.
2. Search for `etc`, `user friendly`, `modern`, `simple`, `as needed`, `basic`, `full`, `all`. Replace or remove each.
3. For each deliverable, imagine the client saying "that is not what I meant". What sentence settles it?
4. Is there a deliverable nobody needs for the goal? Suggest a later phase.
5. Do open points block the price? Then offer a small paid discovery first, with its own result: a clickable sketch, a data check or a technical report which the client keeps, whoever builds it.

Send it with a short message: what you understood, the two decisions you need, and by when. Do not hide a surprise in the document. If a thing the client asked for is not included, say so in the message.

## 8. Keep it alive

Approval must be written: a signature, or "approved" by email or in the platform's messages, naming the version. After that, version 1.0 does not change silently. A change gets a number and creates 1.1. On a platform, put the final text in the contract or milestone description, because that is what a dispute team reads.

## Report

Give the user the scope document, the list of questions for the client ranked by effect on price, assumptions you made and why, and risks not solved by wording. Do not send it to the client or agree to dates in the user's name without approval. For contract terms point to freelance-contract-checklist, and to a lawyer when the sum is large.
