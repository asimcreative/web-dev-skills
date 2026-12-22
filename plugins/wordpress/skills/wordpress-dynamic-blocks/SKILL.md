---
name: wordpress-dynamic-blocks
description: Writes server-rendered WordPress blocks with render.php or render_callback, with attributes checked and escaped, private content protected and queries kept cheap. Use when a block lists posts, products or user data, when "Cannot redeclare function" comes from render.php, when block styles, anchor or alignment are missing on the front end, or for a PHP-only block without JavaScript. For editor code and deprecations use wordpress-block-development.
license: MIT
---

# WordPress dynamic blocks

`render.php` looks like a template, but its input is written by anyone who can edit a post. Treat attributes like request data: check them, limit them, escape them.

## 1. What WordPress already checks

Before rendering, core validates each attribute against its schema in `block.json`:

- A value of the wrong type, outside `enum`, `minimum` or `maximum` is dropped and the default is used.
- Attributes **not** declared in the schema are passed through unchecked.
- A `string` is only known to be a string. `javascript:alert(1)` is a valid string, and an Author's saved attributes keep it.

So write a strict schema, and still escape every value:

```json
{
  "apiVersion": 3,
  "name": "acme/latest-books",
  "title": "Latest books",
  "attributes": {
    "count": { "type": "integer", "default": 3, "minimum": 1, "maximum": 12 },
    "layout": { "type": "string", "enum": [ "list", "grid" ], "default": "list" },
    "linkUrl": { "type": "string", "default": "" }
  },
  "supports": { "html": false, "anchor": true, "align": true, "color": { "text": true, "background": true } },
  "editorScript": "file:./index.js",
  "style": "file:./style-index.css",
  "render": "file:./render.php"
}
```

Give every attribute a default. Without one, the key may be missing in PHP and causes a warning.

## 2. render.php

The file receives `$attributes`, `$content` (rendered inner blocks) and `$block`.

```php
<?php
defined( 'ABSPATH' ) || exit;

$acme_query = new WP_Query(
	array(
		'post_type'              => 'book',
		'post_status'            => 'publish',
		'posts_per_page'         => $attributes['count'],
		'post__not_in'           => array( get_the_ID() ),
		'no_found_rows'          => true,
		'ignore_sticky_posts'    => true,
		'update_post_meta_cache' => false,
		'update_post_term_cache' => false,
	)
);

if ( ! $acme_query->have_posts() ) {
	return;
}
?>
<div <?php echo get_block_wrapper_attributes( array( 'class' => 'acme-books-' . $attributes['layout'] ) ); // phpcs:ignore WordPress.Security.EscapeOutput ?>>
	<ul>
		<?php foreach ( $acme_query->posts as $acme_post ) : ?>
			<li><a href="<?php echo esc_url( get_permalink( $acme_post ) ); ?>"><?php echo esc_html( get_the_title( $acme_post ) ); ?></a></li>
		<?php endforeach; ?>
	</ul>
	<?php if ( '' !== $attributes['linkUrl'] ) : ?>
		<a href="<?php echo esc_url( $attributes['linkUrl'] ); ?>"><?php esc_html_e( 'All books', 'acme-blocks' ); ?></a>
	<?php endif; ?>
</div>
```

- **The file is included once per block instance.** A function or class declared in it is a fatal "Cannot redeclare" on the second block. Put helpers in a plugin file.
- **Call `get_block_wrapper_attributes()` once, on the outer element.** Without it, color, spacing, alignment, anchor and the block class do not reach the front end. It escapes values itself, so do not wrap it in `esc_attr()`.
- **Loop over `$query->posts`.** If you use `the_post()` instead, end with `wp_reset_postdata()`, or the rest of the page shows the wrong post.
- **`return` with no output** when there is nothing to show on the front end. In the editor, show a short hint instead, so the block does not look broken.
- `update_post_meta_cache => false` only helps if you read no meta and no thumbnail. Otherwise leave it on.

## 3. Do not leak private content

The block runs for every visitor, and also inside feeds, REST responses and excerpts.

- Set `post_status => 'publish'` explicitly. For logged-in users `WP_Query` adds private posts they may read, and a page cache can then serve them to everyone.
- When an attribute holds a post ID, check `is_post_publicly_viewable( $id )` and `post_password_required( $id )` before showing its content.
- Output that depends on the user (name, cart, prices per role) must not sit in a cached page. Load it with a request after the page loads, or exclude the page from the cache.
- A block that renders post content can include itself. Keep a static list of IDs being rendered and stop when one repeats.

## 4. Editor side

The simplest `edit` uses `ServerSideRender`, which calls the same PHP:

```jsx
import { ServerSideRender } from '@wordpress/server-side-render';
import { useBlockProps } from '@wordpress/block-editor';
import metadata from './block.json';

export default function Edit( { attributes } ) {
	return (
		<div { ...useBlockProps() }>
			<ServerSideRender block={ metadata.name } attributes={ attributes } skipBlockSupportAttributes />
		</div>
	);
}
```

WordPress 6.8 and earlier need the default import instead of the named one. `skipBlockSupportAttributes` stops color and spacing being applied twice. Each attribute change sends a request, so for text that people type, build the preview in JavaScript instead.

`save` returns `null`. If the block has inner blocks, `save` must return `<InnerBlocks.Content />`, or everything placed inside is lost on save. Print `$content` in `render.php` as it is: it is already rendered.

To read the post in a Query Loop or template, add `"usesContext": [ "postId", "postType" ]` and use `$block->context['postId'] ?? get_the_ID()`. Plain `get_the_ID()` can be wrong or empty there.

## 5. PHP-only block

From WordPress 7.0, no JavaScript is needed for simple blocks:

```php
add_action(
	'init',
	static function (): void {
		register_block_type(
			'acme/opening-hours',
			array(
				'title'           => __( 'Opening hours', 'acme-blocks' ),
				'attributes'      => array(
					'showToday' => array( 'type' => 'boolean', 'default' => true ),
				),
				'supports'        => array( 'autoRegister' => true, 'color' => array( 'text' => true ) ),
				'render_callback' => 'acme_render_opening_hours',
			)
		);
	}
);
```

The sidebar controls are created from the attributes, only for `string`, `number`, `integer` and `boolean`. Older versions register it on the server but do not show it in the inserter, so set `Requires at least: 7.0`.

## 6. Cost

A block in a header or template part runs on every page. Count its queries with Query Monitor. If the result is the same for everyone, cache the **data** (IDs), not the HTML, and clear it on `save_post_book`, `deleted_post` and term changes. Never include user-specific output in that cache.

## 7. Prove it

```bash
wp eval 'echo do_blocks( "<!-- wp:acme/latest-books {\"count\":999,\"layout\":\"x\",\"linkUrl\":\"javascript:alert(1)\"} /-->" );'
```

Expect the default count and layout, and an empty `href`. Then test: two copies on one page, no results, logged out, a password-protected post, inside a Query Loop, and in the site feed.

## Report

List the attributes with their limits, the queries added per page, what is cached and what clears it, the caching and privacy decisions, and the results of the bad-input test.
