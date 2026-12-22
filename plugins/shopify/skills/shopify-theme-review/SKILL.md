---
name: shopify-theme-review
description: Reviews a Shopify theme change before it goes live and separates problems that stop a sale from style remarks. Use when asked to review a theme pull request, a freelancer's or agency's theme work, an edited section or snippet, or to answer "is this theme safe to publish" before a launch or a sale. Covers saved merchant settings, cart and checkout paths, escaping, accessibility, speed and rollback.
license: MIT
---

# Shopify theme review

A theme change can pass every code check and still lose orders, because the risk is in saved settings, sold-out products and app code that the diff does not show. Review the store's behaviour as well as the lines.

## 1. Get the real difference

A pull request shows the code. The live theme may hold edits made in the admin since then.

```bash
shopify theme list
shopify theme pull --theme LIVE_ID --path ./live
shopify theme pull --theme CANDIDATE_ID --path ./candidate
diff -rq ./live ./candidate
```

Files that differ and are not in the pull request are either merchant edits or unreported changes. Ask about each one. Publishing the candidate would undo a merchant's edit from last week.

Read the diff in this order, because the first ones can hurt most:

1. `config/settings_data.json`, `templates/*.json`, section group JSON
2. `layout/theme.liquid`
3. Product, cart and header code
4. New JavaScript and app snippets
5. Everything else

## 2. Run the machine checks

```bash
shopify theme check --path ./candidate --fail-level error
```

Compare the count with the same command on `./live`. Old errors are not the author's fault. New ones are. Also search the diff for `theme-check-disable`.

## 3. Read for problems that stop a sale

| Look for | Why it matters |
|---|---|
| Product form without the `form` tag, a missing `name="id"` input, or a disabled button that never comes back | No add to cart |
| Code that expects a selected variant | `product.selected_variant` is `nil` for a combination that does not exist |
| Hardcoded `/cart`, `/search`, `/products/` | Sends buyers to the wrong language or market |
| `fetch` without a check of `response.ok` | Cart errors (422) look like success |
| Prices built in JavaScript with a fixed currency sign | Wrong price display in other markets |
| Removed `{{ content_for_header }}`, app block support or `{% form %}` fields | Breaks analytics, apps, or customer login |
| Changed setting `id`, block type, or section file name | The merchant's saved content disappears |
| Checkout button blocked by JavaScript until a terms box is ticked | Express buttons and direct links skip it. A checkout rule belongs in a validation function |

## 4. Read for safety

- Text from people needs `| escape`: search terms, customer names, line item properties, cart notes, `text` and `textarea` settings, product titles in attributes.
- Data for scripts goes through the `json` filter, with no quotes around it: `const title = {{ product.title | json }};`.
- No secret in the theme. Admin API tokens, app secrets and webhook secrets in Liquid or JavaScript are public. If you find one, it must be revoked, not only deleted, because it stays in the Git history and in old themes.
- `innerHTML` with text from the URL, the cart or an app response is script injection. Use `textContent`.
- Draft products, inventory numbers and customer tags printed in the source are leaks, even when CSS hides them.
- Scripts from unknown domains: ask who controls each one.

## 5. Read for merchants and visitors

- New settings have labels and defaults, and the section still looks right when they are empty.
- New text is in the locale files for every language of the store.
- Every control works with the keyboard, has a visible focus style and a name. Dialogs return focus on close.
- Images use `image_tag` with `sizes` and `alt`. Nothing above the fold is lazy.
- No loop inside a loop over products or variants.
- CSS is scoped. A bare `h2 { }` in a section file changes the whole store.

## 6. Test the money path

On the candidate's preview link, on a phone and a computer:

1. Product with one variant, with many variants, with a sold-out variant, and with a combination that does not exist.
2. Add to cart, change quantity, ask for more than the stock, remove, apply a discount code, go to checkout.
3. Collection with filters and page 2. Search with no result. An empty cart.
4. Each active language and one other market.
5. Customer login, contact form, and newsletter form.
6. The pages where apps work: reviews, bundles, subscriptions, wishlist.
7. The browser console, with no new errors.

Place a test order only on a store with a test payment provider, or with the owner's agreement.

## 7. Write findings that can be acted on

Sort by effect, not by file:

- **Blocks publishing:** lost sales, lost content, security, broken login.
- **Fix soon:** wrong in one language, slow, not accessible.
- **Suggestion:** naming, duplication, style.

Each finding needs the file and line, how to see it, what the buyer or merchant loses, and a proposed fix. Do not report a guess as a fact. If the author followed the conventions of the base theme, do not ask for a different taste.

## Report

Start with one line: ready, ready after the listed fixes, or not ready. Then the findings, what was tested and on which theme ID, what was not tested, and the way back: the ID of the current live theme, which must stay in the library. The review ends there. Publishing is the user's decision.
