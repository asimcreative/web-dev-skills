---
name: wordpress-block-patterns
description: Creates WordPress block patterns in theme or plugin files, chooses between unsynced patterns, synced patterns and template parts, and adds pattern overrides. Use when adding sections to the inserter, starter page layouts, "a pattern does not appear", "changing the pattern file did not update my pages", content-only editing locks people out of a pattern, or a pattern shows nothing on the front end. For whole templates use wordpress-block-theme.
license: MIT
---

# WordPress block patterns

People expect a pattern to behave like an include. It does not: inserting a theme pattern copies its markup into the post, and later file changes never reach that copy. Choose the type from how content should update, not from how it looks.

## 1. Pick the right type

| Need | Use | What happens on change |
| --- | --- | --- |
| A starting layout people adjust per page | Unsynced pattern (file in `patterns/`) | Only new insertions get the change |
| One block group shown in many places, edited once | Synced pattern (`wp_block` post) | Every place updates |
| Same layout everywhere, different text per place | Synced pattern with overrides | Layout updates, the overridden text stays |
| Header, footer, sidebar of the site | Template part | Every template using it updates |
| Content placed by a template, kept in the theme | `<!-- wp:pattern {"slug":...} /-->` in the template | Follows the file until someone saves that template in the editor |

Theme files can only register unsynced patterns. A synced pattern is content in the database: create it in the editor or import it, and it moves with a content export, not with the theme.

## 2. A pattern file

Files in the theme's `patterns/` folder register themselves. The header is read with a simple parser, so spell the keys exactly.

```php
<?php
/**
 * Title: Pricing, three columns
 * Slug: acme/pricing-three-columns
 * Categories: acme-sections
 * Keywords: price, plans, table
 * Block Types: core/group
 * Viewport Width: 1200
 * Description: Three plans with a highlighted middle column.
 */

?>
<!-- wp:group {"tagName":"section","align":"wide","layout":{"type":"constrained"}} -->
<section class="wp-block-group alignwide">
	<!-- wp:heading -->
	<h2 class="wp-block-heading"><?php echo esc_html_x( 'Plans', 'Pattern heading', 'acme' ); ?></h2>
	<!-- /wp:heading -->
	<!-- wp:image {"sizeSlug":"large"} -->
	<figure class="wp-block-image size-large"><img src="<?php echo esc_url( get_theme_file_uri( 'assets/images/plans.webp' ) ); ?>" alt="<?php echo esc_attr_x( 'Three plan cards', 'Pattern image alt text', 'acme' ); ?>"/></figure>
	<!-- /wp:image -->
</section>
<!-- /wp:group -->
```

- **`Title` and `Slug` are required.** Without either, the file is skipped with only a debug notice. Slug format: `namespace/name`.
- **A duplicate slug is ignored.** The first one registered wins, and a child theme's file wins over the parent's.
- **New files do not show** because the list is cached until the theme `Version` changes. Use `WP_DEVELOPMENT_MODE` set to `theme` locally, or raise the version.
- **`Inserter: no`** hides helper patterns that templates use but people should not insert.
- **`Block Types: core/post-content`** offers the pattern in the "choose a pattern" dialog for new pages; add `Post Types: page` to limit it. **`Template Types`** suggests it when creating templates.
- Register any custom category with `register_block_pattern_category()` on `init`. An unknown category puts the pattern under "Uncategorized".

## 3. PHP in patterns runs once, without a page

The file is run outside any page: during registration or when the pattern list is built, with no current post and no main query. `is_page()`, `the_title()` and the current user return nothing useful. Its result then becomes plain markup in whatever post it is inserted into.

Use PHP only for things that are fixed when the markup is created: translated strings, theme file URLs, a year in the footer of a template. For anything live (latest posts, the current user, prices), place a dynamic block in the pattern instead.

Escape inside the markup as in any template. Keep IDs out: an image ID, a navigation `ref` or a category ID from the build site points at nothing elsewhere.

## 4. Content-only editing

Since WordPress 7.0, unsynced patterns and template parts open in content-only mode: people edit text and media, and have to choose "Edit pattern" to change the design.

- A custom block inside a pattern stays editable only if its content attributes have `"role": "content"` in `block.json`. Otherwise it is hidden from List View and cannot be selected.
- For a site where editors should change layout freely, the user can switch the mode off:

```php
add_filter(
	'block_editor_settings_all',
	static function ( array $settings ): array {
		$settings['disableContentOnlyForUnsyncedPatterns'] = true;
		return $settings;
	}
);
```

Synced patterns and template parts stay locked either way. Ask the user before turning it off: the mode exists to stop accidental design changes.

## 5. Overrides in synced patterns

To keep one layout but let each placement change its text or image, the user turns on overrides for named blocks inside the synced pattern (Advanced panel, "Enable overrides", which needs a block name). Core paragraph, heading, image and button support it. Since 7.0, custom block attributes can join through the `block_bindings_supported_attributes` filters; check the current developer docs for the exact filter name and arguments before using it.

Renaming an overridable block later disconnects the values stored on every page that uses the pattern.

## 6. Remove or replace patterns

```php
add_action(
	'after_setup_theme',
	static function (): void {
		remove_theme_support( 'core-block-patterns' );
	}
);

add_action(
	'init',
	static function (): void {
		if ( WP_Block_Patterns_Registry::get_instance()->is_registered( 'parent-theme/hero' ) ) {
			unregister_block_pattern( 'parent-theme/hero' );
		}
	},
	20
);
```

Core patterns are registered on `init` at priority 10, so the theme support must be removed earlier. Unregistering a pattern that does not exist triggers a notice, hence the check. Pages already built from a removed pattern keep their content. Patterns from the WordPress.org directory are listed in `theme.json` under `patterns`; nothing else loads them.

## 7. Prove it

```bash
wp eval '$p = WP_Block_Patterns_Registry::get_instance()->get_registered( "acme/pricing-three-columns" ); echo $p ? "ok\n" . $p["content"] : "missing";'
```

Then insert it into a new post and a page, save and reload: no "unexpected or invalid content". Check the preview in the inserter, mobile width, a language with longer words, and the front end with the theme's real fonts.

## Report

List each pattern with type, slug, category and where it is offered, what is cached and how it was refreshed, whether content-only mode was changed, and which existing pages hold copies that will not update. Converting a synced pattern to unsynced, or deleting one, changes live pages: ask first.
