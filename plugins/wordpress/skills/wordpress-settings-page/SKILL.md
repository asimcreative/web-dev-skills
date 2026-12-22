---
name: wordpress-settings-page
description: Builds a plugin or theme admin settings screen with the Settings API, one stored option, sanitizing, capability checks and REST access. Use when adding a settings page, when saving gives "The options page is not in the allowed options list", "Sorry, you are not allowed to manage options", a checkbox will not turn off, saved notices do not show, or values reset. For per-post data use wordpress-meta-custom-fields.
license: MIT
---

# WordPress settings page

Most settings bugs come from three facts of `options.php`: it only accepts registered groups, it sends `null` for fields that were not posted, and it runs your sanitize callback more than once. Design around them.

## 1. Plan the storage

- **One option holding an array** for all settings of a plugin, named with the plugin prefix. Twenty separate options mean twenty rows and twenty registrations.
- **Autoload** only if the value is read on most front-end pages. Pass `false` for anything large or admin-only.
- **Secrets** (API keys) are stored in plain text and visible to every administrator and every database backup. Allow a `wp-config.php` constant to override them, and never show them back in full.
- Who may change them: `manage_options` by default. A store manager role needs a filter (step 4).

## 2. Register on admin_init and rest_api_init

```php
<?php
const ACME_OPTION = 'acme_alerts_settings';

function acme_alerts_defaults(): array {
	return array(
		'enabled'   => false,
		'threshold' => 5,
		'sender'    => '',
	);
}

function acme_alerts_register_setting(): void {
	register_setting(
		'acme_alerts',
		ACME_OPTION,
		array(
			'type'              => 'object',
			'default'           => acme_alerts_defaults(),
			'sanitize_callback' => 'acme_alerts_sanitize',
			'show_in_rest'      => array(
				'schema' => array(
					'type'       => 'object',
					'properties' => array(
						'enabled'   => array( 'type' => 'boolean' ),
						'threshold' => array( 'type' => 'integer', 'minimum' => 1, 'maximum' => 100 ),
						'sender'    => array( 'type' => 'string', 'format' => 'email' ),
					),
				),
			),
		)
	);
}
add_action( 'admin_init', 'acme_alerts_register_setting' );
add_action( 'rest_api_init', 'acme_alerts_register_setting' );

function acme_alerts_sanitize( $input ): array {
	$input = is_array( $input ) ? $input : array();
	$clean = acme_alerts_defaults();

	$clean['enabled']   = ! empty( $input['enabled'] );
	$clean['threshold'] = min( 100, max( 1, absint( $input['threshold'] ?? 5 ) ) );
	$clean['sender']    = sanitize_email( $input['sender'] ?? '' );

	if ( '' !== ( $input['sender'] ?? '' ) && '' === $clean['sender'] ) {
		add_settings_error( ACME_OPTION, 'acme_alerts_sender', __( 'The sender email is not valid.', 'acme' ) );
	}
	return $clean;
}
```

- **Build the result from defaults.** Fields not posted arrive missing, and an unchecked checkbox sends nothing, so `! empty()` is how it turns off. If no field of the group is posted at all, the callback receives `null`.
- **The callback can run more than once per save**: on the first save it runs through both `update_option()` and `add_option()`, and REST saves call it too. Keep it free of side effects: no emails, no API calls, no counters.
- **"Not in the allowed options list"** means `register_setting()` did not run for that group in the `options.php` request. Usually it was hooked to `admin_menu` or wrapped in a check for the current screen.
- `show_in_rest` exposes the setting to users who can manage options at `/wp-json/wp/v2/settings`. Leave it off for secrets.

## 3. The page

```php
<?php
add_action(
	'admin_menu',
	static function (): void {
		add_options_page( __( 'Stock alerts', 'acme' ), __( 'Stock alerts', 'acme' ), 'manage_options', 'acme-alerts', 'acme_alerts_render_page' );
	}
);

function acme_alerts_render_page(): void {
	if ( ! current_user_can( 'manage_options' ) ) {
		return;
	}
	$options = wp_parse_args( (array) get_option( ACME_OPTION, array() ), acme_alerts_defaults() );
	?>
	<div class="wrap">
		<h1><?php echo esc_html( get_admin_page_title() ); ?></h1>
		<form action="options.php" method="post">
			<?php settings_fields( 'acme_alerts' ); ?>
			<table class="form-table" role="presentation">
				<tr>
					<th scope="row"><label for="acme-threshold"><?php esc_html_e( 'Alert below', 'acme' ); ?></label></th>
					<td><input id="acme-threshold" name="<?php echo esc_attr( ACME_OPTION ); ?>[threshold]" type="number" min="1" max="100" value="<?php echo esc_attr( (string) $options['threshold'] ); ?>"></td>
				</tr>
				<tr>
					<th scope="row"><?php esc_html_e( 'Alerts', 'acme' ); ?></th>
					<td><label><input name="<?php echo esc_attr( ACME_OPTION ); ?>[enabled]" type="checkbox" value="1" <?php checked( $options['enabled'] ); ?>> <?php esc_html_e( 'Send stock alerts', 'acme' ); ?></label></td>
				</tr>
			</table>
			<?php submit_button(); ?>
		</form>
	</div>
	<?php
}
```

- `settings_fields()` prints the group, the nonce and the referer. Without it, saving fails the nonce check.
- **Saved and error notices** appear automatically only on pages under **Settings**. A top-level or submenu page elsewhere must call `settings_errors( ACME_OPTION )` itself, above the form.
- `add_settings_section()` and `add_settings_field()` with `do_settings_sections()` are fine when other plugins should add fields. For a fixed form, plain markup as above is easier to read.
- Every field must be part of the same group, or its value is lost on save.

## 4. Let another role save

The menu capability only controls who sees the page. `options.php` checks again:

```php
add_filter( 'option_page_capability_acme_alerts', static fn() => 'manage_woocommerce' );
```

Use the same capability in `add_options_page()` / `add_submenu_page()`.

## 5. Reading settings

```php
$settings = wp_parse_args( (array) get_option( ACME_OPTION, array() ), acme_alerts_defaults() );
```

The registered default is only returned when the option does not exist. After an update that adds a key, old sites miss it, so always merge with defaults. `update_option( 'name', false )` on an option that does not exist does nothing and returns false.

## 6. Prove it

```bash
wp option get acme_alerts_settings --format=json
wp eval 'var_dump( wp_load_alloptions()["acme_alerts_settings"] ?? "not autoloaded" );'
```

Save with every checkbox cleared, with a bad email, and with a number out of range. Then log in as Editor and open the page URL directly: it must refuse. Check REST: `GET /wp-json/wp/v2/settings` as an administrator.

## Report

List the option name, its keys with defaults and limits, autoload choice, required capability, whether it is exposed in REST, and how secrets are handled. Changing or deleting live options needs the user's approval.
