---
name: docs-architecture-decision
description: Writes short architecture decision records (ADRs) that capture the context, the options considered, the decision and its consequences, so future developers know why the system is the way it is. Use when the team chooses a framework, database, hosting, queue, auth method or integration pattern, reverses an earlier choice, argues about the same question again, or when a reviewer asks "why did we do it this way?".
license: MIT
---

# Architecture decision records

An ADR is useful when someone reads it two years later and understands why the decision made sense at the time, including what was given up. It fails when it is written after the fact to justify a choice, or when it is so long that nobody writes the next one.

## 1. Decide whether it needs a record

Write one when the decision:

- Is expensive to reverse: database engine, framework, hosting model, multi-tenancy design, public API style, money handling.
- Affects several people or teams.
- Was debated, or will look strange to a newcomer ("why is stock a ledger and not a column?").
- Accepts a known risk or debt on purpose.

Do not write one for choices that a linter, a code style or a ticket already captures.

## 2. Gather the inputs

- The problem and its forces: requirements, numbers (traffic, data size, budget), deadlines, team skills, constraints from clients or law.
- At least two real options, including "do nothing" or "keep the current approach" when that is realistic.
- For each option, the facts that decide it. Check version support, prices and limits against the vendors' current documentation, and write the date you checked. Do not rely on old blog posts.
- Who decides, and who must be consulted.

Write the ADR **before** the decision is final, as a proposal. The discussion then happens on the document, and the record holds the arguments.

## 3. Template

Keep it to about one page.

```markdown
# 7. Use database queues instead of Redis for background jobs

Status: Accepted (2026-12-21). Supersedes: none.
Deciders: the user, lead developer. Consulted: hosting provider.

## Context
Order emails and invoice PDFs are sent from a queue. The shop runs on one VPS with 2 GB RAM.
Peak is about 300 jobs per hour. Nobody on the team has run Redis in production.

## Options
1. Database queue (MySQL, already running).
   + No new service, included in existing backups. - Adds load to the database; polling.
2. Redis queue.
   + Faster, needed later for Horizon. - New service to secure, monitor and back up; uses memory we lack.
3. Managed queue service.
   + No server work. - Monthly cost, new provider, data leaves the country.

## Decision
Use the database queue now.

## Consequences
- Jobs table needs an index on (queue, reserved_at) and pruning of old failed jobs.
- Revisit when jobs exceed about 5,000 per hour or when real-time features are planned.
- Switching later is a config change plus a deploy; no code depends on Redis features.
```

Rules:

- Context states facts and forces, not the solution.
- Options are written fairly. If one option is a straw man, the record loses trust.
- Consequences include the bad ones and a trigger for revisiting.
- Numbers instead of adjectives: "300 jobs per hour", not "low volume".
- Number the records and never reuse a number.

## 4. Where to keep them

Store them in the repository, for example `docs/adr/0007-database-queue.md`, so they are versioned with the code and reviewed in pull requests. Add a short index file listing number, title and status. Link the ADR from the code where the decision is visible, such as the queue config.

## 5. Changing a decision

Do not edit an accepted record to say something else. Write a new one that supersedes it, and change only the status line of the old one: `Status: Superseded by 12`. The history of reasons is the value.

Statuses to use: Proposed, Accepted, Rejected, Superseded, Deprecated. A rejected proposal is worth keeping; it stops the same discussion from starting again.

## 6. Review

Before accepting, check:

- Could a new developer understand the problem without asking anyone?
- Are the options real, and is the cost of the chosen one stated?
- Are the facts dated and sourced?
- Is there a clear trigger for revisiting?

## Report

Give the ADR text, the facts you verified with their sources and dates, the open points that need a decision by the user, and where the file was saved. The decision itself belongs to the user or the team, so present the record as a proposal unless they have already decided.
