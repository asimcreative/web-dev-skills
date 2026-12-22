---
name: wordpress-cron-jobs
description: Builds and repairs background work in WordPress with WP-Cron, a real server cron or Action Scheduler. Use when scheduled posts show "Missed schedule", when a job never runs, runs twice or stops halfway, when Site Health reports failed or late scheduled events, when wp-cron.php causes load, or when choosing how to run imports, syncs and bulk emails. For cPanel cron syntax, use cpanel-cron-setup.
license: MIT
---

# WordPress cron jobs

WP-Cron is a list of due events checked when somebody visits the site. It gives no exact time, no retry and no log. Most cron bugs come from expecting one of those three.

## 1. See the real state

```bash
wp cron event list --fields=hook,next_run_gmt,next_run_relative,recurrence
wp cron test
wp config get DISABLE_WP_CRON
wp eval 'var_dump( get_transient( "doing_cron" ), has_action( "acme_sync" ) );'
```

`wp config get` returns an error when the constant is not defined, which is normal.

| Symptom | Likely cause | Check |
| --- | --- | --- |
| Every event is late | Loopback request blocked (HTTP login, firewall, DNS), or `DISABLE_WP_CRON` set with no server cron | `wp cron test`, then crontab |
| Late only at quiet hours | No visits, or a page cache answers without PHP | Server cron |
| One event is due but nothing happens | No callback in that request, for example the hook is added only inside `is_admin()` | `has_action()` as above |
| Event is missing from the list | Scheduled only on activation, then lost in a migration or cleared | Step 3 |
| Hundreds of the same hook | Scheduled on every request, or with changing arguments | Count by hook |
| Runs twice | Job is longer than the lock | Step 4 |

## 2. Choose the tool

| Need | Use |
| --- | --- |
| Small recurring cleanup, minutes of delay are fine | WP-Cron, triggered by a server cron |
| Many items, retries, history, one job per record | Action Scheduler |
| Hours of processing | A WP-CLI command started by server cron |
| Exact second, or another system waits for it | Not WordPress |

Do not add Action Scheduler for one daily cleanup. Do not store a 5,000 item queue as WP-Cron events: they all live in one autoloaded option that loads on every request.

## 3. Schedule so that it stays scheduled

```php
add_action( 'acme_sync', 'acme_run_sync' );

add_action( 'init', function () {
	if ( ! wp_next_scheduled( 'acme_sync' ) ) {
		$result = wp_schedule_event( time() + 300, 'hourly', 'acme_sync', array(), true );
		if ( is_wp_error( $result ) ) {
			error_log( 'acme_sync not scheduled: ' . $result->get_error_code() );
		}
	}
} );

register_deactivation_hook( __FILE__, function () {
	wp_unschedule_hook( 'acme_sync' );
} );
```

- **Arguments are part of the identity.** An event scheduled with `array( 5 )` is not found by `wp_next_scheduled( 'acme_sync' )`. That check then schedules another one on every request. `wp_clear_scheduled_hook()` also needs the same arguments; `wp_unschedule_hook()` removes all of them.
- **Custom intervals must exist everywhere.** Add them with the `cron_schedules` filter on every request. An unknown name fails with `invalid_schedule`.
- **Single events are deduplicated.** The same hook and arguments within 10 minutes returns `duplicate_event`. Pass the record ID as an argument to make each one different.
- **Times are UTC timestamps.** For "every day at 02:00 local time", compute the next run with `wp_timezone()` and schedule the next single event from the job itself. A fixed `daily` interval moves by an hour when the clocks change.

## 4. Write a job that can die

WordPress removes or reschedules the event **before** it calls the callback. If PHP dies, a single event is gone and a recurring one waits for its next turn. The lock lasts 60 seconds by default (`WP_CRON_LOCK_TIMEOUT`), so a longer job can overlap with the next run.

- Take your own lock, and make it expire.
- Work in small batches and save the position after each one.
- Make each item safe to process twice: store "sent at" before or with the send, use unique keys.
- Put a timeout on every remote call.

```php
function acme_run_sync() {
	$now = time();
	add_option( 'acme_sync_lock', 0, '', false );
	global $wpdb;
	$got_lock = $wpdb->query( $wpdb->prepare(
		"UPDATE {$wpdb->options} SET option_value = %d WHERE option_name = 'acme_sync_lock' AND CAST( option_value AS UNSIGNED ) < %d",
		$now + 15 * MINUTE_IN_SECONDS,
		$now
	) );
	if ( ! $got_lock ) {
		return;
	}
	try {
		$last_id = (int) get_option( 'acme_sync_last_id', 0 );
		foreach ( acme_next_items( $last_id, 50 ) as $item ) {
			acme_sync_item( $item );
			update_option( 'acme_sync_last_id', $item->id, false );
			if ( time() - $now > 40 ) {
				break;
			}
		}
		update_option( 'acme_sync_last_success', time(), false );
	} finally {
		$wpdb->update( $wpdb->options, array( 'option_value' => 0 ), array( 'option_name' => 'acme_sync_lock' ) );
	}
}
```

The single `UPDATE` is what makes the lock safe. "Read a transient, then set it" lets two processes both pass.

## 5. Use a real cron in production

```php
define( 'DISABLE_WP_CRON', true );
```

```text
*/5 * * * * cd /var/www/example.com && /usr/local/bin/wp cron event run --due-now --quiet >> /var/log/wp-cron.log 2>&1
```

- Add the server cron first, watch one run, then set the constant. The other order stops all scheduled work.
- Run it as the site's file owner, not root, or new files get the wrong owner.
- Without WP-CLI, request the file: `curl -fsS -m 60 "https://example.com/wp-cron.php?doing_wp_cron" > /dev/null`. It is bound by the web server's time limits.
- From WP-CLI 3.0, `--due-now` respects the `doing_cron` lock. Older versions do not, so overlapping runs are possible; wrap them in `flock -n /tmp/example-cron.lock`.
- On multisite, 3.x has `--network`. On 2.x loop over `wp site list --field=url`, because cron is per site.

## 6. Action Scheduler

WooCommerce includes it. In another plugin, bundle the library and load it before `plugins_loaded` priority 0; when several plugins carry it, the newest copy runs. Call its functions on `action_scheduler_init` or later.

```php
if ( ! as_has_scheduled_action( 'acme_send_reminder', array( $booking_id ), 'acme' ) ) {
	as_schedule_single_action( $send_at, 'acme_send_reminder', array( $booking_id ), 'acme' );
}
```

- Pass IDs, not objects or personal data. Arguments are stored as JSON, and long ones slow the lookups.
- An action fails when the callback throws. Failed actions are **not** retried. Catch the error, count attempts, and schedule the next try yourself with a growing delay.
- `$unique = true` compares hook, group and arguments from Action Scheduler 4.0. Older copies ignore the arguments, so "one job per record" silently drops jobs. Check `ActionScheduler_Versions::instance()->latest_version()`, or use the check above.
- A recurring action stops being rescheduled after repeated failures (5 by default). Alert on failures.
- Completed actions are kept about a month. On busy stores lower `action_scheduler_retention_period`.
- Clear a backlog with `wp action-scheduler run --hooks=acme_send_reminder --batch-size=50`.

## 7. Prove it

1. Run the hook alone: `wp cron event run acme_sync`. Then confirm it also runs from the schedule, not only by hand.
2. Kill it halfway, run it again, and check nothing is lost or done twice.
3. Start two runs at once. The second must exit.
4. Alert when `acme_sync_last_success` is older than twice the interval. A cron that stops makes no error.

## Report

Say what was wrong, which trigger runs the jobs now, the schedule in UTC and local time, the lock and batch size, and where to see the last success. Running overdue events can send old emails or charge renewals. List what is due and get approval before running it on a live or copied site.
