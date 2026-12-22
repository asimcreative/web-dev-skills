---
name: woocommerce-subscriptions-choice
description: Helps choose how to sell recurring products in WooCommerce (a subscriptions extension, the payment provider's own billing, manual renewal invoices, or a custom build), with the risks and a build and test plan. Use when a store wants memberships, boxes, retainers or monthly plans, asks whether to build subscriptions itself, or has renewals that charge twice, fail silently or run from a staging copy. Not for one-off payment gateway work, which is woocommerce-payment-gateway.
license: MIT
---

# WooCommerce subscriptions: choose and plan

Recurring billing looks like "charge again next month". The hard parts are stored payment methods, failed renewals and retries, price changes, cancellations, taxes on each renewal, and staging copies that bill real customers. Building that from scratch is rarely the right answer.

## 1. Learn the facts first

- What is sold: physical boxes, digital access, a service retainer, donations?
- Billing rules: fixed or flexible period, free trial, sign-up fee, proration on upgrade, pause, minimum term.
- Payment methods customers will use, and whether those providers support **automatic** recurring charges in the store's country. In many markets local wallets and bank transfers support only one-off payments.
- Expected number of subscribers and renewals per day.
- Legal rules for automatic renewal in the customers' countries: notice before charging, easy cancellation. Ask the owner to confirm them with a lawyer.

## 2. The options

| Option | Fits when | Watch out for |
| --- | --- | --- |
| A maintained subscriptions extension | Products with renewals, customer self-service, store emails | Licence cost; each gateway must support its features |
| Provider-hosted billing (the provider's own subscription product) | Simple plans, card payments, provider handles retries and card updates | Data in two places; WooCommerce orders must be created from provider events |
| Manual renewal invoices | Local payment methods without tokens, B2B, small numbers | Customers forget; needs reminders and a dunning process |
| Custom build | Very unusual rules that no option covers | Months of work and lasting risk around money; justify it in writing |

Check current prices and features on the vendors' own pages, and confirm gateway support in the extension's gateway list, not in a gateway's marketing text.

## 3. Gateway support decides the result

For each gateway the store will use, find out whether it supports: automatic renewal, changing the amount, changing the date, cancelling, suspending and reactivating, customers changing their card, and several subscriptions in one checkout. A gateway without automatic renewal support turns every renewal into a manual one: an invoice the customer must pay. With the common subscriptions extension, a subscription started with such a gateway stays manual even if the gateway adds support later.

## 4. Risks to plan for

- **Staging copies.** A copy of the live database contains subscriptions and payment tokens. Subscription extensions usually detect a changed site URL and switch to manual renewals, but a copy on the same URL, or a migration done the wrong way, can charge customers twice. Disable gateways and scheduled actions on every copy, and follow the extension's documented steps when moving domains.
- **Failed renewals.** Decide the retry schedule, emails to the customer, and when access stops.
- **Price changes** for existing subscribers need notice, and sometimes consent.
- **Taxes** are recalculated on each renewal from the current rates and address.
- **Stock** for boxes is reduced at each renewal order; plan for items running out.
- **Reports**: renewals are separate orders. Monthly recurring revenue needs its own report.

## 5. Build and test plan

1. Choose the option with the owner, in writing, with the reasons from the tables above.
2. On staging with sandbox gateways: create a plan with trial and sign-up fee, subscribe, renew early through the extension's tools or by moving the next payment date, fail a renewal with a test card, recover it, change the card, cancel, and reactivate.
3. Check every customer email and the order created by each renewal.
4. Check that scheduled actions run on time with real cron.
5. Launch with a small group or a single product first, and watch the first real renewal cycle closely.

## Report

Give the recommended option with reasons, the gateway support table, the legal and tax questions for the owner, the staging safety steps and the test results. Buying licences, enabling live recurring charges and migrating existing subscribers need the user's approval.
