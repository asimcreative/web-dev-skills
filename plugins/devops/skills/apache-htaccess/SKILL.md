---
name: apache-htaccess
description: Writes and debugs .htaccess rules for Apache 2.4 and LiteSpeed, covering HTTPS and www redirects, front controllers, moved URLs, blocked files and cache headers. Use when a .htaccess change gives a 500 error, a redirect loops, rules seem ignored, a subfolder app returns 404, or for "Invalid command", "Options not allowed here" and AH10244 in the log. For a large list of moved URLs use seo-redirect-map.
license: MIT
---

# Apache .htaccess

`.htaccess` rules run again from the top after most rewrites, and the path they see has no leading slash. Those two facts explain most loops and most rules that "do nothing".

## 1. Before editing

```bash
cp .htaccess ".htaccess.$(date +%F-%H%M)"
curl -sI https://example.com/ | grep -i '^server'
apachectl -M 2>/dev/null | grep -E 'rewrite|headers|expires|deflate|alias'
```

- One wrong line gives a 500 for the whole site, at once. Test on a copy or in a subfolder, and keep the old file open in a second window.
- Read the exact reason in the error log (`Invalid command 'Header'` means the module is missing; `... not allowed here` means `AllowOverride` forbids it). Wrapping a line in `<IfModule>` removes the error and also the protection, silently. Use it only for things that are optional.
- **LiteSpeed** reads the same file but ignores some directives and may cache rules. **Nginx** ignores the file completely. Check the server header, or behind a CDN, ask the host.
- With root access, put rules in the virtual host and set `AllowOverride None`. It is faster and cannot be changed by a hacked plugin. Paths there start with `/`, so patterns must be adapted.
- Plugins and cPanel write marked blocks (`# BEGIN WordPress`, `# php -- BEGIN cPanel-generated handler`). Do not edit inside them. Put your rules above.

## 2. One redirect to the final address

```apache
RewriteEngine On

RewriteCond %{REQUEST_URI} !^/\.well-known/acme-challenge/
RewriteCond %{HTTPS} !=on [OR]
RewriteCond %{HTTP_HOST} !^example\.com$ [NC]
RewriteRule ^ https://example.com%{REQUEST_URI} [R=301,L]
```

- One rule covers HTTP and `www` in a single hop.
- **Behind a proxy or CDN** `%{HTTPS}` can stay `off` for ever, which gives an endless loop. Then test the forwarded header instead: `RewriteCond %{HTTP:X-Forwarded-Proto} !=https`. Trust it only if visitors cannot reach the server directly.
- This rule also redirects staging and other domains that share the folder. Add a condition for the host names it should apply to.
- **Test with `R=302` first.** Browsers remember a 301, and your own browser will keep showing an old mistake. Test with `curl`.
- A 301 can turn a POST into a GET. For APIs use 308.

## 3. Front controller

```apache
RewriteCond %{HTTP:Authorization} .
RewriteRule .* - [E=HTTP_AUTHORIZATION:%{HTTP:Authorization}]

RewriteCond %{REQUEST_FILENAME} !-f
RewriteCond %{REQUEST_FILENAME} !-d
RewriteRule ^ index.php [END]
```

- `[L]` ends the current pass, and then Apache starts over with the new URL. `[END]` stops for good. Use `END` for the last internal rewrite.
- The first pair of lines keeps the `Authorization` header for PHP under CGI and FPM. Without it, bearer tokens are missing only in production.
- **App in a subfolder:** set `RewriteBase /shop/` there, or relative targets go to the wrong path. A `.htaccess` with rewrite rules in a subfolder replaces the parent's rules, it does not add to them.
- Put redirects **above** the front controller. Below it, they never run.

## 4. Moved pages

```apache
RewriteRule ^old-page/?$ /new-page [R=301,L]

RewriteCond %{QUERY_STRING} ^id=42$
RewriteRule ^product\.php$ /products/blue-shirt [R=301,L,QSD]
```

- In `.htaccess` the pattern has no leading slash: `^old-page`, not `^/old-page`.
- `RewriteRule` never sees the query string. Match it with `RewriteCond`, and use `QSD` to drop it from the target.
- `Redirect 301 /old /new` also catches everything below it: `/old/blue/1` becomes `/new/blue/1`. For one page only use `RedirectMatch 301 ^/old$ /new`.
- Do not mix `Redirect` and `RewriteRule` for the same paths. Two modules handle them, and the order in the file does not decide which one wins.
- Hundreds of rules slow every request. Use `RewriteMap` in the virtual host.
- An encoded question mark (`%3F`) in the URL can give 403 with AH10508 in recent 2.4 versions. That is a security fix. Change the URL design before adding `UnsafeAllow3F`.

## 5. Block what must not be public

```apache
Options -Indexes

<FilesMatch "(^\.(?!well-known)|\.(sql|log|bak|old|orig|swp|dist|ini|sh|env|yml|lock)$|~$)">
    Require all denied
</FilesMatch>
<Files "composer.json">
    Require all denied
</Files>

RewriteRule (^|/)\.(git|svn|hg)(/|$) - [F]
RewriteRule ^(vendor|node_modules|storage|tests)/ - [F]
```

- `<FilesMatch>` looks at the file name only, so folders such as `.git/` need the rewrite rule.
- If `vendor/` or `.env` is inside the web root, blocking is a patch. The fix is to move the project out of it.
- Use the 2.4 syntax. `Order allow,deny` and `Deny from all` depend on an old module, and mixing both styles gives surprising results.
- **Uploads:** a file `uploads/.htaccess` that denies PHP:

```apache
<FilesMatch "(?i)\.(php\d*|phtml|phar|pht)">
    Require all denied
</FilesMatch>
```

  There is no `$` on purpose: with some handler settings `shell.php.jpg` runs as PHP. Make sure the upload form cannot replace this file.
- `Require ip 203.0.113.50` fails behind a CDN, because Apache sees the CDN's address until `mod_remoteip` is set.
- `php_value` and `php_flag` work only with mod_php. Under FPM they give a 500. Use `.user.ini`.

## 6. Headers and caching

```apache
<IfModule mod_headers.c>
    Header always set X-Content-Type-Options "nosniff"
    Header always set Referrer-Policy "strict-origin-when-cross-origin"
    <FilesMatch "-[A-Za-z0-9_-]{8,}\.(js|css|woff2)$">
        Header set Cache-Control "public, max-age=31536000, immutable"
    </FilesMatch>
</IfModule>
```

- `always` covers error pages and redirects too. If PHP sends the same header, you can get it twice; set it in one place.
- Give long lifetimes only to files with a hash in the name.
- Send HSTS only over HTTPS, and start with a short time.

## 7. Debug

1. Is the file read at all? Put a nonsense word on line one. No 500 means `AllowOverride None`, the wrong folder, or another server.
2. With server access, trace the rules for one request on a test host: `LogLevel alert rewrite:trace3`. Turn it off again, since it writes a lot.
3. `AH00124: Request exceeded the limit of 10 internal redirects` means a rewrite that matches its own result. Add a condition or `[END]`.
4. `AH10244: invalid URI path` is a blocked traversal attempt, not a rule problem.
5. Remove half of the file, test, and repeat.

```bash
for u in http://www.example.com/a?b=1 https://example.com/old-page https://example.com/.git/HEAD https://example.com/.env https://example.com/uploads/x.php https://example.com/real/route; do
  printf '%s  %s\n' "$(curl -s -o /dev/null -w '%{http_code} %{redirect_url}' "$u")" "$u"
done
curl -sIL https://www.example.com/a | grep -iE '^(HTTP|location)'
```

The last command should show one redirect, then 200. Check that a certificate challenge file under `/.well-known/` still loads.

## Report

Give the final file or diff with a comment per rule, the URL test table, what the host does not allow, rules that belong in the virtual host, and the name of the backup. Ask before changing the file on a live site or making a redirect permanent.
