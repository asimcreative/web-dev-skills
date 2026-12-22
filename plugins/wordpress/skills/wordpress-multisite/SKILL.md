---
name: wordpress-multisite
description: Decides whether WordPress multisite fits, sets up a network, and writes or fixes plugin code that works across sites. Use when planning many sites under one install, converting a single site to a network, mapping domains, when a network-activated plugin did not set up its tables on each site, when switch_to_blog returns wrong data, when site admins cannot add users or unfiltered HTML, or when cron and updates must run on every site.
license: MIT
---

# WordPress multisite

Multisite shares code, users and one database between sites. It is right when the sites really share those things, and painful when they do not. Most plugin bugs on a network come from code that assumes one site: setup that runs once, options read from the wrong site, and switching that changes less than people think.

## 1. Decide first

| Situation | Multisite? |
| --- | --- |
| Many similar sites, same plugins and theme, one team (schools, branches, franchises, languages) | Good fit |
| Users must log in once across sites | Good fit |
| Sites for different clients, different plugins, separate billing or hosting | No. Separate installs |
| One site may later move to another host or owner | Avoid. Extracting a site is work |
| A plugin the user needs does not support multisite | No |
| Language versions only | Either works. Compare with a translation plugin on one site |

Trade-offs to state plainly: one bad plugin update breaks every site, only super admins install plugins and themes, site administrators lose `unfiltered_html` (scripts in content are stripped) and cannot edit users by default, and every site's tables live in the same database.

## 2. Set up a network

```bash
wp db export before-network.sql
wp core multisite-convert --title="Network" --base=/            # add --subdomains for site1.example.com
```

Then add the rewrite rules the network screen shows, and for subdomains a wildcard DNS record and a wildcard SSL certificate. On a site with posts published more than a month ago, the network setup screen offers only subdomains, because new site paths could clash with existing page URLs (`ALLOW_SUBDIRECTORY_INSTALL` overrides this). In a subdirectory network the main site's post permalinks get a `/blog/` prefix. Check both against existing URLs before converting.

Custom domains per site are supported in core: set the site's URL to the domain under Network Admin, Sites, and point DNS there. If logins fail on mapped domains, check `COOKIE_DOMAIN` is not set to the network domain.

## 3. Code that works on a network

**Setup per site.** Network activation fires the activation hook once, on the current site, with `$network_wide = true`. Sites created later get nothing. Create tables and defaults lazily with a version check that runs on each site, and hook new sites:

```php
function acme_install_site() {
	if ( (int) get_option( 'acme_db_version' ) >= 3 ) {
		return;
	}
	acme_create_tables(); // dbDelta with $wpdb->prefix, which is the current site's prefix.
	update_option( 'acme_db_version', 3 );
}
add_action( 'admin_init', 'acme_install_site' );

add_action( 'wp_initialize_site', function ( WP_Site $site ) {
	switch_to_blog( $site->blog_id );
	acme_install_site();
	restore_current_blog();
}, 20 );
```

Priority 20 runs after core has created the new site's tables (core uses 10). Remove per-site data with `wp_uninitialize_site`, and in `uninstall.php` loop over all sites.

**Options.** `get_option()` reads the current site. `get_site_option()` and `get_network_option()` read the network. Settings that must be the same everywhere go in network options and on a network admin screen (`network_admin_menu`).

**Switching.** `switch_to_blog()` changes the database prefix, the object cache context and the upload paths. It does **not** load the other site's plugins, theme, post types, taxonomies or rewrite rules. Reading posts of a post type registered only on the other site works through SQL, but `get_permalink()` and `get_post_type_object()` can return wrong results. Call `restore_current_blog()` once for every switch, in a `finally` when code can throw. In a loop over hundreds of sites, prefer WP-CLI per site over switching inside a web request.

**Users and roles.** A user exists once for the network and has a role per site. `is_super_admin()` is not a role. Check capabilities as usual, with `current_user_can_for_site()` (6.7+) when acting on another site.

**Uploads.** Each site stores files in `wp-content/uploads/sites/ID/`, except the main site. Networks created before WordPress 3.5 may still use `blogs.dir` and `ms-files.php`.

## 4. Run things on every site

```bash
wp site list --fields=blog_id,url,archived,deleted
wp site list --field=url | xargs -I{} wp --url={} core update-db
wp core update-db --network
wp cron event run --due-now --network                # WP-CLI 3.0; on 2.x loop with --url
wp search-replace 'old' 'new' --network --dry-run
```

Most WP-CLI commands act on the main site unless given `--url`. Plugin and theme activation can be network-wide (`--network`) or per site.

## 5. Common faults

| Symptom | Check |
| --- | --- |
| Redirect loop or "Error establishing a database connection" after a move | `DOMAIN_CURRENT_SITE`, `PATH_CURRENT_SITE`, and the `wp_site` and `wp_blogs` rows (see wordpress-migration) |
| New site has no plugin tables | Activation-only setup (step 3) |
| Site admin cannot add users | By design; enable "Allow site administrators to add new users" in network settings |
| Embed or script removed from content | Missing `unfiltered_html`; use a block or shortcode that outputs the markup safely |
| One site slow | Its own tables and plugins: `wp --url=... profile` |

## Report

Give the decision with reasons, the network type, steps taken or planned, per-site behavior of each custom plugin (setup, options, uninstall), and the commands for running maintenance across sites. Converting a live site to a network and network-activating plugins affect every site: back up and get approval first.
