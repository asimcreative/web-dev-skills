---
name: wordpress-meta-custom-fields
description: Stores extra data on posts, users and terms with registered meta, block editor fields or meta boxes, and picks meta, taxonomy or a table for each value. Use when adding custom fields, a meta box or sidebar panel, when meta does not save from the block editor, "false" or empty values come back wrong, backslashes vanish, private fields appear in the REST API, or meta queries are slow. For a full options screen use wordpress-settings-page.
license: MIT
---

# WordPress meta and custom fields

Meta looks like a free key-value store, and it is used for everything. The failures come from that: data stored as strings, fields readable by anyone through the REST API, and filters on meta values that slow the site as it grows.

## 1. Choose the storage

| The value is | Store it as |
| --- | --- |
| Shown on the item's page, rarely filtered | Post meta |
| One of a fixed set, used to filter or group | Taxonomy term (indexed, has archive pages) |
| Filtered, sorted or summed across thousands of rows | Custom table (wordpress-custom-tables) |
| A setting for the whole site | Option |
| Per user | User meta |
| A list that grows without limit (log, history) | Custom table, never one meta array |

`wp_postmeta` indexes `meta_key` and `post_id`, not `meta_value`. A query like "events where `price` < 50" reads every row with that key.

## 2. Register every key

Registering gives a type, a default, sanitizing, a permission rule, and REST access:

```php
<?php
add_action(
	'init',
	static function (): void {
		register_post_meta(
			'acme_event',
			'acme_event_date',
			array(
				'type'              => 'string',
				'single'            => true,
				'default'           => '',
				'show_in_rest'      => array( 'schema' => array( 'format' => 'date' ) ),
				'sanitize_callback' => static fn( $value ) => preg_match( '/^\d{4}-\d{2}-\d{2}$/', (string) $value ) ? $value : '',
				'auth_callback'     => static fn( $allowed, $meta_key, $post_id ) => current_user_can( 'edit_post', $post_id ),
				'revisions_enabled' => true,
			)
		);

		register_post_meta(
			'acme_event',
			'acme_event_seats',
			array(
				'type'              => 'integer',
				'single'            => true,
				'default'           => 0,
				'show_in_rest'      => array( 'schema' => array( 'minimum' => 0 ) ),
				'sanitize_callback' => static fn( $value ) => max( 0, (int) $value ),
				'auth_callback'     => static fn( $allowed, $meta_key, $post_id ) => current_user_can( 'edit_post', $post_id ),
			)
		);
	}
);
```

- **The post type must support `custom-fields`**, or the editor and REST API ignore the meta. This is the usual "meta does not save from the block editor".
- **`show_in_rest` makes the value public.** Anyone can read it through `/wp-json/wp/v2/{type}/{id}` for a published item, including keys that start with `_`. The underscore only blocks writes. For private values, leave `show_in_rest` off and use a meta box, or register a custom REST field with its own permission check.
- Arrays and objects in REST need a full `schema` with `items` or `properties`, or registration fails.
- `revisions_enabled` needs a post type with revisions support. Since 7.2, revision responses only include meta that is registered for revisions.
- Read a registered default with `get_post_meta()`. It is not stored, so `metadata_exists()` still returns false.

## 3. Values are strings

- `update_post_meta( $id, 'flag', false )` stores an empty string. Store `1` and `0`, or register the key as `boolean` and read it through the REST API or `rest_sanitize_boolean()`.
- **Meta functions strip one level of backslashes.** Wrap values that may contain `\` (paths, JSON, regex) in `wp_slash()` before saving.
- `update_post_meta()` returns false when the value did not change. That is not an error.
- Arrays are serialized. Search and replace tools that are not aware of that break them; prefer JSON strings or separate keys for data that is moved between sites.

## 4. In the block editor

With the meta registered, the user can show it without new code: a Paragraph or Heading connected through block bindings to the `core/post-meta` source. For an input panel, a small `PluginDocumentSettingPanel` using `useEntityProp( 'postType', postType, 'meta' )` writes through the same registered key, so sanitizing and `auth_callback` still apply.

## 5. Classic meta box

Still supported. The post editor now always runs in an iframe, but meta boxes keep working below the content.

```php
add_action(
	'save_post_acme_event',
	static function ( int $post_id ): void {
		if ( ! isset( $_POST['acme_event_nonce'] ) || ! wp_verify_nonce( sanitize_key( wp_unslash( $_POST['acme_event_nonce'] ) ), 'acme_event_save' ) ) {
			return;
		}
		if ( wp_is_post_autosave( $post_id ) || wp_is_post_revision( $post_id ) || ! current_user_can( 'edit_post', $post_id ) ) {
			return;
		}
		if ( isset( $_POST['acme_event_seats'] ) ) {
			update_post_meta( $post_id, 'acme_event_seats', absint( wp_unslash( $_POST['acme_event_seats'] ) ) );
		}
	}
);
```

- An unchecked checkbox sends nothing. Handle "not set" as "off" explicitly, or the old value can never be cleared.
- Hook the type-specific `save_post_{type}`, not `save_post`, to avoid running for every revision and menu item.
- Do not call `wp_update_post()` inside the handler without removing it first: it loops.

## 6. Speed

- Reading meta for posts in a `WP_Query` loop is one query for all of them, thanks to the meta cache. Calling `get_post_meta()` for IDs you did not query is one query each.
- Prefer `EXISTS` and exact matches. `LIKE '%x%'` and `CAST` comparisons on `meta_value` scan.
- A meta value that grows on every request (view counts, logs) causes writes and cache clears on every page. Move it to a table or a counter service.

## 7. Prove it

```bash
wp eval 'print_r( get_registered_meta_keys( "post", "acme_event" ) );'
wp post meta list 123 --keys=acme_event_date,acme_event_seats
curl -s https://example.test/wp-json/wp/v2/acme_event/123 | grep -o '"meta":{[^}]*}'
```

The last line shows exactly what any visitor can read. Save from the editor as an Author; save a value with a backslash; clear a checkbox; set a wrong date and confirm it is rejected.

## Report

List every key with type, owner object, default, who can read and write it, and whether it is public in REST. Mention keys that would be better as a taxonomy or table. Bulk changes to existing meta on a live site need a backup and approval.
