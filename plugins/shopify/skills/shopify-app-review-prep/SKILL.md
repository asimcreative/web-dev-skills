---
name: shopify-app-review-prep
description: Checks a Shopify app against App Store review rules and prepares the listing, test account, screencast and evidence before submission. Use when submitting an app for the first time, after a rejection about session tokens, install flow, billing on reinstall or unsupported claims in the listing, when protected customer data access is needed, or when a published app gets a compliance warning.
license: MIT
---

# Shopify app review prep

Reviewers install the app on a clean store, follow the instructions you wrote, and stop at the first thing that fails. Install, billing and the listing need as much care as the main feature. Test what they test.

## 1. Read the current rules first

Open the App Store requirements on shopify.dev and read them again for each submission. They changed many times in 2026. Copy the items that apply into a table with three columns: requirement, evidence, status. "Probably fine" is not evidence. A recording, a request log or a test result is.

## 2. Check the dated platform requirements

These block or remove apps whatever their quality:

| Requirement | Check |
| --- | --- |
| GraphQL Admin API only | Search code and logs for calls to `/admin/api/` that do not end in `graphql.json` |
| Expiring offline tokens | Stored sessions have an expiry and a refresh token; a job runs after more than an hour |
| IP allowlist | Outgoing addresses of all servers and workers are declared |
| Network access declaration | `[network_access]` in the TOML for theme extensions, app proxies, `write_themes` and similar |
| No script tags | Replaced by an app embed or a web pixel |
| Privacy webhooks | All three answer 200, and a wrong signature gets 401 |
| Library patches | Every `@shopify/` package is on its latest patch release |
| Supported API version | No call to a version that ends soon |

## 3. Walk the reviewer's path

Use a new development store and a private browser window, and record the screen:

1. Install from the Shopify link. The app must never ask for a `myshopify.com` address.
2. Authorization comes first, before any page of your own, and ends inside the embedded app.
3. Follow your own onboarding text without other knowledge. If it needs a theme change, a deep link opens the editor at the right place.
4. Approve a plan. Then decline one. Declining must return to a working page.
5. Upgrade and downgrade without contacting support.
6. Use the main feature with no data, with one record, and with a few hundred.
7. Uninstall, reinstall, and approve billing again.
8. Open every link in the app, the listing and the emails. Pages that return 404 or 500 are a listed reason for rejection.
9. Check the browser console and server log for errors during the whole run.

Repeat steps 1 to 6 on a phone-sized window.

## 4. Scopes and customer data

- For each scope write one sentence that names the feature using it. Remove a scope that has no sentence.
- Move scopes that serve one optional feature to optional scopes.
- `read_all_orders`, theme write access and similar scopes need a justification that a reviewer can verify in the interface.
- Customer and order data has two levels of access: general data, and separately each of name, address, email and phone. Request only the fields that the app shows or uses. The request can't be changed while a review is open, so finish it first.
- Prepare true answers on encryption, retention, staff access and backups. Do not claim a control that does not exist.

## 5. Rules that surprise developers

- Charges go through Shopify only. A link that takes payment elsewhere fails.
- No discount or reward in exchange for a review.
- Full-screen modals in the admin open only after a click. No advertising inside admin or checkout extensions.
- No countdown timers in checkout, and no added charge without clear consent.
- App URLs and the API contact email must not contain "Shopify" or a placeholder such as "example".
- App Bridge must load from Shopify's CDN as the first script on the page.
- Theme changes only through a theme app extension.

## 6. Listing

| Part | Rule |
| --- | --- |
| Name | Unique, the same as in the Dev Dashboard, with no Shopify marks |
| Text | Facts about what the app does. No "best", "first", guarantees, statistics or testimonials |
| Prices | In the pricing section only, never in images |
| Screenshots | Real interface, no browser frame, each one different, no personal data |
| Icon | 1200 x 1200 pixels, JPEG or PNG |
| Languages | Only those in which the whole interface works |

Remove customer names, emails and order numbers from every image. Use invented records.

## 7. Submission package

- **Test account:** credentials that work without a one-time code, two-factor step or single sign-on. Keep them alive after publishing, because later checks use them.
- **Instructions:** numbered steps from install to the main result, with the exact menu names and the expected result. Name anything that has to be set up first.
- **Screencast:** in English or with English subtitles, showing setup and the main feature on the current version.
- **Contacts:** an emergency developer contact that someone reads. Allow mail from Shopify through the spam filter.
- The automated checks on the submission page must all pass before you submit.

Avoid releases during the review. If a fix is urgent, retest the whole path in step 3.

Only one new app can be in review at a time, and repeated unresolved rounds bring a waiting period. A submission used "to see what they say" costs real time.

## 8. After a rejection

1. Copy each point word for word into the table from step 1.
2. Reproduce it on a clean store. Do not answer "works for us".
3. Search for the same fault elsewhere. Treat the listed cases as examples.
4. Fix, test again, and reply point by point with what changed and where to see it.
5. If a point seems wrong, quote the rule and ask one precise question.

After publishing, compliance messages have deadlines counted in days. Put them in a mailbox that is checked daily.

## Report

Give the requirement table with evidence, the open failures in order of risk, the scope list with reasons, and the recording from a clean store. Mark which answers need the owner, such as legal, privacy and pricing statements. The user submits the app and signs the data protection answers; never submit or answer on their behalf without clear approval.
