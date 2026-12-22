---
name: wordpress-custom-post-types
description: Registers custom post types and taxonomies with sensible URLs, REST and editor support, and capabilities that really restrict access. Use when adding events, products, books or staff to WordPress, when a post type page or archive returns 404, the block editor does not appear for it, admins cannot see a new post type menu, or posts vanish from category and tag archives. For custom fields use wordpress-meta-custom-fields.
license: MIT
---

# WordPress custom post types

Registering a post type takes five lines. The settings that hurt later are the ones that cannot change once content and links exist: the key, the URL base, and how permissions map.

## 1. Decide before coding

- **Key**: lowercase, at most 20 characters for a post type and 32 for a taxonomy, prefixed if the plugin is shared (`acme_event`). Changing it later means rewriting every row in `wp_posts`.
- **Avoid reserved query words** as keys or URL bases: `author`, `name`, `order`, `type`, `year`, `page`, `search`, `s`, `p`, `attachment`. They clash with query variables and produce 404s or wrong results.
- **Plugin, not theme**, so content stays reachable after a theme change.
- **Public or internal?** Internal records (form entries, logs) want `public => false` with `show_ui => true`.
- **Category of data**: a post type is for things with their own page or list. A fixed set of choices is a taxonomy. A value used for sorting is meta or a custom table.

## 2. Register

```php
<?php
add_action( 'init', 'acme_register_content_types' );

function acme_register_content_types(): void {
	register_taxonomy(
		'acme_event_type',
		array( 'acme_event' ),
		array(
			'labels'            => array(
				'name'          => __( 'Event types', 'acme' ),
				'singular_name' => __( 'Event type', 'acme' ),
			),
			'hierarchical'      => true,
			'show_in_rest'      => true,
			'show_admin_column' => true,
			'rewrite'           => array( 'slug' => 'events/type', 'with_front' => false ),
		)
	);

	register_post_type(
		'acme_event',
		array(
			'labels'          => array(
				'name'          => __( 'Events', 'acme' ),
				'singular_name' => __( 'Event', 'acme' ),
				'add_new_item'  => __( 'Add new event', 'acme' ),
			),
			'public'          => true,
			'show_in_rest'    => true,
			'menu_icon'       => 'dashicons-calendar-alt',
			'supports'        => array( 'title', 'editor', 'excerpt', 'thumbnail', 'revisions', 'custom-fields' ),
			'has_archive'     => 'events',
			'rewrite'         => array( 'slug' => 'events', 'with_front' => false ),
			'capability_type' => array( 'acme_event', 'acme_events' ),
			'map_meta_cap'    => true,
		)
	);
}
```

- **`show_in_rest => true`** is what gives the block editor. Without it, the classic editor appears.
- **`custom-fields` in `supports`** is required for registered meta to appear in the REST API and the editor. Without it, meta silently is not saved from the editor.
- **`with_front => false`** stops a blog base like `/blog/` being added in front of `/events/`.
- **Register the taxonomy first** when its URL starts with the post type base (`events/type`), so its rules are matched before the post rules.
- `exclude_from_search => true` also drops the type from **taxonomy archives** that it shares with posts. Use it only if that is wanted.
- Since 7.2, the `/random/` link can pick public types that have an archive. Set `randomable => false` to keep a type out.

## 3. Capabilities that work

With `capability_type` left at `post`, anyone who can edit posts can edit events. For separate control:

- Pass singular and plural (`array( 'acme_event', 'acme_events' )`). A single string adds a plain `s`, which is wrong for words like "category".
- Set `map_meta_cap => true`. Without it, checks such as `edit_post` for one event are not mapped to the user's real rights, and authors can edit others' items or nobody can edit anything.
- **New capabilities belong to nobody**, not even administrators. That is why "the menu disappeared". Grant them once, on activation or in a versioned upgrade, never on every load:

```php
function acme_grant_event_caps(): void {
	$caps = array( 'edit_acme_events', 'edit_others_acme_events', 'publish_acme_events', 'read_private_acme_events', 'delete_acme_events', 'delete_others_acme_events', 'delete_published_acme_events', 'delete_private_acme_events', 'edit_published_acme_events', 'edit_private_acme_events' );
	foreach ( array( 'administrator', 'editor' ) as $role_name ) {
		$role = get_role( $role_name );
		if ( $role ) {
			foreach ( $caps as $cap ) {
				$role->add_cap( $cap );
			}
		}
	}
}
```

Roles are stored in the database, so removing the plugin does not remove the capabilities. Take them away in `uninstall.php`. On multisite, run it per site.

## 4. URLs

After any change to `rewrite`, `has_archive` or the key, flush the rules once: activation hook, `wp rewrite flush`, or saving **Settings > Permalinks**. Never call `flush_rewrite_rules()` on `init` on every request.

A page with the same slug as the archive (`/events/`) is hidden: the archive wins. Ask which one the user wants. If the page should win, set `has_archive => false` and put a Query Loop on the page.

Hierarchical post types (`hierarchical => true`) get slow queries and heavy admin screens with thousands of items. Use them only for real parent and child pages.

## 5. Templates and editor

- Block themes: `templates/single-acme_event.html` and `archive-acme_event.html`. Classic themes: `single-acme_event.php` and `archive-acme_event.php`.
- A `template` array prefills the editor with blocks for new items. `template_lock => 'all'` stops editors changing the layout.
- To change items per page on the archive, use `pre_get_posts` (see wordpress-wp-query), not a second query in the template.

## 6. Prove it

```bash
wp post-type get acme_event --fields=name,public,show_in_rest,has_archive,cap
wp rewrite list --match=/events/ --format=csv | head
wp eval 'var_dump( user_can( 1, "edit_acme_events" ) );'
```

Then check as a visitor: archive, single, page 2, a taxonomy term page, the REST route `/wp-json/wp/v2/acme_event`, search. As Editor and Author: who can create, edit others' items and publish.

## Report

Give the keys, URL bases, capabilities and which roles received them, the REST routes now public, templates added, and whether rewrite rules were flushed. Renaming a key or URL base with live content needs redirects and a database update: plan it with the user before doing it.
