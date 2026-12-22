---
name: wordpress-capabilities-roles
description: Designs and repairs WordPress roles, custom capabilities and permission checks so each user can do only what they should. Use when a user sees "Sorry, you are not allowed to access this page", when subscribers or customers can edit or see too much, when adding a staff role, when is_admin or a role name is used as a security check, or when capabilities are missing after deploy. For nonces and escaping, use wordpress-escape-sanitize.
license: MIT
---

# WordPress capabilities and roles

Two mistakes cause most trouble: checking something that is not a permission, and treating roles as code when WordPress stores them in the database.

## 1. Write the matrix first

Agree a table with the user before touching code: one row per action (view list, edit own, edit others, approve, export, change settings), one column per role. Include visitor and subscriber. Every "no" becomes a test in step 6.

## 2. Find checks that do not protect

| Found in code | Problem |
| --- | --- |
| `is_admin()` | True for any request to `/wp-admin/`, including `admin-ajax.php` from a visitor |
| `is_user_logged_in()` | Subscribers and shop customers are logged in |
| `current_user_can( 'editor' )` | Works for the role name by accident, breaks for custom roles and administrators |
| `current_user_can( 'edit_posts' )` before editing post 42 | Contributors have it, and it says nothing about post 42 |
| `current_user_can( 'edit_post' )` without an ID | Always false, and triggers a "doing it wrong" notice |
| Hidden menu, button or meta box only | The handler behind it is still open |
| `'permission_callback' => '__return_true'` on a write route | Public write access |
| `check_ajax_referer()` only | A nonce proves intent, not permission |

Check every entry point: `admin_post_*`, `wp_ajax_*`, REST routes, `admin_init` handlers, `load-*` screens, shortcodes and blocks that show private data, and file downloads. `admin_init` runs for logged-out requests to `admin-ajax.php` and `admin-post.php`, so code there needs its own check.

## 3. Check the object, not only the type

```php
if ( ! current_user_can( 'edit_post', $post_id ) ) {
	return new WP_Error( 'acme_forbidden', __( 'You cannot edit this item.', 'acme' ), array( 'status' => rest_authorization_required_code() ) );
}
```

`edit_post`, `delete_post`, `read_post`, `edit_user`, `edit_term` and `edit_comment` are meta capabilities. WordPress maps them to real ones from the author, status and post type. They return false for a missing object. For data in your own table, write the owner check yourself and put it in one function.

`current_user_can()` looks at the current user, and cron and WP-CLI usually have none. Pass the user explicitly with `user_can( $user_id, ... )` in background work.

## 4. Give a post type its own capabilities

By default a custom post type uses `edit_posts`, so every editor can edit your invoices even with `public => false`. Separate them:

```php
register_post_type( 'acme_invoice', array(
	'public'          => false,
	'show_ui'         => true,
	'capability_type' => array( 'acme_invoice', 'acme_invoices' ),
	'map_meta_cap'    => true,
) );
```

After this, nobody has the new capabilities, administrators included. The menu disappears until you grant them (step 5). Grant at least `edit_acme_invoices`, `edit_others_acme_invoices`, `publish_acme_invoices`, `read_private_acme_invoices`, `edit_published_acme_invoices` and the matching `delete_` ones. Creating posts uses `edit_acme_invoices` unless you map `create_posts` separately.

For a settings screen, set the `capability` in `add_menu_page()`, and also filter `option_page_capability_{$option_page}`. Otherwise saving still needs `manage_options`.

## 5. Roles live in the database

`add_role()` and `add_cap()` write to the `{prefix}user_roles` option. Consequences:

- Do not run them on every request. Use activation plus a version check, because activation hooks do not run on update or deploy.
- `add_role()` does nothing when the role already exists. Changing the array in code later has no effect.
- Removing a line from code does not remove the capability. Call `remove_cap()`.
- Deleting a role leaves its users with no role. Move them first.

```php
add_action( 'admin_init', function () {
	if ( 3 === (int) get_option( 'acme_caps_version' ) ) {
		return;
	}
	add_role( 'acme_accounts', 'Accounts', array( 'read' => true ) );
	$grants = array(
		'administrator' => array( 'edit_acme_invoices', 'edit_others_acme_invoices', 'publish_acme_invoices' ),
		'acme_accounts' => array( 'edit_acme_invoices', 'publish_acme_invoices' ),
	);
	foreach ( $grants as $role_name => $caps ) {
		$role = get_role( $role_name );
		if ( ! $role ) {
			continue;
		}
		foreach ( $caps as $cap ) {
			$role->add_cap( $cap );
		}
	}
	update_option( 'acme_caps_version', 3 );
} );
```

Clean up in `uninstall.php`, not on deactivation.

Prefer adding a capability to a role over adding it to single users: per-user capabilities are invisible in the admin screens. `add_cap( $cap, false )` on a user is an explicit denial that overrides the role.

## 6. Dangerous grants

These are close to full control. Do not give them to staff or client roles without saying so plainly:

- `edit_users`, `promote_users`, `create_users`: can lead to an administrator account. If shop or office staff must manage users, restrict the roles they can assign with the `editable_roles` filter, and block editing administrators through `map_meta_cap`.
- `manage_options`: can open registration and set the default role to administrator.
- `unfiltered_html`: can store scripts that run for an administrator. Editors have it on a single site. On multisite only super admins do.
- `install_plugins`, `edit_plugins`, `edit_themes`, `update_plugins`: run code.

On multisite, `edit_users` and plugin management map to network capabilities, so a site administrator is refused. That is by design.

## 7. Verify

```bash
wp role list
wp cap list acme_accounts
wp user list --role=administrator --fields=ID,user_login,user_registered
wp user list-caps 12
wp eval 'var_dump( user_can( 12, "edit_post", 345 ) );'
```

A missing capability after deploy usually means the version check did not run, or roles were copied from another database with a different table prefix: the option name must match the prefix, and so must the `{prefix}capabilities` user meta key.

Test each "no" in the matrix by sending the request directly (REST or `admin-post.php`) while logged in as that role. A hidden button proves nothing. For automated versions, write one test per role that asserts 401, 403 or 200.

## Report

Give the matrix, the checks added or changed with file and line, what each open entry point allowed and to whom, and how to undo role changes. Export the roles option before editing a live site, and get approval before changing or removing real users' roles.
