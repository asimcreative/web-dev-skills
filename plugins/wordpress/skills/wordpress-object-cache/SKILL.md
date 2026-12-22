---
name: wordpress-object-cache
description: Adds and debugs transients and persistent object caching (Redis, Valkey or Memcached) in WordPress, with keys and invalidation that keep data correct. Use when pages show old prices or posts, when a transient never expires or keeps disappearing, when flushing the cache "fixes" the site, when object-cache.php is installed but nothing gets faster, or when an API result or slow query should be cached. For finding what is slow first, use wordpress-speed-audit.
license: MIT
---

# WordPress object cache

Caching is easy to add and hard to make correct. Decide how each value becomes invalid before writing the code that stores it.

## 1. Learn what is there

```bash
wp cache type
wp eval 'var_dump( wp_using_ext_object_cache(), wp_cache_supports( "flush_group" ) );'
wp transient list --fields=name,expiration --format=count
```

No `wp-content/object-cache.php` means `wp_cache_*` lasts for one request only, and transients are rows in the options table. With a drop-in, transients move to the cache backend and the rows left in the table are dead data.

| Data | Store it in |
| --- | --- |
| Result of your own query, needed several times in a request or often across requests | `wp_cache_*` |
| Remote API result, must survive without Redis | Transient with an expiry |
| Truth that cannot be rebuilt (tokens, "already sent" flags, counters, locks) | Option, meta or table. Never a cache |
| Whole page for visitors | Page cache, not this |
| Data for one user | Cache with the user ID in the key, or not at all |

## 2. Rules for every key

- Put everything that changes the result in the key: arguments, locale, currency, user role or ID, and a version number you raise when the structure changes. A missing one shows a visitor someone else's data.
- Keep transient names at 172 characters or less. Hash long arguments.
- Store plain arrays and IDs. Cached objects of a class that changed or is not loaded break after a deploy.
- Always give an expiry. A transient without one is **autoloaded** on every request and never removed.
- `false` means "missing". Store an empty array or `0` for "no result", or read the fourth argument: `wp_cache_get( $key, $group, false, $found )`.
- A transient may vanish at any moment, long before its expiry. Code must work with an empty cache.

## 3. Cache a remote call

```php
function acme_get_rates() {
	$cached = get_transient( 'acme_rates_v1' );
	if ( is_array( $cached ) ) {
		return $cached;
	}

	$response = wp_safe_remote_get( 'https://api.example.com/rates', array( 'timeout' => 4 ) );
	$rates    = is_wp_error( $response ) || 200 !== wp_remote_retrieve_response_code( $response )
		? null
		: json_decode( wp_remote_retrieve_body( $response ), true );

	if ( ! is_array( $rates ) ) {
		$last_good = get_option( 'acme_rates_last_good', array() );
		set_transient( 'acme_rates_v1', $last_good, 2 * MINUTE_IN_SECONDS );
		return $last_good;
	}

	update_option( 'acme_rates_last_good', $rates, false );
	set_transient( 'acme_rates_v1', $rates, HOUR_IN_SECONDS );
	return $rates;
}
```

The short cache on failure matters. Without it, an outage at the API makes every visitor wait four seconds, and PHP workers run out. For a value many visitors need, refresh it from cron before it expires, so nobody pays for the rebuild and hundreds of requests do not rebuild it together.

## 4. Cache a query and invalidate it

Do not try to delete every possible key. Attach a "last changed" salt to the group and move it when data changes. WordPress 6.9 added functions for this:

```php
function acme_event_ids( $city ) {
	$args = array(
		'post_type'      => 'acme_event',
		'fields'         => 'ids',
		'posts_per_page' => 20,
		'no_found_rows'  => true,
		'meta_key'       => 'acme_city',
		'meta_value'     => $city,
	);
	$key  = 'event_ids:' . md5( wp_json_encode( $args ) );
	$salt = wp_cache_get_last_changed( 'acme_events' );
	$ids  = wp_cache_get_salted( $key, 'acme_events', $salt );

	if ( false === $ids ) {
		$ids = get_posts( $args );
		wp_cache_set_salted( $key, $ids, 'acme_events', $salt, HOUR_IN_SECONDS );
	}
	return $ids;
}

function acme_events_changed() {
	wp_cache_set_last_changed( 'acme_events' );
}
add_action( 'save_post_acme_event', 'acme_events_changed' );
add_action( 'deleted_post', 'acme_events_changed' );
```

For older versions, add the salt to the key itself. The salted form reuses one key instead of leaving old ones behind.

`WP_Query` already caches its own results since 6.1. Measure before adding a second layer. It pays off for joined, aggregated or remote data, not for a plain list of posts.

List every writer of the data and check that each one triggers the hook: editor, quick edit, REST, import, WP-CLI, cron, `update_post_meta()` alone (which does **not** fire `save_post`), and direct SQL, which fires nothing. A missed writer is the usual cause of stale data.

## 5. Install a persistent cache

1. Confirm the server is reachable only locally or with a password. An open Redis port gives away sessions and can lead to code execution.
2. Set a unique prefix or database number **per site** before enabling. Two sites, or live and staging, sharing one prefix read each other's options: one site shows the other's URL or logs users out. The constant depends on the drop-in, so read its documentation.
3. Set a memory limit and an eviction policy such as `allkeys-lru` in a Redis used only for cache. With `noeviction`, writes fail when it is full.
4. Enable the drop-in, then compare query count and server time on the same uncached pages.

It helps logged-in users, shops, search and admin. It does little for visitors already served from a page cache. If Redis is on another host, hundreds of small reads can be slower than MySQL: check the number of cache calls per page, not only the hit rate.

## 6. Debug wrong data

| Symptom | Look at |
| --- | --- |
| Old data for everybody | A page cache or CDN first. Compare with `?nocache=` plus a random number, logged in and out |
| Flush fixes it for a while | A writer that does not invalidate (step 4) |
| Option edited in SQL is ignored | `alloptions` is cached. Run `wp cache delete alloptions options` |
| Transient deleted in the table, still there | It lives in Redis. Use `wp transient delete NAME` |
| Works in WP-CLI, not on the web | Different cache per PHP type (APCu), or another prefix |
| Site broken after removing the Redis plugin | `object-cache.php` was left behind. Rename it |
| Cache always misses | Key contains time, a nonce or unsorted arguments |

Do not solve stale data by flushing on a schedule or on every save. `wp_cache_flush()` empties everything, and may clear other sites on a shared server. Use `wp_cache_flush_group()` only where `wp_cache_supports( 'flush_group' )` is true.

## 7. Verify

- Read twice, change the source through each writer, read again. The third value must be new.
- Empty the cache and load the page: same output, only slower.
- Point the API at an unreachable host and load the page five times. Only the first may be slow.
- Log in as two users and compare any cached fragment.

## Report

Give a table of cached items: key pattern, lifetime, what invalidates it, and worst-case staleness. Include before and after timings on uncached pages. Get approval before flushing or switching the cache backend on a busy live site, because the first minutes after it are the slowest.
