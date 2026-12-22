---
name: wordpress-translation-ready
description: Makes a WordPress plugin or theme fully translatable in PHP, JavaScript, block.json and theme.json, and fixes translations that do not load. Use when strings stay in English on a translated site, when the notice "Translation loading for the domain was triggered too early" appears, when JavaScript or block editor strings are not translated, when preparing a POT file or language packs, or when adding Urdu, Arabic or other locales. For right-to-left layout, use css-rtl-support.
license: MIT
---

# WordPress translation-ready code

Most broken translations are not missing files. They are strings that tools cannot extract, a translation loaded before the locale is known, or JavaScript files whose translation file name does not match the script. Fix the code, then generate files, then prove it in a real locale.

## 1. Strings the tools can extract

Extraction reads source code; it does not run it. So:

| Wrong | Right |
| --- | --- |
| `__( $label, 'acme' )` | `__( 'Save', 'acme' )` with the literal text |
| `__( 'Save', ACME_DOMAIN )` | The text domain as a literal string, equal to the plugin slug |
| `__( 'Hello ' . $name, 'acme' )` | `sprintf( __( 'Hello %s', 'acme' ), $name )` |
| Two `%s` in one string | `%1$s` and `%2$s`, so translators can reorder |
| Sentence built from pieces | One full sentence with placeholders |
| `_n()` without a number in the text | Still pass the count; some languages have more than two forms |
| Short ambiguous words ("Post", "Order") | `_x( 'Order', 'noun: a shop order', 'acme' )` |
| HTML inside the string | Keep tags out, or use placeholders for links |

Add a translators comment right before any string with placeholders:

```php
printf(
	/* translators: 1: number of items, 2: customer name. */
	esc_html( _n( '%1$s item for %2$s', '%1$s items for %2$s', $count, 'acme' ) ),
	esc_html( number_format_i18n( $count ) ),
	esc_html( $customer )
);
```

Escape the translated result; translations are input from outside the code. Use `number_format_i18n()` and `wp_date()` for numbers and dates.

## 2. Load at the right time

Since WordPress 6.7, calling a translation function for a plugin's domain before `init` triggers the notice "Translation loading for the acme domain was triggered too early" and the string stays in English for the whole request. Typical causes: `__()` at file top level, in a class constructor run on `plugins_loaded`, in `register_post_type()` labels built early, or in a default settings array.

Move the call into a function that runs on `init` or later, or build the label lazily.

Loading:

- Plugins and themes from WordPress.org get language packs into `wp-content/languages/` automatically. No code needed.
- Translations bundled with the plugin are found through the `Domain Path` header (for example `/languages`) and loaded on demand. `load_plugin_textdomain()` is not needed for that.
- Do not call `load_plugin_textdomain()` on `plugins_loaded` "to be safe"; if you must load from a custom folder, do it on `init`.

## 3. JavaScript and blocks

```php
add_action( 'init', function () {
	$asset = include __DIR__ . '/build/index.asset.php';
	wp_register_script( 'acme-admin', plugins_url( 'build/index.js', __FILE__ ), $asset['dependencies'], $asset['version'], true );
	wp_set_script_translations( 'acme-admin', 'acme', plugin_dir_path( __FILE__ ) . 'languages' );
} );
```

In JS, use `__`, `_n`, `_x` and `sprintf` from `@wordpress/i18n` with the same literal rules.

- The JSON file name contains the MD5 hash of the script path relative to the plugin, for example `acme-de_DE-<md5 of "build/index.js">.json`. If the build renames or moves the file, translations silently stop. `wp i18n make-pot` must scan the **built** file or the source with a map (`make-json --use-map`).
- Blocks registered from `block.json` with a `textdomain` get title, description, keywords and style labels translated, and their editor script translations set, automatically.
- Script modules (Interactivity API and `viewScriptModule`) use `wp_set_script_module_translations()` from WordPress 7.0. Older versions cannot translate module strings this way; pass strings from PHP with `wp_interactivity_state()` or in the server-rendered markup.

## 4. Generate and check files

```bash
wp i18n audit .                                  # WP-CLI 3.0
wp i18n make-pot . languages/acme.pot --exclude=node_modules,vendor,tests
wp i18n make-mo languages
wp i18n make-json languages
wp i18n make-php languages
```

`audit` finds missing translator comments and unordered placeholders. It does not catch a variable passed as text or a missing text domain, so also search:

```bash
grep -rnE "(__|_e|_x|_n|esc_html__|esc_attr__)\(\s*\\$" --include=*.php . | grep -v vendor
grep -rnE "(__|_e|esc_html__)\(\s*'[^']*'\s*\)" --include=*.php . | grep -v vendor
```

`make-php` writes `.l10n.php` files, which WordPress 6.5+ loads faster than `.mo`. Ship both for older versions. A theme ships its POT; language packs come from translate.wordpress.org for hosted projects.

## 5. Prove it

1. Install a test locale (`wp language core install de_DE`) or translate a few strings for a locale like `ur`.
2. Switch the site and a user's profile language. Check the front end, admin screens, emails (sent in the recipient's locale only if the code calls `switch_to_user_locale()`), block editor UI and frontend scripts.
3. Watch the debug log for the "too early" notice.
4. For right-to-left locales, open the site in `ur` or `ar` and check layout and icons.

## Report

List what was changed (strings, load timing, script registrations), the commands to regenerate files, any strings left untranslatable with the reason, and screenshots or notes from a non-English test. Changing a text domain or string wording breaks existing translations: list affected strings and get the user's approval before renaming.
