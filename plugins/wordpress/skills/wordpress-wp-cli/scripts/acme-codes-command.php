<?php
if ( ! defined( 'WP_CLI' ) || ! WP_CLI ) {
	return;
}

/**
 * Fills missing SKU-style codes on products.
 */
class Acme_Codes_Command {

	/**
	 * Adds a code to posts that have none.
	 *
	 * ## OPTIONS
	 *
	 * [--post_type=<type>]
	 * : Post type to process.
	 * ---
	 * default: post
	 * ---
	 *
	 * [--batch=<n>]
	 * : Posts per batch.
	 * ---
	 * default: 200
	 * ---
	 *
	 * [--dry-run]
	 * : Report what would change, change nothing.
	 *
	 * ## EXAMPLES
	 *
	 *     wp acme-codes fill --post_type=product --dry-run
	 *
	 * @when after_wp_load
	 */
	public function fill( $args, $assoc_args ) {
		$type    = $assoc_args['post_type'];
		$batch   = max( 1, (int) $assoc_args['batch'] );
		$dry_run = \WP_CLI\Utils\get_flag_value( $assoc_args, 'dry-run', false );
		$last_id = 0;
		$changed = 0;

		do {
			global $wpdb;
			$ids = $wpdb->get_col( $wpdb->prepare(
				"SELECT p.ID FROM {$wpdb->posts} p
				 LEFT JOIN {$wpdb->postmeta} m ON m.post_id = p.ID AND m.meta_key = 'acme_code'
				 WHERE p.post_type = %s AND p.ID > %d AND m.meta_id IS NULL
				 ORDER BY p.ID LIMIT %d",
				$type,
				$last_id,
				$batch
			) );

			foreach ( $ids as $id ) {
				$last_id = (int) $id;
				if ( ! $dry_run ) {
					update_post_meta( $last_id, 'acme_code', 'C' . str_pad( (string) $last_id, 6, '0', STR_PAD_LEFT ) );
				}
				++$changed;
			}

			\WP_CLI\Utils\wp_clear_object_cache();
		} while ( count( $ids ) === $batch );

		WP_CLI::success( sprintf( '%s %d posts.', $dry_run ? 'Would update' : 'Updated', $changed ) );
	}
}

WP_CLI::add_command( 'acme-codes', 'Acme_Codes_Command' );
