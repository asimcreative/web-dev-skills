---
name: pakistan-card-gateway-choice
description: Compares payment gateways for a Pakistani business on eligibility, real cost, settlement, refunds, platform fit and integration risk, and ends with a written recommendation. Use when someone asks which gateway to use in Pakistan, whether Stripe or PayPal works there, how to take Visa or Mastercard on a Pakistani store, why card payments fail, or how to compare Safepay, PayFast, PayPro, bank gateways, JazzCash and Easypaisa.
license: MIT
---

# Pakistan card gateway choice

People compare the percentage on the website. The choice is usually decided earlier: by what documents the business has, and later: by how refunds and settlements work. Rates and features change, so this skill collects live answers and does not quote any.

## 1. Facts about the business

1. Legal form: sole proprietor, partnership, private company or no registration. NTN? Business bank account in the same name?
2. What is sold? Some categories are refused (ask each provider for its restricted list). Physical goods, services, digital goods or subscriptions?
3. Where are the buyers, and with which cards? Local debit, credit, PayPak, foreign cards, overseas Pakistanis.
4. Average order, orders per month, share of refunds.
5. Platform: WooCommerce, Shopify, Laravel, app. Who maintains the integration later?
6. Does it need saved cards, recurring charges, payment links, hold and capture, partial refunds, several sellers?
7. How do customers pay today? If most use cash on delivery and wallets, a card gateway alone will change little.

## 2. Rule out what cannot work

- **Stripe** did not list Pakistan among its supported business countries when this was written. Check stripe.com/global. Opening an account with a foreign company requires a real company abroad with its own tax and banking duties. That is a question for an accountant, not a workaround to set up over the weekend.
- **PayPal:** check on its own country pages whether an account in Pakistan can **receive** business payments. Do not use an account in another country under someone else's name. The balance can be frozen.
- **Shopify Payments** follows the same logic: check Shopify's country list, then the list of third-party providers for Pakistan in the store's own payment settings.
- A plugin on wordpress.org or in an app store does not mean the provider is active or the plugin is maintained. Look at the last update and open security reports.

For local providers, check the State Bank of Pakistan's published list of licensed payment system operators and providers. The names that shops usually compare are Safepay, PayFast (a Pakistani company, not the South African one with the same name), PayPro, bank gateways such as Bank Alfalah and HBL, and the wallets JazzCash and Easypaisa. Treat this as a list to call, not as a recommendation.

## 3. Ask every provider the same questions

Send this by email, so the answers are in writing:

```text
1. Which documents do you need for [legal form], and how long does approval take?
2. Setup fee, yearly fee, minimum monthly charge, integration fee?
3. Rate for: local debit, local credit, foreign card, wallet, bank transfer or Raast.
   Is sales tax added on top of your fee?
4. Foreign cards: accepted by default or on request? Extra rate? Which currency is charged?
5. Settlement: how many working days, to which banks, one amount per day or per transaction?
   Do you keep a reserve? For how long?
6. Refunds: by API or by email? Partial? Is your fee returned? How many days?
7. Chargebacks: fee, time to answer, who decides?
8. 3-D Secure on every card? What is the approval rate for shops like ours?
9. Sandbox, API document, webhooks: are webhooks signed, and are they repeated?
10. Is there a status inquiry API and a downloadable settlement report with order references?
11. Plugin for [platform and version]: who maintains it?
12. Saved cards and recurring payments: available today, or planned?
13. Transaction and monthly limits? What happens when we pass them?
14. Support: phone or ticket, and on weekends and Eid?
```

A provider that cannot answer 6, 9 and 10 before the contract will not answer them during an incident.

## 4. Compare the real cost

Use the business's own numbers, not the headline rate:

```text
monthly cost = (card sales x rate) + (per-transaction fee x orders)
             + tax on the fees + fixed fees / 12
             + (refunded orders x fee not returned)
             + hours per month to match settlements x hourly cost
```

Compare it with cash on delivery too: courier COD fee, returns and the days the money is away. A higher card rate can still be the cheaper sale.

## 5. Score the shortlist

| Criterion | Weight (example) | What earns full marks |
| --- | --- | --- |
| Accepts this business and these goods | Must have | Written yes |
| Cards the buyers hold | Must have | Tested, including one foreign card if needed |
| Signed webhooks and status inquiry | 25 | Both, documented |
| Refunds by API | 15 | Full and partial |
| Settlement speed and clear report | 20 | Order reference on each line |
| Real monthly cost | 20 | From step 4 |
| Maintained plugin or clear API | 10 | Updated recently, works with the current platform version |
| Support | 10 | A real person answered during the trial |

Agree the weights with the user before scoring, or the table only confirms a favourite.

## 6. Try before the full switch

1. Read the integration guide and build the sandbox flow for the first choice only.
2. Test: success, declined, closed 3-D Secure page, double click, late webhook, full and partial refund.
3. Go live for a small share of orders, or staff orders, with real cards from three different banks.
4. Wait for the first settlement and match it line by line. Do not remove the old method before this.
5. Keep a second method on the page. Bank outages are normal, and one gateway means no sales during one.

Keep the gateway behind one internal interface (`start`, `verify`, `refund`, `parseWebhook`), so the next change takes days and not weeks. Use the provider's hosted page or hosted fields. Card numbers must never pass through or be stored on the shop's server, because that pulls the whole server into PCI DSS scope.

## 7. Why card payments fail

Before blaming the gateway, split the failures by reason code and bank. Usual local reasons: online use is switched off on the card (the customer enables it in the bank app), the daily limit, an OTP that arrived late, and a foreign card that is not enabled for the merchant. A clear message and a second method on the failure page recover more sales than a new gateway.

## Report

Deliver a one-page recommendation: first choice, backup, reasons, written answers with dates, estimated monthly cost with the formula and inputs, open risks, and the next step. Mark everything you could not confirm. The user signs contracts and sends company documents. Do not submit an application, share documents or enable live payments yourself.
