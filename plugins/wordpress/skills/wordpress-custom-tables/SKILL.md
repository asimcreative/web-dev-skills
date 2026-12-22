---
name: wordpress-custom-tables
description: Decides when a WordPress plugin needs its own database table, then creates and upgrades it safely with dbDelta, a schema version, prepared queries and uninstall cleanup. Use when posts and meta are too slow or awkward for the data, when dbDelta does not add a column or runs ALTER on every load, a table is missing after an update or on multisite, or for logs, bookings, stats and queues. For general MySQL design use the database skills.
license: MIT
---

# WordPress custom tables

`dbDelta()` looks like a migration tool but is a fragile text parser. It changes some things silently, ignores others, and reports success either way. Know its limits, and read the database afterwards.

## 1. Is a table justified?

Use posts, meta, terms or options when the data needs editing screens, revisions, REST, search or export. A table is right when:

- Rows grow fast or without limit: logs, events, bookings, analytics, queues.
- You filter, sort or sum by several columns, which `wp_postmeta` cannot index.
- Rows have a fixed shape and relations to other rows.

You then own everything core would give you: admin screens, REST, privacy export and erase, uninstall, multisite, and backups that include the table.

## 2. Schema rules that dbDelta needs

```php
<?php
function acme_bookings_schema(): string {
	global $wpdb;
	$table   = $wpdb->prefix . 'acme_bookings';
	$collate = $wpdb->get_charset_collate();

	return "CREATE TABLE {$table} (
  id bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  event_id bigint(20) unsigned NOT NULL,
  user_id bigint(20) unsigned NOT NULL DEFAULT '0',
  email varchar(190) NOT NULL,
  seats smallint(5) unsigned NOT NULL DEFAULT '1',
  amount decimal(10,2) NOT NULL DEFAULT '0.00',
  status varchar(20) NOT NULL DEFAULT 'pending',
  created_at datetime NOT NULL,
  PRIMARY KEY  (id),
  KEY event_status (event_id,status),
  KEY email (email)
) {$collate};";
}
```

Tested against current core and MySQL 8:

- **`CREATE TABLE`, never `CREATE TABLE IF NOT EXISTS`.** With `IF NOT EXISTS`, dbDelta reads the table name as `IF`, finds nothing to compare, and never adds new columns. It looks fine on new installs and breaks every upgrade.
- **One column or key per line.** Fields are found by splitting on new lines. A schema on one line changes nothing.
- **No comments in the statement.** A `--` line is read as a column named `--` and causes an SQL error.
- **No spaces inside type arguments:** `decimal(10, 2)` makes dbDelta run an `ALTER` on every call, because it reads the type as `decimal(10,`. Write `decimal(10,2)`. The same goes for `enum('a', 'b')`.
- **Quote defaults:** `DEFAULT '0'`. Unquoted defaults are not compared, so a later change to one is ignored.
- **Name every index** (`KEY email (email)`), and keep `PRIMARY KEY` followed by a space before the bracket. Two spaces are the old documented habit and still work.
- `varchar(190)` on indexed text columns keeps old utf8mb4 setups under the index length limit.
- Always use `$wpdb->prefix`, so multisite and custom prefixes work. Use `$wpdb->base_prefix` only for data shared by the whole network.

**What dbDelta will not do:** drop or rename columns, drop indexes, change `NULL` to `NOT NULL` or back, change unquoted defaults, or add a unique key when duplicates exist (that fails, and the error is only in `$wpdb->last_error`). Write those as explicit, versioned `ALTER TABLE` steps.

## 3. Version the schema

```php
const ACME_DB_VERSION = '3';

function acme_maybe_upgrade_db(): void {
	if ( get_option( 'acme_db_version' ) === ACME_DB_VERSION ) {
		return;
	}
	global $wpdb;
	require_once ABSPATH . 'wp-admin/includes/upgrade.php';

	dbDelta( acme_bookings_schema() );
	if ( '' !== $wpdb->last_error ) {
		error_log( 'acme dbDelta: ' . $wpdb->last_error );
		return; // Try again on the next load instead of recording success.
	}

	$table = $wpdb->prefix . 'acme_bookings';
	if ( version_compare( (string) get_option( 'acme_db_version', '0' ), '3', '<' ) ) {
		$wpdb->query( $wpdb->prepare( 'UPDATE %i SET status = %s WHERE status = %s', $table, 'confirmed', 'ok' ) );
	}

	update_option( 'acme_db_version', ACME_DB_VERSION, true );
}
add_action( 'plugins_loaded', 'acme_maybe_upgrade_db' );
```

- Run it from a version check, not only the activation hook. Updates do not activate the plugin.
- On multisite, each site has its own tables. The check above runs per site when that site loads. For a network-wide setup, loop over sites in WP-CLI.
- On a large table, `ALTER TABLE` can lock writes. Run big changes from WP-CLI or a background job, at a quiet time.
- Keep data steps (the `UPDATE`) safe to run twice.

## 4. Querying

```php
global $wpdb;
$table = $wpdb->prefix . 'acme_bookings';

$saved = $wpdb->insert(
	$table,
	array( 'event_id' => $event_id, 'email' => $email, 'seats' => $seats, 'amount' => $amount, 'created_at' => current_time( 'mysql', true ) ),
	array( '%d', '%s', '%d', '%f', '%s' )
);
if ( false === $saved ) {
	return new WP_Error( 'acme_db', __( 'Could not save the booking.', 'acme' ) );
}

$rows = $wpdb->get_results(
	$wpdb->prepare( 'SELECT id, email, seats FROM %i WHERE event_id = %d AND status = %s ORDER BY id DESC LIMIT %d', $table, $event_id, 'confirmed', 50 )
);
```

- `%i` for table and column names needs WordPress 6.2 or later. Before that, the table name comes from `$wpdb->prefix` and must never come from input.
- `insert()` returns false when a value is too long for its column, with the message "Processing the value for the following field failed". It does not cut the value. Check the return value.
- Store times in UTC (`current_time( 'mysql', true )`) and convert on display.
- `ORDER BY` and column names from a request need an allow list. `LIKE` values need `$wpdb->esc_like()` before `prepare()`.
- For repeated reads, cache results in the object cache and clear on write.

## 5. Uninstall and privacy

In `uninstall.php`, drop the table only if the user agreed that deleting the plugin deletes the data:

```php
global $wpdb;
$wpdb->query( $wpdb->prepare( 'DROP TABLE IF EXISTS %i', $wpdb->prefix . 'acme_bookings' ) );
delete_option( 'acme_db_version' );
```

Repeat per site on multisite. If the table holds personal data, register a privacy exporter and eraser (`wp_privacy_personal_data_exporters` and `wp_privacy_personal_data_erasers`).

## 6. Prove it

```bash
wp db query "SHOW CREATE TABLE $(wp db prefix)acme_bookings\G"
wp eval 'require_once ABSPATH . "wp-admin/includes/upgrade.php"; print_r( dbDelta( acme_bookings_schema(), false ) );'
```

The second command must print an empty array on an up-to-date site: anything listed would be changed on every run. Then test a fresh install, an upgrade from the previous version with data in it, and a second site on multisite.

## Report

Give the schema, the version history with each step, indexes and the queries they serve, what dbDelta cannot do that was handled by hand, and uninstall behavior. Running schema changes or data updates on a live database needs a backup and the user's approval.
