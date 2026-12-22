---
name: wordpress-staging-workflow
description: Sets up and runs a WordPress staging site and deploys changes to live without losing orders, comments or edits made on live in the meantime. Use when creating a staging copy, when staging sent real emails or charged customers, when pushing staging to live would overwrite new orders, when site editor, theme.json, menu or builder changes must move to live, or when deciding what goes through Git and what through the database. For a one-time host move, use wordpress-migration.
license: MIT
---

# WordPress staging workflow

Code moves one way (Git to staging to live). Content moves the other way (live down to staging). The classic disaster is pushing a staging database to live and erasing every order, comment and user created since the copy. The second is a staging site that emails real customers.

## 1. Decide what lives where

| Thing | Where it is stored | How it moves to live |
| --- | --- | --- |
| Plugin and theme code, mu-plugins, `theme.json` file | Files | Git or deploy tool |
| Plugin versions | Files | Deploy, or `composer.json` if used |
| Posts, pages, products, orders, users, comments | Database | Never from staging. Create on live, or export/import specific items |
| Site editor changes to templates, parts, global styles, navigation | Database (`wp_template`, `wp_template_part`, `wp_global_styles`, `wp_navigation` posts) | Export to theme files, or recreate on live |
| Synced patterns | Database (`wp_block` posts) | Export and import as JSON |
| Builder pages and kit settings (Elementor and others) | Database (post meta, library posts) | The builder's export and import, per template |
| Plugin settings | Options | Plugin export tools, or a scripted `wp option update` |
| Uploads | Files | Sync live to staging only |

Changes made in the site editor on staging are invisible to Git. Before deploying, check for them:

```bash
wp post list --post_type=wp_template,wp_template_part,wp_global_styles,wp_navigation --fields=ID,post_type,post_name,post_modified
```

Export them into the theme (the site editor's "Export" gives a zip with templates and `theme.json`) and commit, so live gets them from files. On live, an existing database copy of the same template overrides the theme file; clear its customizations after deploy.

## 2. Make staging safe before first use

Put this in `wp-content/mu-plugins/staging-guard.php` on staging only (keep it out of the live deploy):

```php
<?php
/**
 * Plugin Name: Staging guard
 */

if ( 'production' === wp_get_environment_type() ) {
	return;
}

add_filter( 'pre_wp_mail', function ( $short_circuit, $atts ) {
	$to = implode( ',', (array) $atts['to'] );
	error_log( 'Staging mail blocked: ' . $to . ' | ' . $atts['subject'] );
	return true;
}, 10, 2 );

add_filter( 'pre_option_blog_public', '__return_zero' );
```

And in `wp-config.php`:

```php
define( 'WP_ENVIRONMENT_TYPE', 'staging' );
define( 'DISABLE_WP_CRON', true );
```

Also:

- Put staging behind HTTP authentication. "Discourage search engines" alone is not enough.
- Switch every payment gateway to test mode and remove live API keys. Disable outgoing webhooks, CRM and courier sync, newsletter sync and analytics.
- Do not run real cron jobs on staging. Run a single hook by hand when testing it.
- If staging holds customer data, limit who can access it. Anonymize emails and phone numbers when developers or contractors use it.

Mail plugins that send through an API may bypass `wp_mail()` filters. Check each sending plugin.

## 3. Refresh staging from live

```bash
wp @live db export - > live.sql
wp db import live.sql
wp search-replace 'https://example.com' 'https://staging.example.com' --all-tables-with-prefix --skip-columns=guid
wp option update blog_public 0
```

Rsync uploads from live, or proxy missing images to live at the web server to save disk. After every refresh, run the safety steps again: an imported database brings back live gateway keys, webhook URLs and active cron jobs.

## 4. Deploy to live

1. Merge to the main branch; CI runs tests and builds assets.
2. Back up the live database and note the release.
3. Deploy files (release folder and symlink, or your host's Git deploy).
4. Run what the release needs, idempotently: `wp core update-db`, plugin migrations, `wp rewrite flush` if routes changed, cache flush.
5. Apply recorded settings changes with a script, not by clicking twice.
6. Smoke test the key flows on live: home, login, checkout or form, admin edit screen.

For a plugin update tested on staging, update the same version on live (`wp plugin update NAME --version=X.Y.Z`), not "latest".

## 5. When the database must move up

Sometimes a rebuilt site really needs the staging database. Then freeze live (maintenance mode or disabled checkout), export the live tables that changed (orders, users, comments, form entries), import them into the final database, and only then switch. Agree a short window with the owner. Never do this on a shop without a freeze.

## Report

Describe what moves through Git and what through the database, the safety measures on staging and how they were verified (a test email blocked, gateway in test mode), the deploy steps, and the rollback. Refreshing staging overwrites work there, and any deploy, database push or content freeze on live needs the owner's approval.
