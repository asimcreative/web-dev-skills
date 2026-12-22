---
name: freelance-status-update
description: Writes short client updates from real work (commits, tickets, notes) with status, what the client can see, what is needed and any bad news early. Use for a weekly or daily update, when a client keeps asking "any news?", when a deadline will slip, when an outage must be explained, or when a developer's notes are too technical for the client. For price changes use freelance-change-request.
license: MIT
---

# Freelance status update

Clients do not read updates to learn what you did. They want to know three things: is it on time, do I need to do something, and what does it look like. Put these first.

## 1. Collect facts, not feelings

```bash
git log --since="7 days ago" --no-merges --format="%ad %s" --date=short
git log --since="7 days ago" --name-only --format="" | sort | uniq -c | sort -rn | head -20
```

Also read tickets, deploy notes, last week's update and open questions. Compare with the plan:

- What was promised for this week, and is it really finished? "Finished" means that the client can use it on staging.
- What has been waiting for the client, and since when?
- What did you learn that changes date, price or risk?

Do not write "almost done" or "90 percent". Write what works and what does not: "Ordering works. Refunds are missing."

Never claim work that is not in the evidence. If the week was thin, say so and give the reason.

## 2. The format

Under 150 words. The subject carries the status, since some people read nothing else.

```text
Subject: Shop project, week 3: on track, one answer needed by Wednesday

Status: on track for 16 May.

You can try now: ordering with a test card on staging
(link, login in our shared password folder).

Needed from you: shipping prices for Quetta and Gilgit, by Wednesday 8 May.
Without them the checkout for these cities stays closed at launch.

Done: checkout, order emails, product import (412 of 415 products).
Next: refunds, then the speed check.

To know: three products have no price in your file, list attached.
```

| Status word | Meaning |
| --- | --- |
| On track | Date and price stay as agreed |
| At risk | Date holds only if something named happens |
| Late | The date will not hold. New date below |

Define them once and use them honestly. A project which is "on track" for five weeks and then late by three has lost the client's trust for good.

## 3. Translate

| Developer note | Client text |
| --- | --- |
| Refactored order service, added queue | Order emails no longer slow down the checkout |
| Fixed N+1 on the product list | The product page opens in 1 second instead of 4 (measured on staging) |
| Upgraded packages | Security updates installed. Nothing changes for you to see |
| Wrote tests | Price calculation is now checked automatically with every change |
| Blocked by API | The courier has not sent the test login. I asked on 3 and 6 May |

Give a number only if it was measured, and say where. Leave out ticket numbers, file names and library names, unless the client is technical.

## 4. One need, one person, one date

Put requests on their own line. "Please send content" is ignored. "Emma, please send the 'About us' text by Friday. After that I use the text of the old site" works, because it says what happens otherwise.

Remind once in the update. For something urgent, write a separate message. A question at the end of a long update is lost.

## 5. Bad news

Send it when you know it, not on update day. Four parts, no drama:

```text
Subject: Shop project: launch moves to 20 May

The launch will not be on 16 May. The new date is Monday 20 May.

Why: the payment provider rejects test payments since yesterday. They confirmed
the fault and gave no time for a solution.
What it means: all else is ready. No extra cost for you.
What I do: I build the second payment method now, so that you can open with that
if the provider needs longer. I write again tomorrow at 17:00 your time.
Your decision: wait for cards, or open on 16 May with bank transfer only?
```

- Say what happened before why. Do not hide it in paragraph three.
- If it was your fault, use "I": "I tested with the wrong file". One sentence, then the solution. Do not write an essay about regret, and do not blame a colleague.
- Give a date you can keep. A second delay costs far more than one honest longer one.
- If the reason involves personal data or a break-in, stop. This is an incident with legal duties and not a status mail. Tell the user at once.

During an outage: first message within minutes ("The shop is down since 14:05. I am working on it. Next message at 14:45"), then keep each promised time, even when there is nothing new. After it: cause, effect, what prevents it, in five lines.

## 6. Rhythm

- Same day, same time, same channel. Weekly is usual. In launch week, daily.
- Send it also when nothing happened: "No progress this week, I wait for the texts. Work continues on Tuesday."
- Put a review link or a 60-second screen recording into each second update. Seeing calms people more than reading.
- When a client asks "any update?", the update came too late or was unclear. Answer at once, and shorten the interval.
- Decisions made in a call go into the next update as one line: "Decided on Tuesday: no guest checkout."

If nobody reads them, ask: "Is this useful in this form? What do you want to see first?"

## 7. Check before sending

- [ ] The first two lines answer: on time? what do I need to do?
- [ ] Links work for a person who is not logged in as you
- [ ] No passwords, customer data or internal notes, also not in the screenshots
- [ ] Times are in the client's time zone, dates with the month as a word (5/6 means two different days)
- [ ] The names of other clients do not appear
- [ ] Nothing is called done which is not

## Report

Return the update ready to send, the evidence used for each "done", differences to last week's plan which the user should know, and anything left out on purpose, such as an internal risk. The user sends it. Point out where you had to guess, and do not soften a delay without saying so to the user.
