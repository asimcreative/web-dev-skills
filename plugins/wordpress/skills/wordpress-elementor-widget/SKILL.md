---
name: wordpress-elementor-widget
description: Builds custom Elementor widgets with controls, safe rendering, live preview templates, scoped styles and output caching, and fixes broken ones. Use when creating an Elementor addon widget, when a custom widget does not appear in the panel, shows differently in the editor and on the page, breaks after an Elementor update or the Optimized Markup change, loses its settings, or needs escaping review. Covers classic Widget_Base widgets and notes on Elementor 4 atomic elements.
license: MIT
---

# Elementor custom widgets

Saved Elementor pages store the widget name, control IDs and values as JSON in post meta. Renaming any of them later silently empties the widget on every page. Most other problems come from printing control values without escaping, and from the editor preview being written separately from the PHP render.

## 1. Facts to check first

```bash
wp plugin get elementor --field=version
wp plugin list --name=elementor-pro --fields=name,status,version
wp elementor experiments status e_optimized_markup
```

- The minimum WordPress and PHP versions of the installed Elementor (4.4 in December 2026 needs WordPress 6.8 and PHP 7.4; read the current ones from its `readme.txt`). Match the addon's `Requires` headers.
- Whether "Optimized Markup" (`e_optimized_markup`) is active. It is on by default for sites installed with 3.30 or later and removes the inner `elementor-widget-container` wrapper for widgets that allow it. Custom CSS targeting that class then stops matching.
- Elementor 4 also has "atomic" elements (the V4 editor, `Atomic_Widget_Base`, props schemas and Twig templates). Classic `Widget_Base` widgets still work beside them. The atomic API for third-party widgets is not covered by stable public docs at the time of writing; check the official developer docs before building one, and default to `Widget_Base`.

## 2. Register the widget

```php
add_action( 'elementor/widgets/register', function ( $widgets_manager ) {
	require_once __DIR__ . '/widgets/class-acme-team-card.php';
	$widgets_manager->register( new Acme_Team_Card() );
} );
```

Add `Requires Plugins: elementor` to the plugin header so WordPress refuses activation without Elementor. Register custom categories on `elementor/elements/categories_registered`. The old `elementor/widgets/widgets_registered` hook and `register_widget_type()` are deprecated.

A full tested widget, with the plugin file, is in [references/team-card-widget.md](references/team-card-widget.md).

## 3. Rules for the widget class

- `get_name()` is permanent. Pick it once with a vendor prefix.
- Control IDs are permanent too. To change a control's meaning or type, add a new control and read the old value as fallback.
- Read settings with `get_settings_for_display()`, which resolves dynamic tags. `get_settings()` returns raw values.
- Load assets per widget: register styles and scripts on `wp_enqueue_scripts`, return their handles from `get_style_depends()` and `get_script_depends()`. Elementor then loads them only on pages with the widget.
- Style controls write CSS through `selectors` with `{{WRAPPER}}`. Never print inline `style` from settings in `render()`.
- Declare `has_widget_inner_wrapper()` returning `false` for new widgets, and do not style `.elementor-widget-container`.

## 4. Render safely

Control values are user input stored in the database, and editors may not be administrators. Escape every one:

| Value | Do |
| --- | --- |
| Text | `esc_html()` |
| Rich text (WYSIWYG control) | `$this->parse_text_editor()`, or `wp_kses_post()` |
| Link (URL control) | `$this->add_link_attributes( 'key', $settings['link'] )`, then `get_render_attribute_string( 'key' )`. It escapes the URL and drops `href` and `on*` from custom attributes |
| Tag name from a select | `Elementor\Utils::validate_html_tag()`. It returns `div` for anything not in its list |
| Image | `Group_Control_Image_Size::get_attachment_image_html()` or `wp_get_attachment_image()` |
| Attributes you build | `add_render_attribute()` and `print_render_attribute_string()` |

`content_template()` is a Backbone/Underscore template for the live editor preview. `{{ }}` escapes, `{{{ }}}` prints raw: use the raw form only for values that passed `elementor.helpers.validateHTMLTag()` or `elementor.helpers.sanitize()`. Run URLs through `elementor.helpers.sanitizeUrl()`. Keep the markup identical to `render()`, or skip `content_template()` entirely and let the editor fetch the PHP render, which is slower but cannot drift.

## 5. Output caching

Since 3.22 a widget may let Elementor cache its HTML. `is_dynamic_content()` returns `true` by default, meaning "do not cache". Return `false` only when the output is the same for every visitor and does not depend on time, user, cart, query string or random values. Elementor still skips the cache when a dynamic tag or display condition is used.

After changing the render code of a cached widget, clear caches, because saved pages keep the old HTML:

```bash
wp elementor flush-css
```

That also deletes the element cache meta. Clear page caches and the CDN too.

## 6. Test

1. Drop the widget on a page in the editor and change every control. The preview must match the front end exactly; compare the HTML.
2. Save, reload the editor, check every value came back.
3. Save hostile values: `"><img src=x onerror=alert(1)>` in text fields, `javascript:alert(1)` as link, an `onclick|x` custom attribute. View the front end source: all must be inert.
4. Log in as an editor (not admin) and repeat step 3; this is the realistic attacker.
5. Test with Optimized Markup on and off, and at the mobile and tablet breakpoints.
6. Duplicate the page and use the widget twice on one page; IDs and scripts must not clash.

## Report

Give the widget name and controls (IDs are now a contract), where assets load, the escaping per control, caching choice with the reason, and test results. Renaming a widget or control, or changing a control type on a site with saved pages, needs the user's approval and a migration plan, because existing content will lose those values.
