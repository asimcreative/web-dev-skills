---
name: wordpress-escape-sanitize
description: Fixes missing or wrong escaping, sanitizing, unslashing and nonces in WordPress plugins and themes. Use when Plugin Check or PHPCS reports EscapeOutput, ValidatedSanitizedInput or NonceVerification, when saved text gains or loses backslashes, when a form shows "The link you followed has expired", when XSS is reported, or when code prints request, meta or option values. For who may do an action, use wordpress-capabilities-roles.
license: MIT
---

# WordPress escaping, sanitizing and nonces

Most reports are not about a missing function but the wrong one, or the right one in the wrong place. Trace each value from where it enters to every place it is printed, and fix each end by its own rule.

## 1. Trace before editing

```bash
grep -rnE '\$_(GET|POST|REQUEST|COOKIE|SERVER|FILES)|php://input|get_query_var' --include='*.php' .
grep -rnE '\b(echo|print|printf|_e|_ex)\b|<\?=' --include='*.php' .
grep -rnE '\$wpdb->(query|get_[a-z]+)\(' --include='*.php' .
```

Exclude `vendor` and `node_modules`. For each value write down source, storage and output context. Data from meta, options, imports and remote APIs is untrusted at output, even when your own form sanitized it.

## 2. Entry: unslash, then sanitize

WordPress adds slashes to `$_GET`, `$_POST`, `$_COOKIE`, `$_REQUEST` and `$_SERVER`. Unslash first, sanitize second, once each. REST parameters arrive without slashes, so do not unslash them.

```php
$note = isset( $_POST['note'] ) ? sanitize_textarea_field( wp_unslash( $_POST['note'] ) ) : '';
```

Pick by what the value means:

| Value | Use | Trap |
| --- | --- | --- |
| One of a fixed set | `in_array( $v, $allowed, true )` | `sanitize_key()` alone accepts any slug |
| Plain text | `sanitize_text_field()` | Deletes `%` plus two hex digits: `50%20off` becomes `50off`. Turns `a < b` into `a &lt; b` |
| Limited HTML | `wp_kses( $v, $tags )` | `wp_kses_post()` still allows `style` with `position:fixed` |
| Password, API key, JSON, code | Validate the format, do not "clean" it | Text sanitizers silently change it |
| ID | `absint()` | `-5` becomes 5, so check the object exists |
| URL to store | `esc_url_raw()` | Pass a protocol list to allow only `https` |
| Array | `map_deep()`, or key by key | `sanitize_text_field()` returns an empty string for an array |

Validate and reject when a wrong value matters (email, amount, date). Silent cleaning stores something the user never typed.

## 3. Storage: who removes slashes

This causes the "backslashes vanish" and "backslashes multiply" bugs:

| Function | Expects |
| --- | --- |
| `update_post_meta()`, `update_user_meta()`, `update_term_meta()`, `wp_insert_post()`, `wp_update_post()` | Slashed data; they unslash |
| `update_option()`, `set_transient()`, `$wpdb->insert()`, `$wpdb->update()` | Unslashed data |

So JSON or a Windows path saved to meta needs `wp_slash()`:

```php
update_post_meta( $post_id, 'acme_layout', wp_slash( wp_json_encode( $layout ) ) );
update_option( 'acme_layout', wp_json_encode( $layout ) );
```

Without it, `{"a":"b\"c"}` is stored in meta as `{"a":"b"c"}` and no longer parses.

## 4. Output: escape late, by context

| Context | Use |
| --- | --- |
| Between tags | `esc_html()` |
| Quoted attribute | `esc_attr()`. It does not make an unquoted attribute, `onclick` or `style` safe |
| `href`, `src`, `action` | `esc_url()`. `esc_attr()` lets `javascript:` through |
| Rich text | `wp_kses_post()` |
| Tag name | An allow list. No escaping function helps |
| Data for a script | `wp_json_encode()` as below |
| CSV cell | Prefix values starting with `=`, `+`, `-` or `@` with a quote |

`esc_html()` and `esc_attr()` do not double-encode existing entities: `&lt;` stays `&lt;`. To show the literal text of an entity, use `esc_textarea()` or `htmlspecialchars()`.

Escape translated strings (`esc_html__()`) and escape `printf` arguments separately. Escape the finished value, never a string already joined with markup.

Script data must not be able to close the tag:

```php
wp_add_inline_script(
	'acme-app',
	'window.acmeData = ' . wp_json_encode( $data, JSON_HEX_TAG | JSON_UNESCAPED_SLASHES ) . ';',
	'before'
);
```

`JSON_HEX_TAG` also covers `<!--`, which the default slash escaping does not. Never build JavaScript with `esc_js()` and string joining.

If output must stay unescaped (trusted SVG, HTML built from escaped parts), say why in the `phpcs:ignore` comment. An ignore without a reason is a finding.

## 5. SQL

Use `$wpdb->prepare()` with `%i` for table and column names (WordPress 6.2+), `%d`, `%f`, `%s` without quotes, and `esc_like()` before `LIKE`. `ORDER BY ... ASC|DESC` cannot be a placeholder: map it through an allow list. `esc_sql()` outside quotes protects nothing.

## 6. Nonces

A nonce proves the request came from a page your site gave this user. It never proves permission, so every handler needs both checks.

```php
add_action( 'admin_post_acme_delete_note', function () {
	$note_id = isset( $_POST['note_id'] ) ? absint( $_POST['note_id'] ) : 0;
	check_admin_referer( 'acme_delete_note_' . $note_id );
	if ( ! current_user_can( 'delete_post', $note_id ) ) {
		wp_die( esc_html__( 'You are not allowed to do this.', 'acme' ), 403 );
	}
	wp_trash_post( $note_id );
	wp_safe_redirect( admin_url( 'edit.php?post_type=acme_note' ) );
	exit;
} );
```

- Put the object ID in the action, so a nonce for item 42 does not work for item 43.
- Check before any work. `check_admin_referer()` stops the request on failure; `wp_verify_nonce()` only returns `false`, so an ignored result protects nothing.
- A nonce lives 12 to 24 hours. On a cached page, visitors receive an old one and see "expired" or 403. Fetch it from an uncached endpoint, or exclude the page from the cache.
- All logged-out visitors share the same nonce for an action. It is not spam protection.
- Do not add a nonce to a read-only `GET` filter only to silence PHPCS. Sanitize it, and explain the ignore.

## 7. Prove it

```bash
vendor/bin/phpcs --standard=WordPress-Extra --sniffs=WordPress.Security.EscapeOutput,WordPress.Security.ValidatedSanitizedInput,WordPress.Security.NonceVerification,WordPress.DB.PreparedSQL .
```

Then save these in every field on a test site, and view each screen that prints them (front end, admin list, edit form, email, export):

```text
"><svg onload=alert(1)>
O'Brien \ C:\new & "quotes" 50%20off
```

The first must appear as text. The second must come back unchanged after saving twice, except where the chosen sanitizer changes it on purpose. Submit each form without the nonce, and as a user without the capability: both must fail and change nothing.

## Report

List each finding with file and line, source, output context, who can exploit it (visitor, subscriber, editor), and the fix. Separate real holes from coding standard noise. If bad data may already be stored, say which rows to check. Ask before rewriting stored data on a live site.
