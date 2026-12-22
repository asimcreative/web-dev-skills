---
name: freelance-case-study
description: Writes honest case studies from finished client work, with the problem, the developer's real part, what changed and proof, and with permission and confidentiality checked. Use when turning a project into portfolio content, when a case study reads like a feature list, when results are unknown or cannot be shared, when the client is under NDA, or when a draft claims more than the developer did.
license: MIT
---

# Freelance case study

Most case studies list tools and adjectives. Clients want to recognise their own problem and see that it was solved. The other common fault is a result that was invented or borrowed from the whole team.

## 1. Permission first

Read the contract for confidentiality and portfolio clauses, then ask the client in writing:

```text
Hi Emma, I would like to write a short case study about the order system for
my portfolio. May I name your company and show screenshots with sample data?
If you prefer, I can describe it without your name, as "a clothing shop in Lahore".
I will send you the text before it goes online.
```

Record the answer. Options in order of openness: name, logo and quote; name only; anonymous; not at all. An NDA means not at all unless the client says otherwise in writing.

Anonymous still needs care. "The biggest shoe chain in Faisalabad" names the client.

## 2. Gather facts, not memories

| Item | Source |
| --- | --- |
| The problem before | First messages, discovery notes, the client's words |
| Constraints | Budget range, deadline, old system, team |
| What the user did | Commits, invoices, their own notes. Separate from what others did |
| Decisions and why | Messages, notes, pull requests |
| Result | Numbers the client measured, or numbers the user measured with a stated method |
| Quote | Only real words from the client, with permission to publish |

Ask the user to fill gaps. Every claim must have a source. Mark open ones as `[need: ...]` in the draft.

## 3. Numbers: rules of honesty

- Use a number only with its source and period: "Orders typed by hand dropped from about 2 hours a day to 10 minutes, according to the shop's manager, in the first month."
- Before and after must be measured the same way. A speed test on staging before and on a fast laptop after proves nothing.
- Do not claim business results that other things caused. More sales in the Eid month after a new site is not proof.
- No number? Write what changed in work: "Staff no longer copy orders into the accounting system." That is a result.
- Team work: "I built the checkout and payment link. The design came from the client's agency." Never "we built" for a solo part, and never "I built" for a team.
- Never invent clients, quotes, ratings, numbers or logos, and do not present a demo or personal project as client work. Label it "personal project" or "demo".

## 4. Structure

Short enough to read on a phone in two minutes. 300 to 600 words.

```text
Title:    Order system for a clothing shop: from WhatsApp lists to one dashboard
          (the result in the title, not "Project X")
Summary:  Two sentences: who, problem, outcome.

The situation   2 to 4 sentences. What hurt, in the client's terms.
The goal        What had to be true at the end.
What I did      3 to 5 points, each a decision with its reason.
                "Kept WooCommerce instead of a new system, because staff knew it
                 and the budget was for one month."
Result          What changed, with source. One picture or short video.
What I'd do differently   One honest sentence. It builds trust.
Role and stack  Your role, time span, tools, in one line at the end.
Quote           If you have one, with name and role.
```

The decisions section is what separates an expert from a list of tasks. Keep it.

## 5. Images

- Use sample data. Blur or replace names, phones, addresses, emails, order numbers and prices that are private, also in browser tabs and bookmarks bars.
- Check the image file name and metadata.
- Show the result of a task, not an empty dashboard: a filled order list, a phone checkout.
- Live links break and sites change. Save a dated screenshot and write "as delivered in March 2026" if the current site differs.

## 6. Let the client read it

Send the draft with the images. Ask two questions: "Is anything wrong?" and "Is anything here that you do not want public?" Change what they ask. Their approval goes in the user's records.

## 7. Where to use it

- Portfolio site: the full version.
- Platform portfolio: shorter, first lines carry the result. Follow the platform's own field limits.
- Proposals: one link and one sentence that matches the job. Not every case study in every proposal.
- Keep the source facts, so the text can be updated later.

## 8. Review the draft

- [ ] Each claim has a source. Nothing borrowed from a team
- [ ] The first two sentences make sense to someone who never heard of the client
- [ ] No private data in text or images
- [ ] Permission recorded, client approved the text
- [ ] Demo or personal work is labelled as such
- [ ] Empty praise words such as "innovative" removed, facts in their place

## Report

Give the draft, the list of facts with sources, open `[need]` items, the permission status, and anything removed for confidentiality. Do not publish, and do not contact the client yourself. The user checks every claim and sends the draft to the client.
