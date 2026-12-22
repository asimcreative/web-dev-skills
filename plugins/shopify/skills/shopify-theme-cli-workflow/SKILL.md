---
name: shopify-theme-cli-workflow
description: Sets up a safe Shopify theme workflow with Shopify CLI, Git, preview themes and CI deploys that does not overwrite merchant edits. Use when running shopify theme dev, pull or push, connecting a theme to GitHub, deploying from CI, sharing a preview, or when a push deleted files, a theme editor change was lost, or CI stops with "Authorization is required to continue".
license: MIT
---

# Shopify theme CLI workflow

Two groups write to the same theme: developers through files, and merchants through the theme editor. Every painful theme accident is one of them overwriting the other.

## 1. Learn the facts first

```bash
shopify version
shopify theme list --store example.myshopify.com
```

- CLI 5 needs Node 22.12 or later. Read the release notes if a command differs from the ones here.
- Which theme is live, and who edits it in the admin?
- Is a theme already connected to GitHub? Then changes to that theme in Shopify also become commits in the repository. Do not use both ways for one theme.
- Is there a build step? The GitHub connection needs a branch with the theme folders at its root, so built files need their own branch.

## 2. Choose one way to deploy

| Situation | Use |
|---|---|
| Small team, no build step, merchant edits often | GitHub connection. Admin edits come back as commits |
| Build step, tests, or approvals | CI with `theme push` to an unpublished theme, then publish by hand |
| One developer, small change | CLI from the computer, to an unpublished copy |

Do not work in the code editor of the live theme. It has no review, and on a connected theme it gives no warning about a conflict.

## 3. Daily loop

```bash
shopify theme pull --theme LIVE_ID --only "templates/*.json" --only "sections/*.json" --only "config/settings_data.json"
git add -A && git commit -m "Sync editor changes"
git switch -c feature/size-guide
shopify theme dev --store example.myshopify.com
```

- Pull the JSON files first. They hold the merchant's content, and old copies overwrite it on push.
- `theme dev` uploads to a hidden development theme. It is deleted after 7 days without activity, and also by `shopify auth logout`. Do not send it to a client.
- Checkout cannot be previewed on the local address.
- `--theme-editor-sync` brings editor changes from the development theme to your files. Without it, they are lost.

For review, make a named theme, which stays:

```bash
shopify theme push --unpublished --theme "Size guide review" --strict --json
```

`--strict` runs Theme Check first and stops on errors.

## 4. Know what push deletes

`shopify theme push` makes the remote theme match the local folder. Files that exist only on the remote are deleted, including templates that the merchant created.

- Use `--nodelete` when you are not certain.
- Keep editor-owned files out of code deploys:

```text
# .shopifyignore
config/settings_data.json
templates/*.json
sections/*.json
```

With this file, a new JSON template also stays behind, and that is the usual reason for "my new template is not on the store". Push such a file once, with the matching ignore line removed for that push. Write this in the README.

## 5. Named stores

```toml
[environments.staging]
store = "example-staging.myshopify.com"
theme = "123456789"

[environments.production]
store = "example.myshopify.com"
theme = "987654321"
ignore = ["config/settings_data.json", "templates/*.json", "sections/*.json"]
```

Save it as `shopify.theme.toml` and call `shopify theme push -e staging`. Point `production` at an unpublished release theme, not at the live one. Never put a password or a live-theme permission in this file.

## 6. Deploy from CI

Create a Theme Access password for the store, save it as a CI secret, and pass it in the environment. Use the current major version of each action:

```yaml
jobs:
  deploy:
    runs-on: ubuntu-latest
    timeout-minutes: 15
    concurrency: theme-release
    env:
      SHOPIFY_CLI_THEME_TOKEN: ${{ secrets.SHOPIFY_CLI_THEME_TOKEN }}
      SHOPIFY_FLAG_STORE: ${{ vars.SHOPIFY_STORE }}
      SHOPIFY_FLAG_NO_INPUT: "1"
    steps:
      - uses: actions/checkout@v7
      - uses: actions/setup-node@v7
        with:
          node-version: 22
      - run: npm ci
      - run: npx shopify theme check --fail-level error
      - run: npx shopify theme push --theme "$RELEASE_THEME_ID" --nodelete --json
        env:
          RELEASE_THEME_ID: ${{ vars.RELEASE_THEME_ID }}
```

- Add `@shopify/cli` as a dev dependency, so the version is locked.
- `Authorization is required to continue, but the current environment does not support interactive prompts` means the token is missing or empty. Pull requests from forks do not receive secrets, so skip the deploy job there.
- A push to the live theme needs `--allow-live`. Leave it out, so a wrong ID fails instead of changing the shop.

## 7. Publish and go back

1. Pull the live JSON files again just before release, and bring them to the release theme.
2. Test the release theme by its preview link.
3. Note the ID of the current live theme and keep that theme in the library.
4. After approval: `shopify theme publish --theme RELEASE_ID`.
5. To go back, publish the old theme ID. Edits made since the release exist only in the newer theme, so copy them over.

If a merchant's edit is already lost, look in this order: the previous theme in the library, "Update from Shopify" commits, a pulled copy, and only then rebuild by hand.

## Report

State the deploy way chosen, theme IDs and their roles, which files are ignored and why, how to release, and how to go back. Never print a token. Pushing to the live theme, publishing, deleting themes and connecting a repository all need the user's approval.
