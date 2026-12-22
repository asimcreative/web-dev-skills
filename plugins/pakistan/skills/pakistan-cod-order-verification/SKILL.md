---
name: pakistan-cod-order-verification
description: Cuts fake and refused cash on delivery orders in Pakistan with cheap checks first, then OTP, WhatsApp or call confirmation, and fair blocking rules. Use when parcels come back refused, when return-to-origin costs eat the margin, when fake orders with 0300 0000000 arrive, or when a shop wants a blocked customer list or COD limits on any platform. For WooCommerce hooks and statuses use woocommerce-cod-workflow.
license: MIT
---

# Pakistan COD order verification

Shops react to a bad week by adding an OTP to every order. That costs sales and money, and misses the real cause: most refusals come from real people who changed their mind, not from fakes.

## 1. Measure before changing anything

Get 60 to 90 days of COD orders and the courier's return report. Join them on the tracking number.

```sql
SELECT return_reason,
       COUNT(*) AS parcels,
       ROUND(AVG(DATEDIFF(shipped_at, created_at)), 1) AS days_to_ship,
       SUM(previous_orders = 0) AS first_time_buyers
FROM cod_orders
WHERE created_at >= CURRENT_DATE - INTERVAL 90 DAY AND status = 'returned'
GROUP BY return_reason
ORDER BY parcels DESC;
```

Work out the cost of one refusal with the user's own numbers: forward charge + return charge + packing + staff time + damaged stock. Every measure below must cost less than it saves.

Then read 20 returned orders by hand. Slow dispatch, wrong size, a surprise delivery fee and "rider never called" are shop or courier problems. No verification fixes them.

## 2. Layers, cheapest first

| Layer | Costs | Stops | Does not stop |
| --- | --- | --- | --- |
| Phone format, filler numbers, address length | Nothing | Typing errors, jokes | Real people who refuse |
| COD minimum and maximum, lower maximum for first orders | Some sales | Expensive pranks | Small refusals |
| Earlier refusals on the same normalised phone | Nothing | Repeat refusers | First-timers |
| OTP | One message | Wrong or stolen numbers | Changed minds |
| WhatsApp or call confirmation | Staff time | Changed minds, wrong address | Very little |
| Part payment in advance | Some sales | Nearly all casual orders | Nothing much |

An OTP proves the buyer holds the phone. It does not prove they will accept the parcel. If refusals are mostly "changed mind", start with confirmation and faster dispatch.

## 3. Decide per order

Add points, keep the reasons, and map the total to one action. These numbers are a starting guess, to be tuned in step 6:

| Signal | Points |
| --- | --- |
| Phone on the blocked list | 100 |
| Each earlier refusal from this phone (maximum 90) | 30 |
| First order and above the shop's high value limit | 25 |
| Filler or foreign phone on a local order | 40 |
| Second order from the same phone within 24 hours | 15 |
| Address under 3 words, or no letters | 15 |
| Three or more delivered orders and no refusals | -20 |

| Total | Action |
| --- | --- |
| 0 to 19 | Ship |
| 20 to 49 | OTP |
| 50 to 79 | Hold until confirmed by call or WhatsApp |
| 80 and more | No COD. Offer card, wallet or bank transfer |

Do not score by city, name, language or gender. It is unfair, and it hides the real signal. Do not use the IP address alone either: mobile networks put many customers behind one address.

## 4. Confirmation that people answer

Send it within an hour of the order, while they remember it. One question, one clear reply.

```text
Assalam o Alaikum Ayesha, Example Store se. Aap ka order #1042:
Lawn suit (M) x 1, total Rs 4,350, cash on delivery.
Address: House 12, Street 4, Gulshan-e-Iqbal Block 5, Karachi.
Order confirm karne ke liye YES likhein, cancel ke liye NO.
```

- Agree the timetable with the user, for example: second message after some hours, one call the next working day, then cancel with a message. Do not hold an order for days.
- Confirm the address, size and total. "Haan ji" to an incomplete address still comes back.
- Save who confirmed, how, and when. Without it you cannot tell whether confirmation helps.
- An order moves only from `awaiting_confirmation`. A late "YES" to a cancelled order needs a person.
- If the OTP or message provider is down, send the order to manual confirmation. Do not block buyers, and do not wave risky orders through.
- Reserve stock on hold if the item sells fast, or you will confirm an order you cannot ship.

## 5. A fair blocked list

- Key it on the normalised phone. Names and addresses match the wrong people.
- Store reason, date, order number and staff name. "Refused order 1042 on 3 March" is a fact. "Fraud" is an accusation.
- It removes COD only. The person can still pay in advance.
- Give entries an end date. Operators reissue numbers to new people.
- Do not import or share lists between shops. It is personal data, errors spread, and nobody can correct them.
- Show customers a neutral line: "Cash on delivery is not available for this order." Never show the score.

## 6. Prove it worked

Refusals change with season, sales and courier. Compare like with like:

1. Log score, action and final result for every order, also those that passed.
2. Let a small random share of middle-score orders ship without the new step, if the user agrees. That group is your comparison.
3. After a month compare delivered orders and profit, not only the refusal rate. Blocking half the buyers also lowers refusals.
4. Look at refused orders with a low score and delivered ones with a high score. Change one weight at a time.

Report the abandoned share at the OTP step as well. That is lost sales the shop never sees.

## Report

Give the refusal rate and cost before, the top reasons in the shop's own data, the layers added and why, the weights, what happens when a provider fails, and the date to review. Ask before you message or call customers, cancel orders, block a phone, or charge an advance.
