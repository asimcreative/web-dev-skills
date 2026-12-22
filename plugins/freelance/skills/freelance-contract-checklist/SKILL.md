---
name: freelance-contract-checklist
description: Checks which terms must be agreed before freelance web work starts and finds missing or risky clauses in a client's agreement, in plain language. Use when starting with a direct client, when a client sends a contract, NDA or master service agreement, when payment, ownership, revision or cancellation terms are unclear, or when work is about to begin on a chat message only. This is preparation for a lawyer, not legal advice.
license: MIT
---

# Freelance contract checklist

Disputes are rarely about law. They are about a question nobody asked: who owns the code if the last invoice is unpaid, or what happens when the client is silent for two months. Settle these while both sides are friendly.

**Limit of this skill:** it finds gaps and explains words. It does not say that a contract is valid or enforceable. Laws differ by country. Recommend a lawyer for large sums, unlimited liability, exclusivity, employment-like terms, health or payment data, or anything the user does not understand.

## 1. Which paper applies?

| Case | Base agreement |
| --- | --- |
| Freelance platform | The platform's terms, plus the contract description. Put scope and milestones there. Side agreements can break the platform's rules |
| Direct client, small job | One or two pages, or a proposal with terms, accepted in writing |
| Direct client, larger job | Agreement plus the scope as an attachment |
| Agency or company with its own contract | Theirs. Read all attachments and linked policies too |

If papers disagree, which one wins? Good contracts say it. Usually the main agreement should win on law, and the scope on what is built.

## 2. The terms to settle

| Topic | Question to answer |
| --- | --- |
| Parties | Exact legal names, address, who may sign and who may approve work |
| Scope | Which document and version? How are changes approved? |
| Price | Amount, currency, taxes, who pays transfer and exchange charges |
| Payment | Deposit, milestones, days to pay, what happens when late |
| Duties of the client | Content, access, one contact person, reply time |
| Silence | After how many days is a delivery accepted? When is the project paused or ended? |
| Ownership | When do rights pass? What stays with the freelancer (own libraries)? Open source and paid licences |
| Warranty | Which faults, how many days, what ends it (changes by others) |
| Support | None, hourly or a care plan |
| Liability | A limit, and no liability for lost profit, as far as the law allows |
| Data | What personal data is seen, where it is stored, deletion at the end, a data agreement if needed |
| Confidentiality | What, how long, and what is not secret |
| Portfolio | May the work be shown? With name and logo? From when? |
| Tools and helpers | May subcontractors or automated coding tools be used? With which data? |
| Ending | Notice for both sides, what is paid, what is handed over |
| Disputes | Talk first, then which law and place |

Two pairs belong together. **Ownership and payment:** rights pass when the final invoice is paid. **Deposit and start:** work and dates start when the deposit and access have arrived.

## 3. Wording that non-lawyers understand

Offer these as drafts for the user and their lawyer to adjust:

```text
Changes. New requests are described and priced in writing. Work on them starts
after the client approves the price and the new date.

Acceptance. The client checks each milestone within 7 working days and sends one
list of faults. Without a message in that time, the milestone counts as accepted.

Pause. If the client does not supply agreed material or answers for 20 working
days, the freelancer may pause the project and invoice the work done. A new
date is agreed when the project restarts.

Ownership. When all invoices are paid, the client owns the code written for this
project. Existing tools and libraries of the freelancer stay with the freelancer,
who gives the client a permanent licence to use them in this project. Open source
parts keep their own licences.

Ending. Either side can end the agreement with 14 days' written notice. The client
pays for finished work and for started work in proportion.
```

The numbers are examples. Ask the user for theirs.

## 4. Reading a client's contract

Go through it twice: first for what is there, then with the table above for what is **missing**. Quote the exact clause for each finding.

| Clause | Why it matters | Ask for |
| --- | --- | --- |
| Payment "after client is paid" or "on satisfaction" | You carry a risk you cannot see | Days after invoice or acceptance |
| Payment in 60 or 90 days | You finance the project | 14 or 30 days, deposit |
| Unlimited revisions | No end | A number of rounds |
| Rights pass on creation | They own unpaid work | On payment |
| "All work during the term" belongs to the client | Takes side projects too | Work for this project only |
| Unlimited liability, broad "indemnify" | One fault could cost more than the user owns | A limit, for example the fees paid. Lawyer |
| Non-compete or exclusivity | Blocks other clients | Remove, or narrow in time and field |
| Client can end at once, you cannot | Uneven | Same notice, paid work |
| Penalty per day of delay | Client delays count against you | Remove, or exclude delays caused by the client |
| Warranty without an end | Free support for ever | Days, and faults only |
| Terms on a web page "as updated" | They can change later | Version with date |
| Insurance, audits, background checks | Real cost | Check whether it is meant for a freelancer at all |

Rank them: **do not sign as it is**, **ask to change**, **know and accept**. Five clear requests get answered. Thirty comments do not.

A polite request:

```text
Thank you for the agreement. I can sign with three small changes:
1. Clause 4.2: payment 14 days after the invoice instead of after your client pays.
2. Clause 7.1: rights pass when the invoice is paid.
3. Clause 9: total liability limited to the fees paid under this agreement.
The rest is fine for me.
```

## 5. Before the first hour of work

- [ ] Agreement accepted in writing by a person who may do so
- [ ] Scope version attached
- [ ] Deposit in the account (not a screenshot), or the milestone funded on the platform
- [ ] Accounts for domain, hosting and payments belong to the client
- [ ] Access received through a password manager
- [ ] Contact person and way of communication fixed
- [ ] A copy of everything stored outside the chat

"We trust each other" is a reason to write one page, not a reason to write nothing. Send the terms as a summary of what was said: "To make sure I have it right". Hardly anybody minds.

## Report

Give a table with clause, risk in one sentence, proposed wording and rank, the list of missing terms, questions for a lawyer, and the draft message to the client. Say clearly that you are not a lawyer. Do not sign, accept or send anything, and do not upload a confidential contract to an outside service without the user's permission.
