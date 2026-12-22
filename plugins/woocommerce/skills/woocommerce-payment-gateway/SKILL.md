---
name: woocommerce-payment-gateway
description: Builds or reviews a custom WooCommerce payment gateway with redirect or on-site payment, verified callbacks, refunds and block checkout support. Use when connecting a bank, wallet or local provider to WooCommerce, when orders stay "Pending payment" after the customer paid, when orders are marked paid without money, when a gateway is missing from the checkout block, or when refunds from the order screen fail. For choosing a provider or a non-WooCommerce app, use a payment-provider skill.
license: MIT
---

# WooCommerce payment gateway

A gateway that works in a demo usually trusts the browser. The customer closes the tab, comes back twice, or edits the return URL, and the order status no longer matches the money. The server callback and a status lookup are the real gateway; the checkout form is the small part.

## 1. Learn the facts first

- Read the provider's current docs for: how a payment is created, how a callback is signed, whether there is a **status inquiry** call, refund support, test credentials and callback retry rules. No status inquiry and no signature means payments cannot be verified. Stop and tell the user.
- Amount format: minor units, two decimals, or whole rupees. This is a classic integration bug.
- Does an official or well-kept plugin already exist? If yes, recommend it. A custom gateway is security code that someone must maintain.
- Never let card numbers touch the store's server. Use the provider's hosted page or hosted fields.

## 2. Decide the state map before the code

| Provider says | Order action |
| --- | --- |
| Paid, and amount, currency and order match | `$order->payment_complete( $txn_id )` |
| Paid, but the amount or currency differs | `on-hold` with a note; a person decides |
| Pending or unknown | Keep `pending`, look it up again later |
| Accepted, settles later (bank transfer, voucher) | `on-hold` |
| Declined | `failed`, so the customer can pay again |
| Paid, but the order is already paid | Note only; if the transaction ID differs, alert: the customer paid twice |

`payment_complete()` changes the order only from pending, on-hold, failed or cancelled. That makes a repeated callback harmless. Do not write your own `update_status( 'processing' )`, which skips the transaction ID and the hooks other plugins need.

## 3. The gateway class

```php
class Acme_Pay_Gateway extends WC_Payment_Gateway {

	public function __construct() {
		$this->id                 = 'acme_pay';
		$this->method_title       = 'Acme Pay';
		$this->method_description = 'Redirects to the Acme Pay hosted page.';
		$this->has_fields         = false;
		$this->supports           = array( 'products', 'refunds' );
		$this->init_form_fields();
		$this->init_settings();
		$this->title       = $this->get_option( 'title' );
		$this->description = $this->get_option( 'description' );
		add_action( 'woocommerce_update_options_payment_gateways_' . $this->id, array( $this, 'process_admin_options' ) );
	}

	public function process_payment( $order_id ) {
		$order   = wc_get_order( $order_id );
		$session = Acme_Pay_Client::create_session( $order );
		if ( is_wp_error( $session ) ) {
			wc_get_logger()->error( $session->get_error_message(), array( 'source' => 'acme-pay', 'order' => $order_id ) );
			wc_add_notice( __( 'The payment could not be started. Please try again.', 'acme-pay' ), 'error' );
			return array( 'result' => 'failure' );
		}
		$order->update_meta_data( '_acme_pay_session', $session['id'] );
		$order->save();
		return array( 'result' => 'success', 'redirect' => $session['url'] );
	}
}
```

`Acme_Pay_Client` stands for your own small class around the provider's API. `init_form_fields()` still has to define the settings.

- Save the provider's session or payment ID **before** the redirect. Without it, a lost callback cannot be repaired.
- WooCommerce reuses the same order when a customer retries. Look up the saved session first; if it is already paid, complete the order instead of charging again. Send an idempotency key built from the order ID and attempt number when the provider accepts one.
- Use `wp_remote_post()` with a timeout. After a timeout the payment may still have been created, so treat it as unknown, not as failed.
- Do not empty the cart before payment is confirmed, or a declined customer loses it.

## 4. The callback

Register it outside the gateway class, because gateways are not always loaded on this request. The URL is `WC()->api_request_url( 'acme_pay' )`.

```php
add_action( 'woocommerce_api_acme_pay', 'acme_pay_callback' );

function acme_pay_callback() {
	$raw       = file_get_contents( 'php://input' );
	$signature = isset( $_SERVER['HTTP_X_ACME_SIGNATURE'] ) ? sanitize_text_field( wp_unslash( $_SERVER['HTTP_X_ACME_SIGNATURE'] ) ) : '';
	$expected  = hash_hmac( 'sha256', $raw, ACME_PAY_SECRET );
	if ( ! hash_equals( $expected, $signature ) ) {
		wp_send_json( array( 'error' => 'bad signature' ), 401 );
	}

	$event  = json_decode( $raw, true );
	$remote = Acme_Pay_Client::get_payment( (string) ( $event['payment_id'] ?? '' ) );
	if ( is_wp_error( $remote ) ) {
		wp_send_json( array( 'error' => 'lookup failed' ), 503 );
	}

	$order = wc_get_order( absint( $remote['reference'] ) );
	if ( ! $order || 'acme_pay' !== $order->get_payment_method() ) {
		wp_send_json( array( 'error' => 'unknown order' ), 404 );
	}
	if ( 'paid' !== $remote['status'] || $order->is_paid() ) {
		wp_send_json( array( 'ok' => true ) );
	}

	$due = (int) round( (float) $order->get_total() * 100 );
	if ( (int) $remote['amount'] !== $due || $remote['currency'] !== $order->get_currency() ) {
		$order->update_status( 'on-hold', 'Acme Pay: amount or currency does not match.' );
	} else {
		$order->payment_complete( $remote['id'] );
	}
	wp_send_json( array( 'ok' => true ) );
}
```

The header name, algorithm and field names above are examples. Take the real ones from the provider. If the provider signs a list of fields instead of the raw body, follow its exact order and encoding. Where the state map asks for more (declined, paid twice), add those branches before the early return.

The return page calls the same lookup and never believes the query string. Then add a safety net: an Action Scheduler job that checks `pending` orders older than 15 minutes against the provider. Unpaid checkout orders are cancelled after the hold-stock time (60 minutes by default), and a customer may pay at minute 61. `payment_complete()` revives a cancelled order, so check stock and alert someone.

## 5. Refunds

```php
public function process_refund( $order_id, $amount = null, $reason = '' ) {
	$order  = wc_get_order( $order_id );
	$result = Acme_Pay_Client::refund( $order->get_transaction_id(), $amount, $order->get_currency() );
	if ( is_wp_error( $result ) ) {
		return $result;
	}
	$order->add_order_note( sprintf( 'Refunded %s through Acme Pay, reference %s.', $amount, $result['id'] ) );
	return true;
}
```

Return the `WP_Error`, not `false`, so staff see the reason. For refunds made in the provider's dashboard, the callback creates the record with `wc_create_refund()` and `refund_payment => false`. Store the provider's refund ID and skip any you already have.

## 6. Block checkout

Without this step the gateway is missing from the Checkout block. Extend `Automattic\WooCommerce\Blocks\Payments\Integrations\AbstractPaymentMethodType`, register it on `woocommerce_blocks_payment_method_type_registration`, and call `registerPaymentMethod()` in the browser with the **same** name as the PHP `id`. `process_payment()` is reused as it is. `canMakePayment` only hides the option; repeat the rule in PHP `is_available()`.

## Test list

Success, decline, closed tab after paying, callback before return, the same callback sent three times, a changed amount, a bad signature, provider timeout, retry after failure, full and partial refund, and both checkouts. Read the order notes after each one.

## Report

Give the state map, callback URL to register, where secrets are stored (constants or settings, never the repository), test results per case, and what the provider could not confirm. Live keys, the first real charge, and any refund need the user's approval.
