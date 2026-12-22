---
name: shopify-order-tagging-flow
description: Designs Shopify Flow workflows that tag, hold, route or cancel orders without loops, races or wrong matches. Use when orders must be tagged by product, country, risk, value or customer type, when a workflow does not run, tags the wrong orders, fails with "Data not found" or "GraphQL throttled", when fraud orders slip through before the hold, or when choosing between Flow, a setting and a custom app.
license: MIT
---

# Shopify order tagging with Flow

Flow is easy to click together and hard to see through later. Two workflows that react to the same order run side by side, a condition on an empty list can be true, and one wrong path loads every product in the store. Write the rules down before building.

## 1. Is Flow the right tool?

| Need | Better tool |
| --- | --- |
| Tag, hold, notify or call an outside service after an event | Flow |
| Archive orders, capture payment when shipped, choose the stock location | Order settings and order routing already do this |
| Block a checkout or limit what can be bought | A checkout or cart validation function. Flow runs after the order exists |
| Change thousands of past orders | A bulk operation or a scheduled Flow in small steps |
| Exact totals, money movement, or logic with many joins | An app with tests |

## 2. Write a rule table first

| # | When | If | Then | Not if | Owner |
| --- | --- | --- | --- | --- | --- |
| 1 | Order risk analyzed | Risk is high | Hold fulfilment, tag `risk-high`, email the team | Tag `risk-cleared` | Support lead |
| 2 | Order created | Any item has product tag `fragile` | Tag `pack-fragile` | Order is cancelled | Warehouse |

- Agree on tag names now: lowercase, one prefix per purpose (`risk-`, `pack-`, `route-`). Apps and staff search by the exact text, so a renamed tag breaks saved views without a warning.
- For each tag name who reads it and what removes it. A tag that nobody reads is not worth a workflow.
- Prefer a metafield when the value is data, such as a delivery date. Tags are for sorting and filtering.

## 3. Pick the trigger by when the data is ready

| Data | Trigger |
| --- | --- |
| Items, address, discount, customer | Order created |
| Fraud result | **Order risk analyzed**. The analysis takes time, so a risk check on Order created finds nothing. It covers Shopify's own analysis, not other fraud apps |
| Money received | Order paid. Bank transfer and cash on delivery orders are created unpaid |
| Something to ship | Fulfillment order ready to fulfill |
| Nothing happened for some time | Scheduled time plus **Get order data** |

The warehouse may pull an order within seconds. If a hold must win that race, set the store so that new orders do not go to fulfilment automatically, and release them in the workflow. Do not count on Flow being faster.

## 4. Conditions that do what they say

- Choose the short path to the data. `order / lineItems / product / tags` is this order. `order / publication / products / tags` is every product in the channel, and the run times out.
- For lists, decide between **At least one**, **All** and **None**. On an empty list "None" and "All" are true and "At least one" is false. Add a check that the list is not empty.
- Two facts about the **same** item ("vendor is X and quantity over 5") need **Add criteria for same item**. Two separate conditions also match an order in which one item has the vendor and another has the quantity.
- Text comparison ignores upper and lower case, so `VIP` equals `vip`.
- Avoid double negatives such as "none of the tags is not equal to". Turn the rule round.
- Branches are checked from top to bottom, and the first match wins. Put the special case above the general one.
- Guest orders and orders made by staff may have no customer. Check that the customer ID exists before a customer action, or the run fails with "Fields: id are required but are empty".

## 5. Stop loops and races

- An action can start another workflow. "Customer tags added" that adds a customer tag runs forever and uses up the store's API limit. Begin such workflows with a check for a marker tag.
- Workflows on the same trigger run in parallel, in no fixed order. When rule 2 depends on the tag from rule 1, put both into **one** workflow. At most 50 active workflows may share a trigger.
- Make each action safe to repeat. Adding a tag twice is harmless. Sending an email or calling an outside service twice is not, so check a tag first and set it straight after.
- Emails go before steps that can fail, or into a parallel branch.

## 6. Scheduled workflows

- **Get data** returns 100 items at most per run. Run it more often with a narrow filter, and tag handled orders so that the next run skips them.
- Always write the filter. A wrong filter can be ignored, and the workflow then works on everything.

```text
status:open AND fulfillment_status:unfulfilled AND created_at:<'{{ scheduledAt | date_minus: "2 days" }}' AND -tag:late-notified
```

- Actions need a single item, so put a **For each** around them. "Data not found" when saving means that a list was given where one item is expected.
- Build it first with **Log output** in place of the real action, run it, and read which orders it found.

## 7. Outside services

**Send HTTP request** is on Grow and higher plans. It has a 30 second limit and retries for up to a day, so the receiver must accept the same order twice without acting twice. Keep the token in Flow's secrets, not in the URL or the body. Send the order ID and let the receiver fetch the details, instead of sending names and addresses to every service.

## 8. Test and release

1. Test with sample events, then with real test orders on a development store: one match, one near miss, one without a customer, one with several items, one with a discount to zero.
2. On the live store, begin with only a tag as the action. After some days compare the tagged orders with the rule table by hand. Then switch on holds, emails or cancellations.
3. Turn on error notifications, or build a workflow on "Workflow error occurred". A failed run is silent otherwise.
4. Name each workflow by its rule number and result, for example `R1 hold high risk`, and describe its purpose in the notes. Export a copy after each change.
5. A run that stays "running" for hours is retrying. It gives up after 36 hours per section.

**Automatic cancellation deserves suspicion.** Risk scores are wrong sometimes, and a cancelled good order loses a customer. Hold and ask a person unless the user accepts that cost in writing.

## Report

Give the rule table, the workflow for each rule with its trigger, the test orders and results, the tags with their readers, the limits that could be reached at the current order volume, and how to switch each workflow off. Get approval before turning on anything that cancels, refunds, captures payment, holds live orders or writes to customers.
