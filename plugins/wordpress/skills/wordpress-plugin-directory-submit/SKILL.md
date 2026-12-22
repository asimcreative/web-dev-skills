---
name: wordpress-plugin-directory-submit
description: Prepares a plugin for the WordPress.org Plugin Directory, covering readme.txt, name and trademark rules, Plugin Check, the zip, review replies and the first SVN release. Use when the user wants to publish or submit a plugin to WordPress.org, got a "Review in Progress" email, had a plugin rejected or closed, or an update does not show because of the stable tag. For a general code audit use wordpress-plugin-review.
license: MIT
---

# WordPress plugin directory submission

Reviews stall on the same few things: a name that starts with a brand, missing escaping, an undisclosed outside service, and a zip full of development files. Clear those before the queue, because each round trip can take days.

## 1. Is it allowed at all?

Read the current [detailed guidelines](https://developer.wordpress.org/plugins/wordpress-org/detailed-plugin-guidelines/) and stop early if the plugin is one of these:

- Locked or time-limited features that payment unlocks. Paid work must live in a separate add-on or in a real outside service.
- Lets users insert or run arbitrary PHP or JavaScript, or installs code from other servers.
- A framework, library or boilerplate, or a copy of what core or hundreds of plugins already do without a clear difference.
- Bundles anything not compatible with the GPL, including images and fonts.

## 2. Name and slug

The slug comes from the `Plugin Name` header. It can be changed once by the author after submitting and never after approval. It also has to match the text domain.

- Do not begin with another product's name. "Stock Alerts for WooCommerce" is the accepted pattern; "WooCommerce Stock Alerts" is not.
- No "WordPress" or "plugin" in the slug, no version numbers, English letters and digits only.
- Search the directory for the slug first. If the plugin already runs on private sites under that slug, those sites would be offered the directory version as an update. Tell the user.
- An organisation's plugin must be submitted from that organisation's account and email domain.

## 3. Fix what reviewers look for

- Every input sanitized, every output escaped at the point of printing, nonces **and** capability checks on every action.
- Unique prefix of 4 or more characters on functions, classes, constants, options, handles, hooks and post types.
- Scripts and styles through the enqueue functions, never printed tags. Local copies only; no CDN except fonts. No second copy of jQuery or other core libraries.
- HTTP through `wp_remote_*`, not cURL.
- No HEREDOC or NOWDOC: scanners cannot check escaping inside it.
- Minified or built files need their source in the plugin or a public link in the readme.
- No tracking or outside request without opt-in. No "powered by" link on the front end unless the user turned it on.
- Admin notices only where relevant and dismissible.

**Outside services** need their own readme section for each one: what it is, what data is sent and when, and links to its terms and privacy policy. This is one of the most common reasons for a second round.

## 4. readme.txt

```text
=== Acme Stock Alerts ===
Contributors: acmeuser
Tags: stock, notifications, email
Requires at least: 6.6
Tested up to: 7.2
Requires PHP: 8.1
Stable tag: 1.0.0
License: GPLv2 or later
License URI: https://www.gnu.org/licenses/gpl-2.0.html

Emails customers when a product is back in stock.

== Description ==

== External services ==

== Frequently Asked Questions ==

== Changelog ==
```

- `Contributors` are WordPress.org usernames, case sensitive.
- 1 to 5 tags, no competitor names. Short description up to 150 characters, no markup.
- `Tested up to` is the newest major version you really tested, digits only.
- Keep the file under 10 KB. Move old changelog entries to `changelog.txt`.
- Paste it into the official readme validator before submitting.

## 5. Check and package

```bash
wp plugin install plugin-check --activate
wp plugin check acme-stock-alerts --mode=new
```

Use a test site with `WP_DEBUG` on. Fix all errors. For a warning you keep, note the reason for the reviewer.

Then run the bundled script on the folder you will zip. It checks that the versions match, the readme limits and leftover development files:

```bash
node scripts/check-release.mjs path/to/acme-stock-alerts
```

See [scripts/check-release.mjs](scripts/check-release.mjs). The zip must be under 10 MB, contain one top folder named after the slug, and install through **Plugins > Add New > Upload**. Leave out `node_modules`, tests, `.git`, `.env` and development Composer packages.

## 6. Submit and answer

The user submits from their own account, which must read mail from `plugins@wordpress.org`. Most authors can have one plugin in review at a time. Published waiting times differ between pages of the handbook, so do not promise a date.

When the review email arrives:

1. Reply in the **same** email thread. Do not submit the plugin again.
2. Fix the whole class of problem, not only the lines quoted. The email shows examples, not a full list.
3. Upload the new zip on the submission page, then reply with a short list of what changed.
4. If a point is a false positive, say why in one or two sentences with file and line.

A review left unfinished for 3 months is rejected, but it can be fixed and sent again later.

## 7. First release in SVN

Approval only creates an empty repository. Until files are committed, nothing is public.

```bash
svn co https://plugins.svn.wordpress.org/acme-stock-alerts acme-svn
cp -r build/acme-stock-alerts/. acme-svn/trunk/
cd acme-svn
svn add --force trunk assets
svn cp trunk tags/1.0.0
svn ci -m "Release 1.0.0" --username acmeuser
```

- The main file sits directly in `trunk/`, never in a subfolder.
- Banners (`banner-772x250.png`, `banner-1544x500.png`), icons (`icon-128x128.png`, `icon-256x256.png`) and screenshots go in the top-level `assets/` folder, not in `trunk/assets/`.
- Use the SVN password from the WordPress.org account settings. The username is case sensitive.
- SVN is for releases. Do not commit every small change.

**An update does not appear?** Users get it only when the `Version` header rises. The directory reads `Stable tag` from `trunk/readme.txt` and then everything else from that tag folder, so the folder must exist and hold the same version in both the header and its own readme. Allow up to 6 hours before asking for help.

## Report

List what was fixed, the Plugin Check result, remaining warnings with reasons, the slug, the outside services disclosed, and the zip path. Submitting, replying to reviewers and `svn ci` are public actions under the user's name: prepare them, and let the user approve each one.
