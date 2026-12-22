---
name: shopify-dawn-customize
description: Customizes a Shopify base theme such as Dawn or Horizon so that it can still take upstream updates, using separate files, small marked edits and a three-way merge. Use when customizing Dawn, when a theme update would overwrite custom code, when moving to a newer Dawn version, or when nobody knows what was changed from the original theme.
license: MIT
---

# Customize a Shopify base theme

A base theme becomes very hard to update after a few months of direct edits. The way you make each change decides the price of every later update.

## 1. Learn what you have

```bash
grep -A6 '"theme_info"' config/settings_schema.json
git log --oneline -5
```

Then find how far it is from the original. Get the same version from the official repository and compare:

```bash
git clone --depth 1 --branch v16.2.0 https://github.com/Shopify/dawn.git ../dawn-base
diff -rq ../dawn-base . -x .git -x node_modules | sort > ../theme-changes.txt
```

Use the version from `theme_info`, not the one above. Sort the result into three lists: files only here (custom or from apps), files changed, and files removed. If the base is a paid theme, get a clean copy of the same version from its developer or from an untouched copy in the theme library.

If the theme is new, choose the base with care. Dawn is made of sections with section blocks. Horizon is built on nested theme blocks. Code for one does not drop into the other.

## 2. Pick the smallest kind of change

Go down this list and stop at the first one that works:

1. A theme setting, a colour scheme or a template change in the editor
2. An app block, or a "Custom Liquid" section for a one-time piece
3. A new alternate template
4. A new section, block or snippet with your own prefix
5. A new CSS file loaded after the base
6. A one-line hook inside a base file that renders your snippet
7. Edits inside a base file

Items 1 to 4 do not touch base code. Item 5 needs one line in the layout. Items 6 and 7 can conflict with each update, so keep them few and marked.

## 3. Keep custom code separate

- Prefix every file: `sections/acme-size-guide.liquid`, `snippets/acme-badge.liquid`, `assets/acme-theme.css`. No base theme release will add these names.
- Do not copy `main-product.liquid` to `main-product-custom.liquid` just to add one line. A copy never conflicts, but it also never receives a fix. Copy a file only when most of it will be different.
- Put new translations in their own top-level key, such as `acme.size_guide.title`, in each locale file.
- Add new theme settings as one own group at the end of `settings_schema.json`.
- Change CSS through the base theme's variables first. Fighting its selectors breaks on the next release.
- Extend scripts from outside: listen to the theme's events, or define a new custom element. Do not patch `global.js`.

When a base file must change, add one hook and mark it:

```liquid
{%- comment -%} acme:start badge {%- endcomment -%}
{% render 'acme-badge', product: card_product %}
{%- comment -%} acme:end badge {%- endcomment -%}
```

Now `grep -rn "acme:start"` gives the full list of edits. Do not reformat a base file. A formatter turns one changed line into hundreds of conflicts.

## 4. Set up the repository for updates

For a new project, start from the upstream history:

```bash
git clone https://github.com/Shopify/dawn.git acme-theme
cd acme-theme
git remote rename origin upstream
git switch -c main-store v16.2.0
```

For an existing theme without that history, make the base known once. In the repository, create a `base` branch whose first commit is the clean files of your current version, then a store branch from it with your theme files as the second commit. Later, commit the clean files of the new version on `base` and merge `base` into the store branch. Git then compares three versions, not two.

Dawn publishes release tags. If your base theme does not, use the commit where `theme_version` changed.

## 5. Do the update

1. Read `release-notes.md` from your version to the new one. Note files that were removed, renamed or replaced.
2. Decide if the update is worth it. A fix you need, or a feature Shopify now requires, is a good reason. A higher number is not.
3. Merge on a branch:

```bash
git fetch upstream --tags
git switch -c update-base
git merge NEW_TAG
```

4. Solve conflicts by group:

| File | Rule |
|---|---|
| Base code with marked hooks | Take upstream, then add the hook again |
| Base code edited without marks | Find out what the edit did, then turn it into a hook |
| `config/settings_schema.json`, `locales/*` | Keep both sides |
| `config/settings_data.json`, `templates/*.json`, section groups | Keep the store's version. It is content |

5. Check the JSON files you kept: each `type` and setting name must still exist in the new code. `shopify theme check` reports missing sections and blocks (`JSONMissingSection`, `JSONMissingBlock`), and recent versions flag unknown setting keys in `templates/*.json` (`ValidSettingsKey`). It does not cover `config/settings_data.json` or section group files, and it cannot tell that a renamed setting silently fell back to its default, so compare those values by hand.
6. Push to a new unpublished theme. Never update the live theme in place.

Across several major versions, merge one major version at a time. Small steps show which release broke a feature.

The admin may also offer an update for a theme from the Theme Store. Read the current help page about which edits it carries over, and do not assume that code edits are included.

## 6. Prove it

Compare old and new themes side by side: home, product, collection, cart drawer, search, and customer pages, on a phone and a computer. Test each marked hook and each app block. App embeds are saved per theme, so check that they are on in the new one. Compare the console errors too.

## Report

Give the base name and version before and after, the list of custom files and marked edits, conflicts and how each was solved, what was removed upstream, and what was tested. Keep the old theme in the library as the way back. Publishing needs the user's approval.
