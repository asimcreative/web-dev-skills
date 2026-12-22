---
name: wordpress-block-development
description: Builds and changes custom Gutenberg blocks with block.json, an edit component, save or render, supports, and deprecations that keep old posts working. Use when creating a block, choosing static or dynamic, moving to apiVersion 3 and the iframed editor, or when the editor says "This block contains unexpected or invalid content" or "Attempt Block Recovery". For PHP rendering details use wordpress-dynamic-blocks; for front-end behavior use wordpress-interactivity-api.
license: MIT
---

# WordPress block development

The block that works today is easy. The costly mistake is changing `save()` later: every post that holds the old markup then shows a validation error. Decide how markup is stored before writing the component.

## 1. Do you need a block?

Try these first. They need less code and no upkeep:

- A core block with a **block style** (a class and CSS), a **variation** (preset attributes) or a **pattern** (a ready layout).
- **Block bindings**, to show a meta value inside a core paragraph, heading, image or button.
- A **PHP-only block** (WordPress 7.0 and later): `supports.autoRegister` with a `render_callback`, no JavaScript build. Good for a simple server output with a few text, number or yes/no settings. See wordpress-dynamic-blocks.

## 2. Static or dynamic

| Question | Static (`save` returns markup) | Dynamic (`render.php`) |
| --- | --- | --- |
| Shows live data (posts, prices, user) | No | Yes |
| Markup will probably change later | Needs a deprecation each time | Change one file |
| Content must survive without the plugin | Yes, the HTML stays in the post | No, the block disappears |
| Editors type rich text in it | Good fit | Works, with inner blocks or attributes |

If unsure and the block belongs to one site, choose dynamic. It avoids validation errors completely.

## 3. Scaffold and build

```bash
npx @wordpress/create-block@latest acme-notice --variant dynamic
npx @wordpress/create-block@latest price-box --no-plugin
```

The second form adds block files to an existing plugin. Check the Node version the current `@wordpress/scripts` asks for before starting: recent majors need Node 22 or newer.

```json
{
  "scripts": {
    "start": "wp-scripts start --blocks-manifest",
    "build": "wp-scripts build --blocks-manifest"
  }
}
```

Add `--experimental-modules` to both when a block uses `viewScriptModule`; without it that file is not compiled.

Register everything from the build folder (WordPress 6.8 and later):

```php
add_action(
	'init',
	static function (): void {
		wp_register_block_types_from_metadata_collection( __DIR__ . '/build', __DIR__ . '/build/blocks-manifest.php' );
	}
);
```

For older versions, call `register_block_type( __DIR__ . '/build/notice' )` per block. A common "block is missing" cause is registering `src/` instead of `build/`, or a build folder left out by `.gitignore` on the server. With a manifest, a new attribute in `block.json` is ignored until the manifest is rebuilt.

## 4. block.json that ages well

```json
{
  "$schema": "https://schemas.wp.org/trunk/block.json",
  "apiVersion": 3,
  "name": "acme/notice",
  "title": "Notice",
  "category": "text",
  "textdomain": "acme-blocks",
  "attributes": {
    "message": { "type": "string", "source": "html", "selector": ".wp-block-acme-notice__text", "role": "content" },
    "tone": { "type": "string", "enum": [ "info", "warning" ], "default": "info" }
  },
  "supports": { "html": false, "anchor": true, "align": [ "wide" ], "color": { "text": true, "background": true }, "spacing": { "padding": true } },
  "example": { "attributes": { "message": "Shop closes at 6 pm today." } },
  "editorScript": "file:./index.js",
  "style": "file:./style-index.css"
}
```

- **Use supports before custom controls.** Color, spacing, typography, border and alignment come with UI, theme.json presets and CSS for free.
- **`"role": "content"`** on text and media attributes. Since 7.0, patterns open in content-only mode by default, and a block without a content attribute cannot be edited there.
- **Never rename a block or attribute** after release. The name is stored in every post.
- **Never change a `default` casually.** Attributes equal to the default are not saved, so old posts silently take the new value.
- `style` loads in both places, `editorStyle` only in the editor, `viewScript` and `viewStyle` only on the front end.

## 5. The iframed editor

Since WordPress 7.1 the post editor always runs in an iframe, whatever the `apiVersion`. Blocks that relied on the old behavior break in these ways:

- Global `document` and `window` belong to the admin page, not to the content. Use a ref, then `ref.current.ownerDocument` and `ownerDocument.defaultView`.
- CSS added to the admin page does not reach the block. Load it through `style` or `editorStyle`, not `admin_enqueue_scripts`.
- `useBlockProps()` must be on the wrapper element in `edit`, and `useBlockProps.save()` in `save`.

```jsx
import { useBlockProps, RichText } from '@wordpress/block-editor';
import { useRefEffect } from '@wordpress/compose';

export default function Edit( { attributes, setAttributes } ) {
	const ref = useRefEffect( ( node ) => {
		const view = node.ownerDocument.defaultView;
		const onResize = () => {};
		view.addEventListener( 'resize', onResize );
		return () => view.removeEventListener( 'resize', onResize );
	}, [] );

	return (
		<div { ...useBlockProps( { ref } ) }>
			<RichText
				tagName="p"
				className="wp-block-acme-notice__text"
				value={ attributes.message }
				onChange={ ( message ) => setAttributes( { message } ) }
			/>
		</div>
	);
}
```

Attributes are plain data. Do not set them during render or in an effect that runs on load: it marks every opened post as changed.

## 6. Changing a static block

If `save()` output changes in any way, even one class, add the old version to `deprecated`:

```js
const v1 = {
	attributes: { text: { type: 'string', source: 'html', selector: 'p' } },
	supports: { html: false },
	save: oldSave,
	migrate: ( { text, ...rest } ) => ( { ...rest, message: text } ),
};
const deprecated = [ v1 ];
```

- `attributes`, `supports` and `save` are **not** inherited. Copy the old ones in full.
- Newest first in the array.
- Migrations do not chain. Each entry must migrate straight to the current shape.
- Keep a snapshot of helpers the old `save` used. If those change later, the deprecation stops matching.
- The post only updates when someone opens and saves it. The old HTML stays on the front end until then, so keep its CSS.

For "unexpected or invalid content", open the browser console: it prints the expected and the stored markup. Usual causes are a changed `save`, a removed support, HTML edited by hand, or a role without `unfiltered_html` whose markup was filtered on save. Do not tell users to click recovery on every post before finding the reason.

## 7. Prove it

- Insert, save, reload: no validation message, and the front end matches the editor.
- Open a post saved with the **previous** version. This is the test people skip.
- Check it inside a group, in a synced pattern, in the Site Editor and at the mobile preview width.
- Insert it twice on one page: no repeated IDs.
- As an Author, not only as an administrator.
- `SCRIPT_DEBUG` on, console clean.

## Report

State static or dynamic and why, lowest WordPress version, files and build command, what is stored in the post, deprecations added, and what happens to content if the plugin is removed. Bulk re-saving of posts on a live site needs a backup and the user's approval.
