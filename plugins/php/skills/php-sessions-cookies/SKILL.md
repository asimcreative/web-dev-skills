---
name: php-sessions-cookies
description: Configures PHP sessions and cookies for safe, predictable logins, covering cookie flags, session lifetime, ID regeneration, locking and remember-me tokens. Use when users are logged out at random or too early, a payment or SSO return loses the session, pages load one at a time because of the session lock, "headers already sent" stops session_start, logins survive after logout, or after a PHP 8.6 upgrade changed session defaults. For Laravel use the framework's session config.
license: MIT
---

# PHP sessions and cookies

Session problems show up as "random logouts" or "the payment page forgot my cart". Nearly always one setting differs between servers, or the cookie never comes back because of its flags.

## 1. Read the effective settings

Read them through the web server, not the CLI, which has its own `php.ini`:

```php
foreach (['save_handler', 'save_path', 'name', 'gc_maxlifetime', 'gc_probability', 'gc_divisor', 'cookie_lifetime', 'cookie_secure', 'cookie_httponly', 'cookie_samesite', 'use_strict_mode', 'lazy_write'] as $key) {
    echo $key, ' = ', var_export(ini_get("session.$key"), true), PHP_EOL;
}
```

Put this in a temporary admin-only page, and remove it afterwards.

## 2. Settings to set explicitly

```ini
session.use_strict_mode = 1
session.use_only_cookies = 1
session.cookie_secure = 1
session.cookie_httponly = 1
session.cookie_samesite = Lax
session.gc_maxlifetime = 7200
session.name = appsid
```

- PHP 8.6 made `use_strict_mode`, `cookie_httponly` and `SameSite=Lax` the defaults. Older versions have none of them, so set them yourself and the behavior is the same on every server.
- Strict mode refuses session ids the server did not create. Custom save handlers need `validateId()` and `create_sid()` for it to work, and PHP 8.6 warns when they are missing.
- `cookie_secure` needs HTTPS everywhere. Behind a load balancer that ends TLS, PHP may think the request is plain HTTP; the cookie is still sent, but code that builds redirect URLs may not be.
- Give each app on the same domain its own `session.name` and save path, or one app's garbage collector deletes the other's sessions.

## 3. Lifetime: three clocks

| Setting | What it controls |
| --- | --- |
| `session.cookie_lifetime` | When the browser drops the cookie. 0 means when the browser closes, which on phones can be never |
| `session.gc_maxlifetime` | When the server may delete unused session data |
| Your own timestamp in `$_SESSION` | When **you** decide the login expired |

The server side is the unreliable one. Garbage collection runs on a fraction of requests (`gc_probability / gc_divisor`), and on Debian and Ubuntu packages it is switched off and a cron job deletes old files, using the value from the `php.ini` files, not from pool settings or `ini_set()`. Another site with a shorter value and the same save path also deletes your files.

So enforce timeouts in code:

```php
$now = time();
if (isset($_SESSION['last_seen']) && $now - $_SESSION['last_seen'] > 1800) {
    $_SESSION = [];
    session_regenerate_id(true);
}
$_SESSION['last_seen'] = $now;
```

## 4. Login and logout

On login, after checking the password:

```php
session_regenerate_id(true);
$_SESSION['user_id'] = $user->id;
$_SESSION['auth_at'] = time();
```

- Regenerating stops session fixation: an id known before login is useless after it. Do it also when rights change, such as switching to admin.
- `true` deletes the old session at once. On a slow mobile connection a parallel request may still use the old id and log the user out. If that matters, keep the old session for a few seconds marked as moved; the PHP manual's session security page describes this.

On logout:

```php
$_SESSION = [];
$params = session_get_cookie_params();
setcookie(session_name(), '', ['expires' => time() - 3600] + array_intersect_key($params, array_flip(['path', 'domain', 'secure', 'httponly', 'samesite'])));
session_destroy();
```

The cookie must be deleted with the same path and domain it was set with, or the browser keeps it.

## 5. Payments, SSO and SameSite

With `SameSite=Lax`, the browser does not send the session cookie on a cross-site **POST**. A payment gateway or identity provider that returns the user with a form POST arrives without a session, so the cart or login seems lost.

Fix it in this order:

1. Ask the provider for a GET return, and confirm the payment on the server by its id, not by the session.
2. Put a signed, short-lived token in the return URL and look the order up by it.
3. Only if neither works, give that one cookie `SameSite=None; Secure`. Never lower it for the whole site.

`SameSite=Strict` breaks arriving from email links: the first page view looks logged out.

## 6. The session lock

File sessions are locked from `session_start()` until the script ends. Ten parallel AJAX calls from one user run one after another, and a slow report blocks every other tab.

- Call `session_write_close()` as soon as the request has written what it needs.
- For read-only requests: `session_start(['read_and_close' => true]);`
- Redis and Memcached handlers lock only if configured; without a lock, parallel requests overwrite each other's changes.

## 7. "Headers already sent"

`session_start()` and `setcookie()` send headers, so nothing may be printed before them. The warning names the file and line that printed first: often a blank line after `?>`, a byte order mark, or a notice. Remove the closing `?>` from PHP-only files.

## 8. Cookies you set yourself

```php
setcookie('__Host-pref', $value, [
    'expires' => time() + 86400 * 30,
    'path' => '/',
    'secure' => true,
    'httponly' => true,
    'samesite' => 'Lax',
]);
```

- The `__Host-` prefix makes the browser refuse the cookie unless it is secure, has path `/` and no domain. Subdomains cannot then overwrite it.
- Cookies are user input. Never store a user id, role or price in one without a signature, and prefer storing it on the server.
- **Remember me:** store a random selector and a hash of a random token in a table, put both in the cookie, compare with `hash_equals()`, issue a new token on each use, and delete all tokens on password change.

## Report

Give the effective settings before and after, the cause of the lost sessions, where lifetimes are now enforced, which cookies changed flags, and what was tested (login, logout, payment return, parallel requests). Changing session storage or invalidating all sessions logs everyone out, so get the user's approval first.
