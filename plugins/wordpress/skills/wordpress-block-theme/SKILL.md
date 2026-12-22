---
name: wordpress-block-theme
description: Builds and repairs WordPress block themes with HTML templates, template parts, patterns and theme.json. Use when creating a full site editing theme, converting a design into templates, or when template file edits do not show, a part says "Template part has been deleted or is unavailable", the menu is empty after moving sites, or Site Editor changes must go back into files. For colors, type and spacing settings use wordpress-theme-json; for old PHP themes use wordpress-classic-theme-fix.
license: MIT
---

# WordPress block theme

In a block theme the database wins over the files. Once someone saves a template in the Site Editor, later edits to the theme file change nothing on that site. Check for that first when "my change does not show".

## 1. Find out where the truth lives

```bash
wp theme list --status=active
wp post list --post_type=wp_template,wp_template_part,wp_global_styles,wp_navigation --post_status=any --fields=ID,post_type,post_name,post_modified
```

- Each `wp_template` or `wp_template_part` row overrides the file of the same name in the active theme.
- `wp_global_styles` holds the user's style changes and overrides `theme.json`.
- `wp_navigation` holds menus. They are content, not part of the theme.

Agree with the user which side leads: files in Git, or the Site Editor. Mixing both without a rule loses work.

**To move editor changes into files:** export from the Site Editor (Options > Export), or use the Create Block Theme plugin. Commit the files, check them on staging, and only then clear the customization for each template in the editor. Clearing deletes the database copy, so it needs the user's approval and a backup.

## 2. Smallest valid theme

```text
acme/
  style.css                 theme header
  theme.json                version 3
  templates/index.html      makes it a block theme
  parts/header.html
  parts/footer.html
  patterns/*.php
  functions.php             only what theme.json cannot do
```

`templates/index.html` is what WordPress checks to decide that this is a block theme. Without it you get a classic theme and no Site Editor.

Files are found by the normal hierarchy: `front-page.html`, `home.html` (the posts page), `page-{slug}.html`, `single-{post-type}.html`, `archive-{post-type}.html`, `404.html`.

Register parts and custom templates in `theme.json`, so they get a name and the correct area:

```json
{
  "version": 3,
  "templateParts": [
    { "name": "header", "title": "Header", "area": "header" },
    { "name": "footer", "title": "Footer", "area": "footer" }
  ],
  "customTemplates": [
    { "name": "page-wide", "title": "Wide page", "postTypes": [ "page" ] }
  ]
}
```

## 3. Templates

```html
<!-- wp:template-part {"slug":"header","tagName":"header"} /-->

<!-- wp:group {"tagName":"main","layout":{"type":"constrained"}} -->
<main class="wp-block-group">
	<!-- wp:post-title {"level":1} /-->
	<!-- wp:post-content {"align":"full","layout":{"type":"constrained"}} /-->
</main>
<!-- /wp:group -->

<!-- wp:template-part {"slug":"footer","tagName":"footer"} /-->
```

- **Use one `main` element per template.** The automatic skip link needs it.
- **Post Content needs its own constrained layout**, or wide and full alignments inside posts do nothing.
- **Do not leave a `theme` attribute in template parts.** Markup copied from an editor can carry `"theme":"old-name"`, and after a rename the page prints "Template part has been deleted or is unavailable".
- **Do not leave `"ref":123` in Navigation blocks.** That ID belongs to one site. Elsewhere the menu renders empty. Ship the block without `ref`, or with inner links.
- The same goes for image IDs and category IDs in Query Loop blocks.
- Archives and `home.html` need a Query Loop with `"inherit":true`. With a custom query, page 2 and category pages show wrong posts.

Write block markup in the editor and copy it, rather than typing it by hand. A comment that does not match its HTML shows "unexpected or invalid content" as soon as someone opens the template.

## 4. PHP goes in patterns

Template files are plain HTML. For translated text, asset URLs or the current year, put the section in a pattern and reference it:

```html
<!-- wp:pattern {"slug":"acme/footer"} /-->
```

A wrong slug renders nothing, with no error. Details in wordpress-block-patterns.

## 5. functions.php stays short

Block themes already get thumbnails, responsive embeds, HTML5 markup, feed links and editor styles support, and the `<title>` tag is printed for them. You usually need only:

```php
<?php
add_action(
	'wp_enqueue_scripts',
	static function (): void {
		wp_enqueue_style( 'acme-style', get_parent_theme_file_uri( 'style.css' ), array(), wp_get_theme( get_template() )->get( 'Version' ) );
	}
);

add_action(
	'after_setup_theme',
	static function (): void {
		add_editor_style( 'style.css' );
	}
);

add_action(
	'init',
	static function (): void {
		wp_enqueue_block_style(
			'core/quote',
			array(
				'handle' => 'acme-quote',
				'src'    => get_parent_theme_file_uri( 'assets/css/quote.css' ),
				'path'   => get_parent_theme_file_path( 'assets/css/quote.css' ),
			)
		);
	}
);
```

- `style.css` is **not** loaded automatically. Many "my CSS does nothing" reports end here.
- `wp_enqueue_block_style()` loads the CSS only on pages that use the block. `path` lets WordPress inline small files.
- Post types, shortcodes and business logic belong in a plugin, so content survives a theme change.

## 6. While developing

Set `define( 'WP_DEVELOPMENT_MODE', 'theme' );` in the local `wp-config.php`. Without it, the pattern list is cached until the theme `Version` changes, so new pattern files do not appear. Do not set it in production.

## 7. Prove it

- Front page, blog page, page 2 of the blog, single post, page, search with and without results, 404, category archive.
- Open each template in the Site Editor: no recovery message.
- A page with wide and full blocks, a long title, no featured image, and comments open.
- Keyboard: the skip link works, and the menu opens and closes at mobile width.
- Install the zip on a clean site. This finds hard-coded IDs, old theme names and missing assets.

## Report

List templates, parts and patterns, which templates have database overrides on the user's site, what was moved from database to files, what needs clearing in the editor, and the pages checked. Never delete `wp_template`, `wp_global_styles` or `wp_navigation` posts on a live site without a backup and approval.
