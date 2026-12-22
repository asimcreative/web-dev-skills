---
name: wordpress-plugin-scaffold
description: Starts a new WordPress plugin with correct headers, unique prefixes, safe loading, activation, versioned upgrades and a clean uninstall. Use when the user asks to create, bootstrap or restructure a plugin, turn functions.php snippets into a plugin, or when activation gives a fatal error, "headers already sent" or "translation loading was triggered too early". To audit finished code use wordpress-plugin-review.
license: MIT
---

# WordPress plugin scaffold

Most plugin trouble is built in on day one: generic names that collide, setup work that only runs on activation and never on update, and data left behind after deletion. Settle those before writing features.

## 1. Decide with the user

- **Slug.** It becomes the folder, the main file and the text domain. On WordPress.org it can never change after approval, and it may not begin with someone else's product name.
- **Prefix or namespace.** At least 4 characters and unique to the plugin. Two and three letter prefixes collide. `wp_`, `_` and `__` belong to core.
- **Lowest WordPress and PHP versions.** Pick from what the target sites run. Every newer function you use raises the floor.
- **What data it stores** and what must happen to that data on deletion.
- **Whether it needs to be a plugin at all.** Content types and business rules belong in a plugin. Styling and templates belong in the theme.

## 2. Keep the layout small

```text
acme-stock-alerts/
  acme-stock-alerts.php   headers, constants, hooks only
  uninstall.php           deletes stored data
  readme.txt              only for WordPress.org
  src/                    classes
  assets/                 css, js
  languages/              only if you ship translations
```

Do not generate empty folders, a loader class or a settings page nobody asked for. Add them when a feature needs them.

## 3. Main file

```php
<?php
/**
 * Plugin Name:       Acme Stock Alerts
 * Description:       Emails customers when a product is back in stock.
 * Version:           1.0.0
 * Requires at least: 6.6
 * Requires PHP:      8.1
 * Author:            Acme
 * License:           GPL-2.0-or-later
 * License URI:       https://www.gnu.org/licenses/gpl-2.0.html
 * Text Domain:       acme-stock-alerts
 */

namespace Acme\StockAlerts;

defined( 'ABSPATH' ) || exit;

const VERSION = '1.0.0';
const FILE    = __FILE__;

spl_autoload_register(
	static function ( string $class_name ): void {
		$prefix = __NAMESPACE__ . '\\';
		if ( ! str_starts_with( $class_name, $prefix ) ) {
			return;
		}
		$path = __DIR__ . '/src/' . str_replace( '\\', '/', substr( $class_name, strlen( $prefix ) ) ) . '.php';
		if ( is_readable( $path ) ) {
			require $path;
		}
	}
);

register_activation_hook( __FILE__, array( Installer::class, 'activate' ) );
register_deactivation_hook( __FILE__, array( Installer::class, 'deactivate' ) );

add_action( 'plugins_loaded', array( Installer::class, 'maybe_upgrade' ) );
add_action( 'init', array( Plugin::class, 'register' ) );
```

- Headers that earn their place in some projects: `Requires Plugins: woocommerce` (WordPress.org slugs only), `Update URI:` for private plugins, so a public plugin with the same slug can never overwrite it.
- Nothing except definitions and hooks at file level. No queries, no output, no translated strings.
- Calling `__()` before `init` triggers the "translation loading was triggered too early" notice. Do not translate in constants, constructors or `plugins_loaded` callbacks.
- `load_plugin_textdomain()` is not needed on current versions: WordPress loads language packs itself, and uses the `Domain Path` header for bundled files.

## 4. Activation is not an upgrade path

The activation hook does **not** run when a plugin is updated. Anything an existing site needs must also run from a version check:

```php
<?php
namespace Acme\StockAlerts;

final class Installer {
	private const OPTION = 'acme_stock_alerts_version';

	public static function activate(): void {
		self::maybe_upgrade();
		// init has already fired in this request, so register before flushing.
		Plugin::register();
		flush_rewrite_rules();
	}

	public static function deactivate(): void {
		wp_clear_scheduled_hook( 'acme_stock_alerts_daily' );
		flush_rewrite_rules();
	}

	public static function maybe_upgrade(): void {
		$installed = (string) get_option( self::OPTION, '0' );
		if ( version_compare( $installed, VERSION, '>=' ) ) {
			return;
		}
		// Each step must be safe to run twice: two requests can arrive together.
		update_option( self::OPTION, VERSION, true );
	}
}
```

- Only flush rewrite rules if the plugin adds rewrites, and never on every load.
- Any output during activation (a notice, whitespace before `<?php`, a BOM) causes "unexpected output" and "headers already sent".
- Network activation runs the hook once, on the current site. For multisite, let the version check on each site do the setup.

## 5. Uninstall

`uninstall.php` runs with the main file **not** loaded. Constants, the autoloader and classes of the plugin do not exist there, so use literal names.

```php
<?php
defined( 'WP_UNINSTALL_PLUGIN' ) || exit;

$acme_stock_alerts_cleanup = static function (): void {
	delete_option( 'acme_stock_alerts_version' );
	delete_option( 'acme_stock_alerts_settings' );
	delete_post_meta_by_key( '_acme_stock_alerts_sent' );
};

if ( is_multisite() ) {
	foreach ( get_sites( array( 'fields' => 'ids', 'number' => 0 ) ) as $acme_stock_alerts_site ) {
		switch_to_blog( (int) $acme_stock_alerts_site );
		$acme_stock_alerts_cleanup();
		restore_current_blog();
	}
} else {
	$acme_stock_alerts_cleanup();
}
```

Deactivation must never delete data: people deactivate to debug. If the plugin holds content the user would miss (orders, entries), keep it by default and offer a "delete data on uninstall" setting.

## 6. Dependencies

Two plugins that ship different versions of one Composer library load whichever comes first, and the other one breaks. Prefer core functions (`wp_remote_get`, `wp_mail`). If a library is required, prefix its namespace at build time, and ship without dev packages (`composer install --no-dev`).

## 7. Prove it

With `WP_DEBUG` and `WP_DEBUG_LOG` on:

```bash
wp plugin activate acme-stock-alerts
wp plugin deactivate acme-stock-alerts
wp plugin activate acme-stock-alerts
wp option list --search='acme_stock_alerts*' --fields=option_name,autoload
wp plugin uninstall acme-stock-alerts --deactivate
wp option list --search='acme_stock_alerts*'
```

The last command must list nothing. `uninstall` also deletes the files, so run this on a copy. Then test an update: install the old version, replace the files without reactivating, load one page and check the stored version.

## Report

Give the file tree, the chosen slug and prefix, the lowest versions and why, every option, table and scheduled event the plugin creates, and what uninstall removes or keeps. Ask before running the uninstall test on any site with real data.
