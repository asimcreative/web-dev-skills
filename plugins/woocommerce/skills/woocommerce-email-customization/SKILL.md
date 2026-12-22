---
name: woocommerce-email-customization
description: Changes WooCommerce order emails through hooks, settings or overrides so that they render in Gmail and Outlook, and fixes emails that never arrive. Use when adding tracking, bank details or a logo to order emails, when customers get no order confirmation, when emails land in spam, look broken on a phone or are clipped by Gmail, or when a custom WC_Email never sends. For new order statuses that need an email, see woocommerce-order-statuses too.
license: MIT
---

# WooCommerce email customization

"The email is wrong" is one of three separate problems: it was never triggered, it was sent but not delivered, or it was delivered and looks bad. Find out which before editing a template.

## 1. Locate the failure

1. Is the email enabled in WooCommerce > Settings > Emails, and did the order make a move that triggers it? "New order" goes to the store, not to the customer.
2. Did WordPress hand it over? Log every attempt for a day:

```php
add_action( 'woocommerce_email_sent', static function ( $sent, $email_id, $email ) {
	$order_id = $email->object instanceof WC_Order ? $email->object->get_id() : 0;
	wc_get_logger()->info(
		sprintf( '%s order=%d accepted=%s', $email_id, $order_id, $sent ? 'yes' : 'no' ),
		array( 'source' => 'acme-email' )
	);
}, 10, 3 );
```

3. Did the mail provider accept and deliver it? Look in the provider's log for the address.

| Finding | Cause | Go to |
| --- | --- | --- |
| No log line | Not triggered, disabled, or empty recipient | Step 2 |
| `accepted=no` | Mail transport is broken | Step 5 |
| `accepted=yes`, provider has no record | The host's own mail function dropped it | Step 5 |
| Provider says delivered | Spam folder or a typo in the address | Step 5 |
| Received, looks wrong | Markup | Step 4 |

`wp_mail()` returning true means "handed over", never "delivered".

## 2. Not triggered

- Payment never completed, so the order stayed `pending`. No customer email is due. Fix the payment callback.
- The status move is not in the list that sends email (custom statuses, or processing reached from a custom status).
- A filter `woocommerce_email_enabled_{id}` or `woocommerce_email_recipient_{id}` returns false or an empty string.
- Code changed the status in the database directly. Emails need `$order->update_status()`.
- Deferred sending is on and Action Scheduler is stuck. Look at WooCommerce > Status > Scheduled Actions.

## 3. Choose the lightest way to change it

| Change | Method |
| --- | --- |
| Logo, colours, footer, subject, heading, extra text | Email settings; no code |
| Add a block of text or tracking | Hook inside the email |
| Add a row of order data | `woocommerce_email_order_meta_fields` |
| Change CSS | `woocommerce_email_styles` |
| Rearrange the whole layout | Override in `yourtheme/woocommerce/emails/` |
| A new message at a new moment | A `WC_Email` class |

Overrides go out of date with new releases, so use a hook where one exists. Recent versions also contain an opt-in block-based email editor. If the store has it on, edit there and check whether an old override still has any effect.

```php
add_action( 'woocommerce_email_before_order_table', static function ( $order, $sent_to_admin, $plain_text, $email = null ) {
	if ( $sent_to_admin || ! $email || 'customer_completed_order' !== $email->id ) {
		return;
	}
	$number = $order->get_meta( '_acme_tracking' );
	if ( '' === $number ) {
		return;
	}
	$url = 'https://track.example.com/?n=' . rawurlencode( $number );
	if ( $plain_text ) {
		echo "\n" . esc_html( $number ) . "\n" . esc_url_raw( $url ) . "\n";
		return;
	}
	printf( '<p>%s <a href="%s">%s</a></p>', esc_html__( 'Tracking number:', 'acme' ), esc_url( $url ), esc_html( $number ) );
}, 10, 4 );
```

Check `$email->id`, or the block appears in all order emails, including the refund notice. Handle `$plain_text`, or plain emails show raw HTML.

## 4. Markup that survives mail clients

- Use tables for layout, about 600 px wide, with one column on a phone. Classic Outlook on Windows ignores flexbox and grid.
- WooCommerce moves the CSS inline for you. Media queries stay in the `<style>` tag, which some clients drop, so the layout must work without them.
- Keep the HTML below about 100 KB. Gmail clips longer messages and hides the footer.
- Use absolute HTTPS image URLs, with `width`, `height` and `alt`. SVG and WebP are not safe everywhere; use PNG or JPEG.
- No JavaScript, no forms, no web font without a fallback. Check dark mode: a black logo on a transparent background disappears.
- Write the subject for the customer: `Your order #1042 is on its way`. No personal data in subjects.

Preview in the email settings screen first, then send real tests to Gmail, Outlook and a phone.

## 5. Delivery

1. Send through an SMTP or API mail provider. Do not use the web host's `mail()`.
2. The From address belongs to the store's domain. Never use a Gmail address or the customer's own; put the customer in `Reply-To`.
3. Publish SPF, DKIM and DMARC records for that domain. Check them with a test message: open "Show original" in Gmail and look for three passes.
4. A domain may have only one SPF record. A second one breaks both; merge the `include:` parts.
5. Start DMARC at `p=none` with reports, and tighten it after all senders pass.
6. Keep marketing mail on a separate subdomain, so a bad campaign cannot hurt order confirmations.

## 6. A new email class

Extend `WC_Email`, set `id`, `title`, `template_html`, `template_plain` and `template_base`, then add the class through `woocommerce_email_classes`. The trigger hook must end in `_notification` and its base action must be listed in `woocommerce_email_actions`. In `trigger()`, set the object and recipient, then return early if `! $this->is_enabled() || ! $this->get_recipient()`. Save a "sent" marker on the order when a second copy would confuse the customer.

## Report

State which of the three problems it was, with the log lines that prove it, the files or hooks changed, the clients checked and the DNS records still missing. Resending emails to real customers, changing DNS and switching the mail provider all need approval. On a staging copy, stop outgoing mail before testing anything.
