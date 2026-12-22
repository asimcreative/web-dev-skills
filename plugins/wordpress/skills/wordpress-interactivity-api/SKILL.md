---
name: wordpress-interactivity-api
description: Adds front-end behavior to WordPress blocks with the Interactivity API, covering directives, stores, server-rendered state, async actions and region navigation. Use when building toggles, tabs, filters, load more or live search in a block, when a data-wp- directive does nothing, "event.preventDefault" warnings appear, getContext throws, or handlers stopped working after updating to WordPress 7.2. For static or server-only output use wordpress-dynamic-blocks.
license: MIT
---

# WordPress Interactivity API

When a directive fails, it usually fails silently: the page looks right because the server rendered it, and the click does nothing. Most cases are a build or namespace mistake, not logic.

## 1. Learn the version first

The API shipped in WordPress 6.5 and has changed since. Check the site version (`wp core version`) and the lowest version the plugin supports.

| Feature | Since |
| --- | --- |
| `viewScriptModule`, directives, `store()` | 6.5 |
| `withSyncEvent()` | 6.8 |
| `watch()` outside the DOM | 7.0 |
| `data-wp-html`, `asDangerousHTML()`, router `state.navigating` | 7.2 |

**Removed in 7.2.** These worked with a warning before and now stop working:

- Unique IDs with two hyphens. `data-wp-on--click--save` now listens for an event named `click--save`, so clicks do nothing. Use three: `data-wp-on--click---save`. The same goes for `data-wp-watch---id`, `data-wp-init---id` and `data-wp-run---id`.
- Negating a function, such as `!actions.isEmpty`. Use a getter in `state`.
- `data-wp-ignore`. Directives inside now run.

```bash
grep -rnE 'data-wp-(watch|init|run)--[^-]' --include='*.php' --include='*.js' --include='*.html' .
grep -rnE 'data-wp-on(-window|-document)?--[^ "=]*[^- "=]--[^-]' --include='*.php' --include='*.js' --include='*.html' .
grep -rn 'data-wp-ignore' .
```

## 2. Wiring that must be right

In `block.json`:

```json
{
  "supports": { "interactivity": true },
  "viewScriptModule": "file:./view.js",
  "render": "file:./render.php"
}
```

- It must be `viewScriptModule`. `viewScript` cannot import `@wordpress/interactivity`.
- Build with `wp-scripts build --experimental-modules`, or `view.js` is not compiled.
- Script modules cannot import normal packages such as `@wordpress/api-fetch` or `@wordpress/i18n`. Use `fetch`, and pass translated strings from PHP.
- `supports.interactivity: true` also promises that the block works with client-side navigation. If it does not, use `{ "interactive": true }`.

## 3. Render the first state in PHP

Directives are processed on the server for blocks that support interactivity, so visitors see the right HTML before JavaScript loads.

```php
<?php
defined( 'ABSPATH' ) || exit;

$acme_panel_id = wp_unique_id( 'acme-faq-' );

wp_interactivity_state(
	'acme/faq',
	array(
		'closeLabel' => __( 'Hide answer', 'acme-blocks' ),
		'openLabel'  => __( 'Show answer', 'acme-blocks' ),
		'isClosed'   => static fn() => ! wp_interactivity_get_context()['isOpen'],
		'label'      => static function () {
			$state = wp_interactivity_state();
			return wp_interactivity_get_context()['isOpen'] ? $state['closeLabel'] : $state['openLabel'];
		},
	)
);
?>
<div
	<?php echo get_block_wrapper_attributes( array( 'data-wp-interactive' => 'acme/faq' ) ); // phpcs:ignore WordPress.Security.EscapeOutput ?>
	<?php echo wp_interactivity_data_wp_context( array( 'isOpen' => false ) ); // phpcs:ignore WordPress.Security.EscapeOutput ?>
>
	<button
		type="button"
		aria-controls="<?php echo esc_attr( $acme_panel_id ); ?>"
		data-wp-on--click="actions.toggle"
		data-wp-bind--aria-expanded="context.isOpen"
		data-wp-text="state.label"
	></button>
	<div id="<?php echo esc_attr( $acme_panel_id ); ?>" data-wp-bind--hidden="state.isClosed">
		<?php echo $content; // phpcs:ignore WordPress.Security.EscapeOutput -- rendered inner blocks. ?>
	</div>
</div>
```

```js
import { store, getContext } from '@wordpress/interactivity';

const { state } = store( 'acme/faq', {
	state: {
		get isClosed() {
			return ! getContext().isOpen;
		},
		get label() {
			return getContext().isOpen ? state.closeLabel : state.openLabel;
		},
	},
	actions: {
		toggle() {
			const context = getContext();
			context.isOpen = ! context.isOpen;
		},
	},
} );
```

- **Context** is per block instance. **State** is shared by every block of that namespace on the page. Putting `isOpen` in state opens all of them together, the most common design bug.
- A getter in JavaScript needs a matching closure (or value) in PHP. Otherwise the server cannot work it out and the content jumps after load.
- Print context with `wp_interactivity_data_wp_context()`, not a hand-written JSON attribute: a quote in the data breaks it.
- State and context are visible in the page source. Never put secrets or private data there.
- If the page is cached, so is a nonce in the state. Fetch fresh or design for public endpoints.

## 4. Actions

```js
import { store, getContext, withSyncEvent } from '@wordpress/interactivity';

const { state } = store( 'acme/search', {
	actions: {
		submit: withSyncEvent( function* ( event ) {
			event.preventDefault();
			const context = getContext();
			context.isLoading = true;
			context.error = '';
			try {
				const url = new URL( state.endpoint );
				url.searchParams.set( 'search', context.term );
				const response = yield fetch( url, { signal: AbortSignal.timeout( 10000 ) } );
				if ( ! response.ok ) {
					throw new Error( `HTTP ${ response.status }` );
				}
				context.items = yield response.json();
			} catch ( error ) {
				context.error = state.errorText;
			} finally {
				context.isLoading = false;
			}
		} ),
	},
} );
```

- **Async actions are generators with `yield`,** not `async/await`. After an `await`, the scope is lost and `getContext()` returns the wrong context or throws.
- **Wrap with `withSyncEvent()`** when the action uses `preventDefault()`, `stopPropagation()`, `stopImmediatePropagation()` or `currentTarget`. Do not wrap the rest.
- **Wrap callbacks for `setTimeout`, `setInterval` and observers in `withScope()`** if they use `getContext()` or `getElement()`. Clean them up from the function returned by `data-wp-init`.
- Give list items a key with `data-wp-each-key` on the `<template>`, not `data-wp-key` inside it.

## 5. HTML from the store

`data-wp-text` prints markup as text. Before 7.2 there was no safe directive for HTML. `data-wp-html` renders only values wrapped in `asDangerousHTML()` (JavaScript) or `wp_interactivity_as_dangerous_html()` (PHP). **Neither one sanitizes.** Run `wp_kses_post()` on the server first, and never wrap a value taken from context, the URL or an input. Directives inside that HTML do not run.

## 6. Region navigation

For pagination or filters without a full reload, mark the area with `data-wp-router-region="unique-id"` inside an interactive element, load the router only when needed with `yield import( '@wordpress/interactivity-router' )`, then `yield actions.navigate( href )`. Keep real `<a href>` links so it works without JavaScript and in new tabs (let clicks with Ctrl, Cmd or Shift pass). Client values are kept after navigation; copy new ones from `getServerState()` or `getServerContext()` when the server should win. Move focus and announce the change for screen readers.

## 7. When nothing happens

1. `SCRIPT_DEBUG` on. The runtime prints warnings only in development mode.
2. View source: is the module in a `<script type="module">` tag and in the import map? If not, it is `block.json` or the build.
3. Does `data-wp-interactive` match the `store()` name exactly?
4. Did an optimization plugin combine, delay or strip module scripts?
5. Are the HTML tags balanced? Broken markup stops server processing of that block.
6. Class names must be kebab-case in directives: HTML lowercases attributes, so `data-wp-class--isOpen` never matches.

## Report

Say what the visitor sees without JavaScript, what lives in context and what in state, the lowest WordPress version, the endpoints called and who may call them, and the checks done: keyboard only, two instances on one page, slow network, logged out, cached page.
