---
name: wordpress-classic-theme-fix
description: Repairs and modernizes an old PHP WordPress theme so it runs on current PHP and WordPress, without breaking the live design. Use when a theme shows deprecated notices or fatal errors after a PHP upgrade, breaks jQuery features, lacks wp_body_open or title-tag, has editor styles that do not match the site, or the user asks to update, clean up or partly move a classic theme toward blocks. For a new block theme use wordpress-block-theme.
license: MIT
---

# WordPress classic theme fix

Old themes rarely fail all at once. They fail on one template, one PHP version, or one plugin that expects a hook the theme never calls. Fix by evidence from logs and a page list, not by rewriting files that work.

## 1. Learn the facts

- Theme name, version, and whether it is a child theme or edited in place.
- PHP version now and target. WordPress 7.2 requires PHP 7.4, but the site should be on a supported PHP version.
- Which templates are used: home, single, page, archive, search, 404, plus custom page templates.
- Is the theme someone else's product? Then edits belong in a child theme (see wordpress-child-theme), or the next update erases them.

Put the site on staging with logging on:

```php
define( 'WP_DEBUG', true );
define( 'WP_DEBUG_LOG', true );
define( 'WP_DEBUG_DISPLAY', false );
```

Visit every template type, then read `wp-content/debug.log`. That list, sorted by count, is the work order.

## 2. Static scan for the PHP version

```bash
composer require --dev phpcompatibility/phpcompatibility-wp:"^3.0@alpha" dealerdirect/phpcodesniffer-composer-installer
vendor/bin/phpcs -p --standard=PHPCompatibilityWP --runtime-set testVersion 8.3- --extensions=php --ignore='*/vendor/*' wp-content/themes/old-theme
```

The usual fatal errors on PHP 8: `create_function()`, `each()`, `money_format()`, curly brace string offsets (`$s{0}`), non-numeric strings in arithmetic, and `count()` on null or a string. The usual warnings on 8.1 and later: `null` passed to string functions (`strlen( null )`), dynamic class properties (8.2), `${var}` inside strings (8.2), and parameters typed with a default of `null` but not marked nullable (8.4).

Fix the cause, not the notice. `count( (array) $x )` hides a bug when `$x` should never be empty.

## 3. Things every classic theme needs now

In `functions.php` on `after_setup_theme`:

```php
<?php
add_action(
	'after_setup_theme',
	static function (): void {
		add_theme_support( 'title-tag' );
		add_theme_support( 'post-thumbnails' );
		add_theme_support( 'automatic-feed-links' );
		add_theme_support( 'responsive-embeds' );
		add_theme_support( 'html5', array( 'search-form', 'comment-form', 'comment-list', 'gallery', 'caption' ) );
		add_theme_support( 'editor-styles' );
		add_editor_style( 'assets/css/editor.css' );
	}
);
```

- With `title-tag`, remove any `<title>` from `header.php`, or there are two titles.
- `header.php` needs `<?php wp_body_open(); ?>` right after `<body <?php body_class(); ?>>`. Plugins print skip links, tag manager code and banners there.
- `wp_head()` before `</head>` and `wp_footer()` before `</body>`. Without them, plugins and the admin bar fail.
- `language_attributes()` on `<html>`, `<meta charset>` from `bloginfo( 'charset' )`.

## 4. Scripts and styles

- Load everything with `wp_enqueue_style()` and `wp_enqueue_script()`. Remove hard-coded `<script>` and `<link>` tags, and any copy of jQuery from a CDN: plugins expect core jQuery.
- Core ships jQuery 3.7 with jQuery Migrate. jQuery 4 is planned for an upcoming release, and Migrate is to be turned off later. Test with `define( 'SCRIPT_DEBUG', true );` and read Migrate warnings in the console now: `.live()`, `.size()`, `$.browser`, `.bind()` and shorthand events like `.click(fn)` are the usual ones.
- Use `array( 'strategy' => 'defer', 'in_footer' => true )` as the last argument for scripts that do not need to run early.
- IE conditional comments (`wp_style_add_data( ..., 'conditional', ... )`) are ignored by current WordPress. Delete those files.

## 5. Escaping in templates

Old themes print values raw. Search and fix:

```bash
grep -rnE "echo \\\$|echo get_|print \\\$|<\?= " wp-content/themes/old-theme --include='*.php' | grep -v -E "esc_(html|attr|url|textarea)|wp_kses"
```

Template tags like `the_title()` and `the_permalink()` already escape correctly. Values from `get_post_meta()`, `get_theme_mod()`, `$_GET` and options do not. `get_search_query()` escapes by default; `$_GET['s']` does not.

## 6. Replace removed and deprecated calls

The debug log names each deprecated function and its replacement. Frequent ones: `get_page_by_title()` (use `WP_Query` with `title`), `the_meta()` (use `get_post_meta()`), `wp_get_loading_attr_default()`, `query_posts()` (use `pre_get_posts` or a new `WP_Query`). Custom image lazy-loading code can be deleted: core adds `loading` and `fetchpriority` itself.

## 7. Moving toward blocks, step by step

A full rebuild is rarely needed. In order of value:

1. Add a `theme.json` with the palette, font sizes and `layout` widths. The editor then matches the site, and classic templates keep working.
2. Add editor styles so posts look the same in the editor.
3. Use block template parts in PHP templates with `block_template_part( 'footer' )` after `add_theme_support( 'block-template-parts' )`.
4. Only then consider a block theme, as a new theme on staging.

Do not add `templates/index.html` to a classic theme by accident: that file turns it into a block theme and replaces all PHP templates.

## 8. Prove it

- Debug log empty after visiting each template type, logged in and out.
- Pages compared side by side with production at desktop and mobile width: header, menus, forms, comments, widgets, search.
- Theme Check plugin and the PHPCompatibility scan clean, or remaining items explained.
- The same plugin set as production, including caching and SEO plugins.

## Report

List the errors found and fixed with file and line, PHP versions tested, deprecated calls replaced, visual differences found and whether they were intended, and the steps toward blocks that remain. Switching the live PHP version and deploying theme files are production changes: get approval and a backup first.
