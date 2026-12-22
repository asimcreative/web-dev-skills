---
name: wordpress-wp-query
description: Writes correct and fast WP_Query and get_posts calls, fixes pagination, and changes archive queries with pre_get_posts instead of second queries. Use when a custom loop shows the wrong posts, page 2 returns 404, an empty post__in list returns everything, meta sorting drops posts, sticky posts break the count, private posts leak, or a listing is slow. For custom post type setup use wordpress-custom-post-types.
license: MIT
---

# WordPress WP_Query

WP_Query does not fail loudly. A wrong argument is ignored or quietly changes the result, so a query can look right on a test site with ten posts and be wrong or slow on a real one.

## 1. Main query or a new one?

| Situation | Do |
| --- | --- |
| Change what an archive, home, search or post type archive lists | `pre_get_posts` |
| A secondary list on a page (related posts, sidebar) | `new WP_Query` |
| Only IDs or a count for logic | `get_posts()` with `'fields' => 'ids'` |
| Never | `query_posts()` |

A second query in an archive template that replaces the main one breaks pagination: WordPress decides whether `/page/3/` exists from the **main** query. With 10 posts per page in Settings and 3 in your loop, page 3 is a 404.

```php
<?php
add_action(
	'pre_get_posts',
	static function ( WP_Query $query ): void {
		if ( is_admin() || ! $query->is_main_query() ) {
			return;
		}
		if ( $query->is_post_type_archive( 'acme_event' ) ) {
			$query->set( 'posts_per_page', 12 );
			$query->set( 'meta_key', 'acme_event_date' );
			$query->set( 'orderby', 'meta_value' );
			$query->set( 'order', 'ASC' );
		}
	}
);
```

Without both checks, the change also hits admin lists, menus, widgets and every other query on the page. Use conditional methods on `$query` (`$query->is_search()`), not the global functions.

## 2. Arguments that surprise

Verify these on the user's WordPress version if behavior matters:

- **`post__in => array()` is ignored and returns all posts.** When the list can be empty, stop before querying, or pass `array( 0 )`.
- **`author__in => array()`** is ignored too. An empty `terms` in a `tax_query` returns nothing. Check inputs before building the query.
- **Sticky posts are added on the home query** on top of `posts_per_page`, so 5 becomes 6. Use `ignore_sticky_posts => true` for custom lists.
- **`orderby => meta_value` drops posts without that key**, because it adds an inner join. Use named clauses with `OR` and `NOT EXISTS`:

```php
$query = new WP_Query(
	array(
		'post_type'      => 'acme_event',
		'posts_per_page' => 12,
		'paged'          => max( 1, get_query_var( 'paged' ) ),
		'meta_query'     => array(
			'relation'   => 'OR',
			'has_date'   => array( 'key' => 'acme_event_date', 'compare' => 'EXISTS' ),
			'no_date'    => array( 'key' => 'acme_event_date', 'compare' => 'NOT EXISTS' ),
		),
		'orderby'        => array( 'has_date' => 'ASC', 'title' => 'ASC' ),
	)
);
```

- **`offset` disables `paged`.** With both set, every page shows the same posts. To skip items and paginate, compute the offset yourself and adjust `found_posts` with the `found_posts` filter.
- **`date_query` with `after` and only a date** means after the **end** of that day. Add `'inclusive' => true` or give a full time.
- **`post_status` defaults to `publish`, plus `private` for logged-in users who may read it.** Set it explicitly in anything cached or shown publicly.
- **`post_type => 'any'`** skips types with `exclude_from_search`.
- **Unknown argument names do nothing.** A typo (`post_per_page`) gives the default 10 with no warning.
- On a static front page, the page number is `get_query_var( 'page' )`, elsewhere `paged`. Use `max( 1, get_query_var( 'paged' ), get_query_var( 'page' ) )` in shared code.
- `get_posts()` sets `suppress_filters => true` and `no_found_rows => true` by default, so `pre_get_posts` filters on `posts_where` and friends do not run and there is no total.

## 3. Speed

- **Add `no_found_rows => true`** whenever you do not paginate. Without it, MySQL counts every match. With it, `max_num_pages` is 0.
- **Ask only for what you use:** `fields => 'ids'`; `update_post_meta_cache => false` and `update_post_term_cache => false` when the loop reads no meta or terms.
- **Never `posts_per_page => -1`** on data that grows. Use batches with `paged` in scripts, or a hard limit.
- **`orderby => rand` is slow on large tables** and is never served from cache. Pick IDs from a cached list in PHP instead.
- **Meta filters scan `meta_value`**, which has no index. `LIKE '%x%'`, `NUMERIC` casts and several meta clauses joined together slow down fast as rows grow. Move filter data to a taxonomy or a custom table.
- Identical queries in one request are served from the object cache since 6.1. With a persistent object cache that also holds across requests; the cache is cleared when posts change.

Measure, do not guess:

```php
$query = new WP_Query( $args );
error_log( $query->request );
```

Run that SQL with `EXPLAIN` on a copy of the database. Query Monitor shows the time and caller of each query.

## 4. The loop

```php
if ( $query->have_posts() ) {
	while ( $query->have_posts() ) {
		$query->the_post();
		the_title( '<h3>', '</h3>' );
	}
	wp_reset_postdata();
}
```

`wp_reset_postdata()` restores the global post for whatever runs after the loop. Forgetting it shows the wrong title, comments or meta below. Pagination for a secondary query needs `paginate_links()` with `'total' => $query->max_num_pages`; `the_posts_pagination()` only reads the main query.

## 5. Prove it

- Compare `found_posts` and `post_count` with a direct count on a copy of the data.
- Test page 1, page 2 and the last page plus one, which must be a 404.
- Logged out and logged in as an author with a private post.
- An empty list of IDs, a term with no posts, a post missing the sort key.
- Query count and time with Query Monitor before and after the change.

## Report

Show the final arguments, why main query or a new one, the SQL and its timing, how pagination was tested, and edge cases checked. Index or schema changes for speed are database changes on live data: propose them and ask first.
