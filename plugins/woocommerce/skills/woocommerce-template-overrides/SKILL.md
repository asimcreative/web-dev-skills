---
name: woocommerce-template-overrides
description: Reviews and repairs WooCommerce template overrides in a theme, decides when a hook should replace an override, and merges outdated copies after an update. Use when the system status report says "Your theme has outdated copies of some WooCommerce template files", when a page breaks or loses a feature after a WooCommerce update, or before copying a template into the theme. For block themes and the cart and checkout blocks, see woocommerce-checkout-blocks.
license: MIT
---

# WooCommerce template overrides

An override is a frozen copy of a core file. WooCommerce keeps changing the original, so every copy slowly falls behind: security escaping, new hooks and bug fixes never reach the store. The fix is fewer copies, not newer version numbers.

## 1. List what is overridden

WooCommerce > Status > System status shows the overrides and marks outdated ones. From the command line:

```bash
cd wp-content/themes/my-child
find woocommerce -name "*.php" | sort | while read -r f; do
  theme_v=$(grep -m1 -oE "@version +[0-9.]+" "$f" | awk '{print $2}')
  core_v=$(grep -m1 -oE "@version +[0-9.]+" "../../plugins/woocommerce/templates/${f#woocommerce/}" | awk '{print $2}')
  echo "$f theme=${theme_v:-none} core=${core_v:-missing}"
done
```

Read the output carefully:

- `theme` lower than `core`: outdated.
- `theme=none`: the file has no version line, so the status report cannot warn about it. Treat it as outdated.
- `core=missing`: the template was removed or renamed in core. The copy does nothing, or the theme loads it itself.
- Check the parent theme too, since a child theme may override only some of them.

## 2. Ask whether each copy is needed

| The override does | Replace with |
| --- | --- |
| Adds text or a block before or after something | An action hook in that template |
| Removes an element | `remove_action()` with the same priority as core |
| Changes a label or a price display | A filter (`woocommerce_get_price_html`, `gettext` for wording) |
| Changes markup for styling only | CSS on the existing classes |
| Restructures the whole layout | Keep the override, merge carefully |

Every override that becomes a hook stops needing work on future updates.

## 3. Merge an outdated copy

A three-way merge is the only safe method. You need three files:

1. **Base**: the core template at the version written in the override. Get it from the WooCommerce source on GitHub at that release tag, path `plugins/woocommerce/templates/`.
2. **Theirs**: the core template now.
3. **Ours**: the override.

```bash
git merge-file -p ours.php base.php theirs.php > merged.php
```

Conflicts show where the theme changed the same lines core changed. Keep the theme's intent and the core's new code, escaping and hooks. Then set the `@version` in the merged file to the current core version.

Raising the version number without merging hides the warning and keeps the old code. Check recent commits for that pattern when someone "already fixed" the warning.

## 4. Find what broke after an update

1. Turn the overrides off for one request on staging: `define( 'WC_TEMPLATE_DEBUG_MODE', true );` in `wp-config.php` makes WooCommerce ignore theme templates. If the problem goes away, an override is the cause.
2. Rename the theme's `woocommerce` folder files one at a time until the problem returns.
3. Compare that file with the current core version, as above.

Typical breakage: a form missing a new hidden field or nonce, a quantity input missing new attributes, an email template missing a new section, a cart template missing new hooks that plugins depend on.

## 5. Theme specifics

- A `woocommerce.php` file in the theme replaces the shop and product page templates, so `woocommerce/archive-product.php` overrides stop working.
- Block themes use block templates for shop pages. PHP overrides for those pages are ignored, and the Cart and Checkout blocks use no PHP templates at all.
- Email overrides apply to the classic email system. If the store uses the block email editor, check which emails still read the classic files.
- Page builders often load their own templates. Find out which file renders the page before editing anything.

## 6. Keep it maintainable

- Keep overrides in a child theme, under version control.
- Add a comment at the top: why the override exists and what changed from core.
- After each WooCommerce update, look at the status report the same day.

## Report

List each override with theme and core versions, the decision (removed, replaced by a hook, merged, kept), and the pages checked afterwards. Removing or changing templates on the live theme needs approval; do it on staging first, with a test order through every changed page.
