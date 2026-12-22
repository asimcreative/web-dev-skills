---
name: wordpress-rest-endpoint
description: Adds custom WordPress REST API routes with real permission checks, argument schemas, correct status codes and the right authentication for each client. Use when registering a route under wp-json, when requests return rest_forbidden, rest_cookie_invalid_nonce, 401 for logged-in users, "missing the required permission_callback", a 500 from a WP_Error, or when JSON params arrive empty. For front-end form handling use wordpress-ajax-forms.
license: MIT
---

# WordPress REST endpoint

A route registered without thought is public, accepts anything, and reports every failure as a 500. Three parts decide whether it is safe: `permission_callback`, the `args` schema, and the auth method the caller uses.

## 1. Answer first

- Who calls it: JavaScript on the same site (logged in or not), a mobile app, another server?
- Who may call it, and on which object? "Logged in" is not an answer. Usually it is a capability on one item.
- Is it read-only? Reads can be cached; writes need protection against replay and abuse.
- Can a core route do it? `/wp/v2/posts`, registered meta and settings already have checks and schemas.

## 2. Register

```php
<?php
add_action( 'rest_api_init', 'acme_register_routes' );

function acme_register_routes(): void {
	register_rest_route(
		'acme/v1',
		'/events/(?P<id>\d+)/seats',
		array(
			array(
				'methods'             => WP_REST_Server::READABLE,
				'callback'            => 'acme_get_seats',
				'permission_callback' => '__return_true',
				'args'                => array(
					'id' => array( 'type' => 'integer', 'minimum' => 1, 'required' => true ),
				),
			),
			array(
				'methods'             => WP_REST_Server::EDITABLE,
				'callback'            => 'acme_update_seats',
				'permission_callback' => static fn( WP_REST_Request $request ) => current_user_can( 'edit_post', (int) $request['id'] ),
				'args'                => array(
					'id'    => array( 'type' => 'integer', 'minimum' => 1, 'required' => true ),
					'seats' => array( 'type' => 'integer', 'minimum' => 0, 'maximum' => 5000, 'required' => true ),
					'note'  => array( 'type' => 'string', 'maxLength' => 200, 'default' => '' ),
				),
			),
		)
	);
}

function acme_get_seats( WP_REST_Request $request ) {
	$post = get_post( $request['id'] );
	if ( ! $post || 'acme_event' !== $post->post_type || ! is_post_publicly_viewable( $post ) ) {
		return new WP_Error( 'acme_not_found', __( 'Event not found.', 'acme' ), array( 'status' => 404 ) );
	}
	$response = rest_ensure_response( array( 'seats' => (int) get_post_meta( $post->ID, 'acme_event_seats', true ) ) );
	$response->header( 'Cache-Control', 'public, max-age=60' );
	return $response;
}

function acme_update_seats( WP_REST_Request $request ) {
	$post = get_post( $request['id'] );
	if ( ! $post || 'acme_event' !== $post->post_type ) {
		return new WP_Error( 'acme_not_found', __( 'Event not found.', 'acme' ), array( 'status' => 404 ) );
	}
	update_post_meta( $post->ID, 'acme_event_seats', $request['seats'] );
	return rest_ensure_response( array( 'seats' => $request['seats'] ) );
}
```

- **A missing `permission_callback` does not block anything.** WordPress logs a notice and the route stays open. Write `__return_true` on purpose for public routes, so a reader can see it was a decision.
- **Check the object, not only the role.** `current_user_can( 'edit_post', $id )` covers ownership, status and custom capabilities. `edit_posts` lets an Author change anyone's event. For a missing ID, `edit_post` returns false, which gives a 403 rather than a 404. That is fine, and it does not reveal which IDs exist.
- Returning false from the permission check gives **401** for visitors and **403** for logged-in users, automatically.
- **Every `WP_Error` needs `array( 'status' => ... )`.** Without it the response is a 500.

## 3. Let the schema do the validation

With `type` set, WordPress validates and converts the value before your callback runs: `"3"` becomes `3`, `"false"` becomes `false`, an out-of-range number returns 400 `rest_invalid_param` with the field name.

**Do not add a `sanitize_callback` to a typed argument** unless you also set `'validate_callback' => 'rest_validate_request_arg'`. A custom sanitize callback replaces the default handling, and `enum`, `minimum` and `format` checks are then skipped: a value outside the enum reaches your code.

Read values with `$request['name']` or `$request->get_param()`, never from `$_POST`. JSON bodies are only parsed when the client sends `Content-Type: application/json`; without it, `get_json_params()` is null and the fields seem empty.

## 4. Authentication per client

| Caller | Method |
| --- | --- |
| JavaScript on the same site | Logged-in cookie plus the `X-WP-Nonce` header from `wp_create_nonce( 'wp_rest' )` |
| Another server or an app | Application Passwords over HTTPS (Basic auth), with a user that has only the needed role |
| Public data | No auth, read-only, with a rate limit if it is costly |

**A cookie without the nonce counts as logged out.** The request runs as user 0, so it gets 401 on protected routes, and public routes quietly return the visitor version. A wrong nonce gives `rest_cookie_invalid_nonce` (403). In scripts, `@wordpress/api-fetch` adds the nonce when the page enqueued `wp-api-fetch`; with plain `fetch`, pass it from PHP:

```php
wp_add_inline_script( 'acme-app', 'window.acmeApi = ' . wp_json_encode( array( 'root' => esc_url_raw( rest_url( 'acme/v1/' ) ), 'nonce' => wp_create_nonce( 'wp_rest' ) ) ) . ';', 'before' );
```

A nonce printed into a cached page goes stale. Do not cache pages that embed one for logged-in users.

## 5. Public endpoints

- Return only what a visitor may see. Filter by status and password protection yourself.
- Limit list sizes (`per_page` with a `maximum`, as core uses 100).
- A route that sends email, calls a paid API or writes data needs a rate limit (a transient keyed by IP or user) and, for anonymous use, spam protection. See wordpress-ajax-forms.
- Cross-site browser calls need CORS headers only if the user really needs another origin. Since 7.2, allowed methods can be changed with the `rest_allowed_cors_methods` filter.

## 6. Prove it

```bash
curl -s -o /dev/null -w "%{http_code}\n" https://example.test/wp-json/acme/v1/events/123/seats
curl -s -X POST -H 'Content-Type: application/json' -d '{"seats":10}' -w "\n%{http_code}\n" https://example.test/wp-json/acme/v1/events/123/seats
curl -s -X POST -u 'editor:app-password' -H 'Content-Type: application/json' -d '{"seats":-1}' https://example.test/wp-json/acme/v1/events/123/seats
```

Expect 200, then 401, then 400 naming `seats`. Also test: Author on someone else's event (403), unknown ID, wrong types, a value outside the enum, and `/wp-json/acme/v1` to see what the index reveals.

## Report

List each route and method, who can call it and how that is checked, the argument limits, status codes, caching headers, and anything public. Calling write routes against a live site, or creating Application Passwords there, needs the user's approval.
