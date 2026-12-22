---
name: wordpress-child-theme
description: Sets up a child theme so changes survive parent theme updates, with the right style loading, overrides and settings moved over. Use when the user wants to customize a bought or free theme, lost edits after a theme update, sees the parent styles disappear or load twice after activating a child, or asks whether a block theme still needs a child theme. For theme.json token details use wordpress-theme-json; for repairing an old theme use wordpress-classic-theme-fix.
license: MIT
---

# WordPress child theme

A child theme only protects what lives in its own folder. Switching to it also starts a new set of theme settings, so menus, widgets and Customizer values can look lost on day one. Plan the switch, not only the folder.

## 1. Is a child theme the right tool?

| Change wanted | Best place |
| --- | --- |
| Colors, fonts, layouts in a block theme | Site Editor (stored in the database, survives updates) or a style variation |
| Template or CSS changes kept in Git | Child theme |
| Post types, shortcodes, forms, integrations | A plugin, so they survive a theme change |
| Many small CSS tweaks | Child theme, or Additional CSS for a few lines |
| Parent no longer maintained | Fork it under a new name instead |

Ask what was edited in the parent already. Compare the parent folder with a fresh download of the same version before anything else:

```bash
wp theme get parent-slug --field=version
mkdir -p /tmp/clean && cd /tmp/clean
curl -sLO https://downloads.wordpress.org/theme/parent-slug.2.4.1.zip && unzip -q parent-slug.2.4.1.zip
cd - && diff -ru /tmp/clean/parent-slug wp-content/themes/parent-slug
```

For a theme bought elsewhere, unzip the vendor's package of the same version instead. Every difference must move into the child, or the next update erases it.

## 2. The files

```text
acme-child/
  style.css
  functions.php
  theme.json        only if overriding settings
  templates/  parts/  patterns/   only files you change
```

```css
/*
Theme Name: Acme Child
Template: parent-slug
Version: 1.0.0
Text Domain: acme-child
*/
```

`Template` is the parent's **folder name**, case sensitive. A typo shows "The parent theme is missing".

## 3. Load the styles once

Read how the parent enqueues its stylesheet before writing any code:

```bash
grep -rnE "get_stylesheet_uri|get_stylesheet_directory_uri|get_template_directory_uri|get_parent_theme_file_uri" wp-content/themes/parent-slug/*.php wp-content/themes/parent-slug/inc 2>/dev/null
```

- Parent uses `get_template_directory_uri()` or `get_parent_theme_file_uri()`: the parent CSS still loads. Enqueue only the child file.
- Parent uses `get_stylesheet_uri()`: under a child this points at the **child** `style.css`, so the parent CSS vanishes. Load the parent file yourself.

```php
<?php
add_action(
	'wp_enqueue_scripts',
	static function (): void {
		$parent = wp_get_theme( get_template() );
		wp_enqueue_style( 'parent-style', get_parent_theme_file_uri( 'style.css' ), array(), $parent->get( 'Version' ) );
		wp_enqueue_style( 'acme-child', get_stylesheet_uri(), array( 'parent-style' ), wp_get_theme()->get( 'Version' ) );
	},
	20
);
```

Check the page source: each stylesheet once, child after parent. Never use `@import`.

## 4. How overrides work

- **Template files** (`single.php`, `templates/single.html`, `parts/header.html`, `patterns/*.php`): the child copy replaces the parent's. Copy only files you change, and note the parent version they came from; a parent update can change the original.
- **`functions.php` is not replaced.** Both run, the child's **first**. A parent function is not yet defined when the child file runs, so `function_exists()` checks at file level fail. Run such code on `after_setup_theme`.
- To change parent behavior, remove its hook after it was added, with the same priority:

```php
add_action(
	'after_setup_theme',
	static function (): void {
		remove_action( 'wp_footer', 'parent_slug_credits', 10 );
	},
	20
);
```

Redeclaring a parent function only works if the parent wraps it in `if ( ! function_exists() )`. Otherwise it is a fatal error.
- Use `get_theme_file_path()` and `get_theme_file_uri()` in your code: they look in the child first, then the parent.
- **`theme.json` merges by key, but preset lists replace.** One color in the child palette removes all the parent's colors and breaks styles that use them. Copy the full list, then change values.

## 5. Switching on a live site

Theme settings are saved per theme folder. After activating the child:

- Customizer values (logo, colors, header) are empty, because they are stored for the parent. Copy them before or right after:

```bash
wp option get theme_mods_parent-slug --format=json > parent-mods.json
wp option update theme_mods_acme-child --format=json < parent-mods.json
```

- Menu locations and widgets usually carry over, but check them.
- In a block theme, Site Editor customizations of templates and global styles belong to the parent's slug and do not show under the child. Export them from the editor first, and put them in the child as files.

Do the switch on staging first, compare key pages, then repeat on live.

## 6. Prove it

- Home, a post, a page, archive, search, 404, header and footer at mobile width: the same as before the switch, apart from intended changes.
- Update the parent on staging: child changes remain.
- No PHP notices with `WP_DEBUG_LOG` on.

## Report

List what moved from the parent into the child, each copied template with the parent version it came from, how styles load, which settings were copied, and what must be watched at the next parent update. Activating a theme and writing options on the live site need the user's approval and a backup.
