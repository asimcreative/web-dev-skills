---
name: wordpress-ajax-forms
description: Builds front-end WordPress forms that work without JavaScript, validate on the server, resist spam and send email reliably, with optional AJAX. Use for contact, booking or signup forms, when admin-ajax returns 0 or 400, a nonce check fails on cached pages, apostrophes come through as backslashes, wp_mail returns false or mail goes to spam, or bots flood a form. For JSON APIs use wordpress-rest-endpoint.
license: MIT
---

# WordPress front-end forms

Forms fail in quiet ways: the AJAX handler is never reached, the nonce expired in a cached page, mail is "sent" but never arrives. Build the plain POST version first, then add JavaScript on top.

## 1. Choose the endpoint

| Endpoint | Good for | Note |
| --- | --- | --- |
| `admin-post.php` | Classic POST with redirect, works without JavaScript | Hooks `admin_post_{action}` and `admin_post_nopriv_{action}` |
| `admin-ajax.php` | Old code paths | Returns `0` with status 400 if no handler matches; loads the admin |
| REST route | New JavaScript code, JSON in and out | Schema validation, see wordpress-rest-endpoint |

For a new form: `admin-post.php` for the no-JavaScript path, and the same handler called by `fetch` with an `Accept: application/json` check, or a REST route.

## 2. The form

```php
<form method="post" action="<?php echo esc_url( admin_url( 'admin-post.php' ) ); ?>" class="acme-contact">
	<input type="hidden" name="action" value="acme_contact">
	<?php wp_nonce_field( 'acme_contact', 'acme_contact_nonce' ); ?>
	<input type="hidden" name="acme_started" value="<?php echo esc_attr( (string) time() ); ?>">
	<p class="acme-hp" aria-hidden="true"><label>Website <input type="text" name="acme_website" tabindex="-1" autocomplete="off"></label></p>
	<p><label for="acme-name"><?php esc_html_e( 'Name', 'acme' ); ?></label> <input id="acme-name" name="acme_name" required maxlength="100" autocomplete="name"></p>
	<p><label for="acme-email"><?php esc_html_e( 'Email', 'acme' ); ?></label> <input id="acme-email" name="acme_email" type="email" required maxlength="190" autocomplete="email"></p>
	<p><label for="acme-message"><?php esc_html_e( 'Message', 'acme' ); ?></label> <textarea id="acme-message" name="acme_message" required maxlength="5000"></textarea></p>
	<p><button type="submit"><?php esc_html_e( 'Send', 'acme' ); ?></button></p>
</form>
```

Hide `.acme-hp` with CSS (off-screen, not `display:none` only), so people never fill it and simple bots do.

## 3. The handler

```php
<?php
add_action( 'admin_post_nopriv_acme_contact', 'acme_handle_contact' );
add_action( 'admin_post_acme_contact', 'acme_handle_contact' );

function acme_handle_contact(): void {
	$back = wp_get_referer() ? wp_get_referer() : home_url( '/' );
	$fail = static function ( string $code ) use ( $back ): void {
		wp_safe_redirect( add_query_arg( 'acme_contact', $code, $back ) . '#acme-contact' );
		exit;
	};

	$nonce = isset( $_POST['acme_contact_nonce'] ) ? sanitize_key( wp_unslash( $_POST['acme_contact_nonce'] ) ) : '';
	if ( ! wp_verify_nonce( $nonce, 'acme_contact' ) ) {
		$fail( 'expired' );
	}

	$started = isset( $_POST['acme_started'] ) ? absint( $_POST['acme_started'] ) : 0;
	if ( ! empty( $_POST['acme_website'] ) || time() - $started < 3 ) {
		$fail( 'sent' ); // Look successful to bots.
	}

	$ip  = isset( $_SERVER['REMOTE_ADDR'] ) ? sanitize_text_field( wp_unslash( $_SERVER['REMOTE_ADDR'] ) ) : '';
	$key = 'acme_contact_' . md5( $ip );
	$hits = (int) get_transient( $key );
	if ( $hits >= 5 ) {
		$fail( 'slow-down' );
	}
	set_transient( $key, $hits + 1, HOUR_IN_SECONDS );

	$name    = sanitize_text_field( wp_unslash( $_POST['acme_name'] ?? '' ) );
	$email   = sanitize_email( wp_unslash( $_POST['acme_email'] ?? '' ) );
	$message = sanitize_textarea_field( wp_unslash( $_POST['acme_message'] ?? '' ) );
	if ( '' === $name || ! is_email( $email ) || '' === $message || mb_strlen( $message ) > 5000 ) {
		$fail( 'invalid' );
	}

	$sent = wp_mail(
		get_option( 'admin_email' ),
		sprintf( '[%s] Contact from %s', wp_specialchars_decode( get_bloginfo( 'name' ), ENT_QUOTES ), $name ),
		$message . "\n\n" . $email,
		array( 'Reply-To: ' . $name . ' <' . $email . '>' )
	);
	$fail( $sent ? 'sent' : 'mail-error' );
}
```

- **`$_POST` is slashed.** `O'Neil` arrives as `O\'Neil`. Always `wp_unslash()` before sanitizing.
- **The visitor's address goes in `Reply-To`, never in `From`.** Mail "from" a domain the server does not own fails SPF and DMARC and lands in spam or is refused.
- Return the user to the form with a status in the URL and show a message for each code. Keep their input on error (for example in a short transient keyed by a random token) so they do not retype it.
- `sanitize_text_field()` removes line breaks, which also blocks header injection through the name.
- `REMOTE_ADDR` behind a proxy or CDN is the proxy's address. Use the real client header only if the user confirms which proxy sets it.

## 4. Nonces on public pages

For logged-out visitors all nonces of an action are the same for everyone, and they expire after 12 to 24 hours. They add little protection on a public form, and a page cache serves an old one, so real people get "expired" a day later.

Either exclude the form page from the page cache, or fetch a fresh nonce with a small uncached request before submit. Never just remove the check on handlers that act for a **logged-in** user: there the nonce stops cross-site requests.

The honeypot, time check and rate limit above stop most bots. For heavy attacks add a challenge service, which sends visitor data to a third party, so the user must agree and the privacy policy must say so.

## 5. Add JavaScript

Send the same form with `fetch( form.action, { method: 'POST', body: new FormData( form ) } )`, and in the handler answer with `wp_send_json_success()` or `wp_send_json_error( $data, 400 )` when the request asks for JSON. Disable the button while sending, show errors next to fields, move focus to the message, and announce it with `aria-live`.

## 6. Mail that arrives

`wp_mail()` returning true only means PHP handed the message on. Ask the user how the site sends mail. Shared host `mail()` often fails silently; an SMTP or API mail plugin with SPF, DKIM and DMARC on the sending domain is the fix. Log failures:

```php
add_action( 'wp_mail_failed', static fn( WP_Error $error ) => error_log( 'acme mail: ' . $error->get_error_message() ) );
```

Saving each entry to the database before sending means nothing is lost when mail fails, but then it is personal data: decide retention and add the privacy exporter and eraser.

## 7. Prove it

Submit with JavaScript off and on, with an apostrophe and Urdu or Arabic text, with an invalid email, twice quickly, six times in an hour, with the honeypot filled, after a day on a cached page, and as a logged-in user. Check the headers of the received mail.

## Report

List the endpoint and hooks, validations and limits, spam measures, where data is stored and for how long, how mail is sent, and the test results. Sending real test mail to people, or adding a third-party challenge service, needs the user's approval.
