---
name: shopify-app-scaffold
description: Starts an embedded Shopify app from the current official template with sessions, expiring tokens, billing, webhooks and tenant isolation decided before the first feature. Use when creating a new Shopify app, running shopify app init, choosing public or custom distribution, or fixing "The table main.Session does not exist", a login loop inside the admin iframe, or an app that forgets its shops after a deploy.
license: MIT
---

# Shopify app scaffold

The template runs in ten minutes and hides the four decisions that are costly to change later: distribution, scopes, session storage and billing. Settle those first, then write features. Shopify's app platform changed a lot during 2026, so check any remembered setup against the current docs.

## 1. Decide before `init`

| Question | Why it cannot wait |
| --- | --- |
| Who installs it: one merchant, one organization, or anyone? | Distribution cannot be switched later. App Store distribution brings review, GraphQL-only access and privacy webhooks. |
| Does it need a server at all? | Theme extensions, checkout UI and Functions can ship in an extension-only app with nothing to host. |
| Which data does it read? | Names, emails, phones and addresses are protected customer data and need a separate access request. Orders older than the default window need `read_all_orders`. |
| How does it charge? | A public app must bill through Shopify. Card payments taken elsewhere fail review. |
| Where will it run? | The template's SQLite file works on one server with a persistent disk only. |

Custom apps are no longer created inside a store's admin. Use the Dev Dashboard or the CLI.

## 2. Create it

```bash
node --version            # check the template's "engines" field for the supported range
npm install -g @shopify/cli@latest
shopify app init          # choose "Build a React Router app"
cd my-app && npm run setup && shopify app dev
```

The React Router template replaced the Remix one. For an old Remix app, plan a migration instead of copying code between them.

Create two apps from the start: `shopify app config link` once for development and once for production, which gives two TOML files. Switch with `shopify app config use`. One shared app means that `shopify app dev` changes URLs and webhooks for live merchants.

## 3. Read what the template set up

Open `shopify.server.ts` and `shopify.app.toml` and confirm each line instead of trusting it:

- `apiVersion` in the code and `[webhooks] api_version` in the TOML are the same stable version. A release candidate is not for production.
- `future.expiringOfflineAccessTokens` is `true`. Offline tokens then last one hour and refresh with a rotating token that lasts 90 days. Non-expiring tokens are refused for new apps.
- `distribution` matches the decision in step 1.
- `scopes` is the smallest list that works. The template asks for `write_products` only for its demo. Put rarely needed ones in `optional_scopes` and ask for them at the moment of use.
- The three privacy topics are commented out. Uncomment and handle them before review.

## 4. Sessions and tenants

- Move the session table to MySQL or PostgreSQL before a second server instance exists. SQLite on a platform that rebuilds the disk logs every shop out on each deploy.
- Keep `refreshToken` and its expiry column. A custom session store that drops them works for one hour and then fails.
- Refresh in one place. Two workers that refresh the same shop at the same moment invalidate each other's token. Use the library's client, or take a per-shop lock.
- Take the shop from the verified session, never from a `?shop=` parameter or a form field. Every query on your own tables carries it:

```ts
export const loader = async ({ request, params }: LoaderFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const rule = await db.rule.findFirst({
    where: { id: params.id, shop: session.shop },
  });
  if (!rule) throw new Response("Not found", { status: 404 });
  return { rule };
};
```

- Background jobs have no request. Use `unauthenticated.admin(shop)` with a shop name taken from your own database.
- On `app/uninstalled`, delete the session and stop jobs, but keep the shop's settings until `shop/redact` arrives. Many merchants reinstall within a day.

## 5. Billing skeleton now, prices later

- New public apps use Shopify App Pricing by default: plans live in the Partner Dashboard and Shopify hosts the plan page. The Billing API (`appSubscriptionCreate`) is the older manual route and is still needed for one-time charges.
- Write one server function, `getPlan(shop)`, and check it in every paid route. A check only in the interface is not a limit.
- Handle four states from the first day: no plan, trial, active, and cancelled or frozen. Declining a charge must lead back to the plan page, and a reinstall must ask again.
- Test charges only on development stores.

## 6. Traps in embedded apps

- **Plain `<a>` tags and the router's `redirect` lose the session.** Use the router's `Link` and the `redirect` returned by `authenticate.admin(request)`.
- **The table `main.Session` does not exist** means that `npm run setup` never ran in that environment. Run migrations in the release step.
- **"nbf claim timestamp check failed"** is a wrong clock on the machine, not a wrong key.
- **TOML edits do nothing in production until `shopify app deploy`.** Deploying the web server does not publish them.
- **Third-party cookies are blocked.** Test in a private window before saying it works.
- **Old library versions had token validation fixes in 2026.** Install the latest patch of every `@shopify/` package and read the App Security Hub on shopify.dev.
- **IP allowlist and network access declarations are deadlines, not options.** Check which apply to this app type now, because deploys can be refused without them.

## 7. Prove the base works

1. Install on a development store, open the app, reload it, and open it in a private window.
2. Uninstall and reinstall. The app must open without an error or an old token.
3. Install on a second store and request the first store's record ID there. The answer must be 404.
4. Wait more than one hour, or shorten the stored expiry, and run a background job. It must refresh the token by itself.
5. Restart the server and check that no shop has to log in again.

## Report

Give the user the distribution and billing choices with their reasons, the scopes and what each one is for, where sessions live, the results of the five checks, and the deadlines that affect this app. List what is still missing for review.

Ask before running `shopify app deploy` on the production app, adding a scope that existing merchants must approve again, or creating a real charge.
