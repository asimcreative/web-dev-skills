---
name: wordpress-plugin-tests
description: Sets up and writes PHPUnit integration tests for a WordPress plugin with the core test suite, wp-env or a local database, and runs them in CI. Use when a plugin has no tests, when adding tests for REST routes, AJAX handlers, permissions, cron or hooks, when tests fail with "The PHPUnit Polyfills library is a requirement" or "wp-tests-config.php is missing", or when choosing between unit tests with mocks and tests against real WordPress.
license: MIT
---

# WordPress plugin tests

The usual failure is a test setup that works on one laptop and nowhere else, or tests that only check functions return something. Use the real WordPress test suite for anything that touches hooks, the database or permissions, and spend the first tests on what would hurt most if it broke.

## 1. Choose the kind of test

| Code | Test with |
| --- | --- |
| Pure PHP (price math, parsers, formatters) with no WordPress calls | Plain PHPUnit, no WordPress |
| Anything with hooks, options, posts, users, REST, AJAX, capabilities | Core test suite (`WP_UnitTestCase`), real database |
| Code full of WordPress calls you cannot load | Brain Monkey or similar mocks, sparingly. Mocks of WordPress drift from real behavior |
| Editor and front-end flows | End-to-end tests (Playwright), a few, for the main paths |

Write first tests for permission checks, data that is saved, and money or stock logic. A test that a REST route refuses a subscriber is worth more than ten getter tests.

## 2. Versions that fit together

- The core test suite supports **PHPUnit 9** on every PHP version from WordPress 5.9 to 7.2 (handbook table "PHPUnit Compatibility and WordPress Versions"). Newer PHPUnit majors are not in that table; do not upgrade the plugin's PHPUnit beyond 9 for these tests.
- The suite requires `yoast/phpunit-polyfills` 1.1 or later, loaded before the core bootstrap. 4.x works with PHPUnit 9.
- Test files of the same WordPress version as the one under test. `wp-phpunit/wp-phpunit` on Packagist follows WordPress versions.
- Use `set_up()` and `tear_down()` (snake case) in tests, not `setUp()`; the polyfill layer depends on it.

```json
{
	"require-dev": {
		"phpunit/phpunit": "^9.6",
		"yoast/phpunit-polyfills": "^4.0",
		"wp-phpunit/wp-phpunit": "^7.2"
	},
	"scripts": {
		"test": "phpunit"
	}
}
```

## 3. Where the tests run

**wp-env (12.x).** Needs Node 22.13 or later. The Docker runtime is the default and includes the test files (`WP_TESTS_DIR`), PHPUnit and Composer:

```bash
npx wp-env start
npx wp-env run cli --env-cwd=wp-content/plugins/acme composer install
npx wp-env run cli --env-cwd=wp-content/plugins/acme vendor/bin/phpunit
```

Experimental `--runtime=playground` and `--runtime=php` need no Docker but use SQLite and cannot `wp-env run`, so use them for manual checks, not for this suite. `testsEnvironment` is deprecated; use a second config file with `--config` for a separate test site.

**Local database.** Create an empty database used only for tests: the suite drops and recreates its tables on every run. Point to a `wp-tests-config.php` with `WP_PHPUNIT__TESTS_CONFIG`, or generate the classic setup with `wp scaffold plugin-tests` and `bin/install-wp-tests.sh`.

## 4. Bootstrap and a first test

These files were run against WordPress 7.2 with PHPUnit 9.6:

```php
$autoload = dirname( __DIR__ ) . '/vendor/autoload.php';
if ( ! is_readable( $autoload ) ) {
	exit( "Run composer install first.\n" );
}
require_once $autoload; // Loads PHPUnit Polyfills, which the core bootstrap requires.

$tests_dir = getenv( 'WP_TESTS_DIR' ) ?: getenv( 'WP_PHPUNIT__DIR' );
if ( ! $tests_dir || ! is_readable( $tests_dir . '/includes/functions.php' ) ) {
	exit( "WordPress test files not found. Set WP_TESTS_DIR.\n" );
}

require_once $tests_dir . '/includes/functions.php';

tests_add_filter( 'muplugins_loaded', static function () {
	require dirname( __DIR__ ) . '/acme-notes.php';
} );

require $tests_dir . '/includes/bootstrap.php';
```

```php
class NotesRestTest extends WP_UnitTestCase {

	private static int $note_id;

	public static function wpSetUpBeforeClass( WP_UnitTest_Factory $factory ): void {
		self::$note_id = $factory->post->create();
	}

	private function delete_note(): WP_REST_Response {
		return rest_get_server()->dispatch( new WP_REST_Request( 'DELETE', '/acme/v1/notes/' . self::$note_id ) );
	}

	public function test_visitor_cannot_delete(): void {
		$this->assertSame( 401, $this->delete_note()->get_status() );
	}

	public function test_subscriber_cannot_delete(): void {
		wp_set_current_user( self::factory()->user->create( array( 'role' => 'subscriber' ) ) );
		$this->assertSame( 403, $this->delete_note()->get_status() );
		$this->assertSame( 'publish', get_post_status( self::$note_id ) );
	}

	public function test_editor_can_delete(): void {
		wp_set_current_user( self::factory()->user->create( array( 'role' => 'editor' ) ) );
		$this->assertSame( 200, $this->delete_note()->get_status() );
		$this->assertSame( 'trash', get_post_status( self::$note_id ) );
	}

	public function test_api_failure_returns_null(): void {
		add_filter( 'pre_http_request', static fn() => new WP_Error( 'http_request_failed', 'timeout' ) );
		$this->assertNull( acme_rate() );
	}

	public function test_mail(): void {
		reset_phpmailer_instance();
		wp_mail( 'a@example.com', 'Hello', 'Body' );
		$this->assertSame( 'Hello', tests_retrieve_phpmailer_instance()->get_sent()->subject );
	}
}
```

The plugin registers `DELETE /acme/v1/notes/(?P<id>\d+)` with a permission callback that checks `current_user_can( 'delete_post', $id )`, and a function that fetches a rate with `wp_safe_remote_get()`.

What this shows:

- `wpSetUpBeforeClass()` creates fixtures once per class. Each test runs in a database transaction that is rolled back, so tests do not leak into each other.
- `rest_get_server()->dispatch()` calls the route without HTTP, with the current user from `wp_set_current_user()`.
- `pre_http_request` returns a fake response or error. No test should reach the network.
- `reset_phpmailer_instance()` and `tests_retrieve_phpmailer_instance()` capture mail instead of sending it.

## 5. AJAX, cron and hooks

- AJAX handlers: extend `WP_Ajax_UnitTestCase`, set `$_POST`, call `$this->_handleAjax( 'action' )`, and catch `WPAjaxDieContinueException` (normal end) or `WPAjaxDieStopException` (failed nonce or `wp_die`). Read the output from `$this->_last_response`. The "Not running ajax tests" line printed at start-up concerns core's own test groups; your AJAX tests still run.
- Cron: assert the event is scheduled with `wp_next_scheduled()`, then call the callback directly. Do not wait for WP-Cron.
- Hooks: `did_action()` and `has_filter()` count and inspect; add a filter in the test to observe arguments.
- Expected notices: `setExpectedIncorrectUsage()` and `setExpectedDeprecated()`, otherwise an unexpected `_doing_it_wrong()` fails the test.
- Multisite: run again with `WP_MULTISITE=1` set in the environment.

## 6. CI

Run on the lowest supported and the newest PHP, and the oldest and newest supported WordPress, with a MySQL or MariaDB service. Cache Composer. Fail the build on test failure and on PHPCS errors. Keep the matrix small; two or three jobs catch most breakage.

## Report

Give the setup (runner, versions), how to run tests locally in one command, which behaviors are covered, and what is not covered yet in order of risk. Point tests only at a database created for tests: the suite drops tables. Never set it to a real site's database.
