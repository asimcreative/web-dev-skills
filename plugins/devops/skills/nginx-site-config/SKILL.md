---
name: nginx-site-config
description: Writes and reviews Nginx server blocks for Laravel, WordPress and other PHP sites, Node apps behind a proxy, WebSockets, and static or single page apps. Use when adding a site, fixing 403, 404, redirect loops, downloads of PHP source, "413 Request Entity Too Large", missing security headers, wrong site on a domain, or a proxy_pass path that is off by one slash. For gateway errors use nginx-502-504-debug.
license: MIT
---

# Nginx site config

Nginx does exactly what the file says, and the surprises come from four rules: which server block is the default, which location wins, how a trailing slash changes `proxy_pass`, and when `add_header` disappears.

## 1. Look before writing

```bash
nginx -v
sudo nginx -T | grep -nE '^# configuration file|server_name|listen|root |include '
ls -l /run/php/*.sock
```

- `nginx -T` prints the config that would be loaded, with all includes. Read that, not one file.
- **HTTP/2 syntax depends on version.** From 1.25.1 use `http2 on;`. Older versions, including Ubuntu 24.04's 1.24, need `listen 443 ssl http2;` and refuse to start on `http2 on;`.
- Copy the existing file outside `sites-enabled` before editing. A `.bak` file inside it is loaded as a second site.

## 2. PHP site (Laravel shape)

```nginx
server {
    listen 80;
    listen [::]:80;
    server_name example.com www.example.com;
    return 301 https://example.com$request_uri;
}

server {
    listen 443 ssl;
    listen [::]:443 ssl;
    http2 on;
    server_name example.com;

    root /var/www/example/current/public;
    index index.php;

    ssl_certificate     /etc/letsencrypt/live/example.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/example.com/privkey.pem;

    client_max_body_size 20m;
    add_header X-Content-Type-Options nosniff always;
    add_header Referrer-Policy strict-origin-when-cross-origin always;

    location / {
        try_files $uri $uri/ /index.php?$query_string;
    }

    location ~ ^/index\.php(/|$) {
        include fastcgi_params;
        fastcgi_param SCRIPT_FILENAME $realpath_root$fastcgi_script_name;
        fastcgi_param DOCUMENT_ROOT $realpath_root;
        fastcgi_pass unix:/run/php/php8.4-fpm.sock;
    }

    location ~ \.php$ { return 404; }
    location ~ /\.(?!well-known/) { return 404; }
}
```

- `https://www.example.com` also needs a server block with a certificate that covers `www`. Otherwise it lands on the default site or shows a warning.
- Only `index.php` runs. The later `\.php$` rule keeps an uploaded script from being executed or shown as text. **Regex locations are tested in file order, and the first match wins**, so the order here matters.
- `$realpath_root` resolves the `current` symlink. With `$document_root`, OPcache can serve the old release after a deploy.
- Always `include fastcgi_params` before your own `fastcgi_param` lines, so they win.
- `client_max_body_size` (1 MB by default) must match `upload_max_filesize` and `post_max_size`.

**WordPress and older PHP** run many entry files, so replace the two PHP locations:

```nginx
location ~* ^/wp-content/uploads/.*\.php$ { return 404; }

location ~ \.php$ {
    try_files $uri =404;
    include fastcgi_params;
    fastcgi_param SCRIPT_FILENAME $document_root$fastcgi_script_name;
    fastcgi_pass unix:/run/php/php8.4-fpm.sock;
}
```

`try_files $uri =404` stops requests such as `/uploads/photo.jpg/x.php` from running an image as PHP.

## 3. Node app behind a proxy

In the `http` context (a file in `conf.d`):

```nginx
map $http_upgrade $connection_upgrade {
    default upgrade;
    ''      '';
}

upstream shop_app {
    server 127.0.0.1:3000;
    keepalive 16;
}
```

In the server block:

```nginx
location / {
    proxy_pass http://shop_app;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_set_header Upgrade $http_upgrade;
    proxy_set_header Connection $connection_upgrade;
    proxy_read_timeout 60s;
}
```

- **The trailing slash.** For `location /api/`, `proxy_pass http://app;` sends `/api/users`, and `proxy_pass http://app/;` sends `/users`. Decide what the app expects and test one URL.
- `localhost` can resolve to `::1` first while Node listens on `127.0.0.1` only. Write the address.
- WebSockets drop after `proxy_read_timeout` without traffic. Have the app send a ping more often, or raise the value in that location only.
- Server-sent events and streamed answers need `proxy_buffering off;` in their location.
- The app must trust exactly one proxy. `$proxy_add_x_forwarded_for` keeps whatever the visitor sent and adds the real address at the end, so an app that reads the first entry can be fooled.
- A host name in `proxy_pass` is resolved once at start. If the address changes, or DNS is down at boot, use a `resolver` with a variable.

## 4. Static site or single page app

```nginx
location /assets/ {
    try_files $uri =404;
    add_header Cache-Control "public, max-age=31536000, immutable";
}
location = /index.html {
    add_header Cache-Control "no-cache";
}
location / {
    try_files $uri $uri/ /index.html;
}
```

The `=404` for assets matters. Without it, a missing old script returns `index.html` with status 200, and the browser reports a MIME type error after each deploy. Serve a real 404 for unknown pages if search engines read the site.

## 5. Rules that cause wrong results

- **Location choice.** An exact `=` match wins, then the longest prefix if it is marked `^~`, then the first matching regex, then the longest prefix. So a prefix `location /uploads/` loses to a regex for `\.php$`.
- **`add_header` is not added up.** One `add_header` inside a location removes all headers inherited from the server block. Repeat them, or put them in a shared include. Version 1.29.3 and later has `add_header_inherit merge;`.
- **`root` and `alias`.** `root` adds the whole URI to the path, `alias` replaces the location part. With `alias`, end both sides with a slash, or `/files../secret` can escape the folder.
- **Default site.** Without `default_server`, the first block loaded answers unknown names. Add an explicit one that refuses:

```nginx
server {
    listen 80 default_server;
    listen [::]:80 default_server;
    listen 443 ssl default_server;
    listen [::]:443 ssl default_server;
    server_name _;
    ssl_reject_handshake on;
    return 444;
}
```

- **`if` in a location** is safe only with `return` or `rewrite ... last`. For conditions use `map`.
- **Redirect loop behind a CDN.** The CDN speaks HTTP to the server while the server redirects to HTTPS. Set the CDN to full TLS instead of removing the redirect.
- **HSTS** cannot be taken back quickly. Start with a short `max-age`, and add `includeSubDomains` only when every subdomain has HTTPS.

## 6. Apply and prove

```bash
sudo nginx -t && sudo systemctl reload nginx
for u in http://example.com/ https://example.com/ https://www.example.com/x https://example.com/.env https://example.com/missing.php https://example.com/nope; do
  printf '%s  %s\n' "$(curl -s -o /dev/null -w '%{http_code} -> %{redirect_url}' "$u")" "$u"
done
curl -sI https://example.com/ | grep -iE 'x-content|cache-control|strict'
```

Reload, not restart: a failed reload keeps the old config running. If a change has no effect, check that the file is linked in `sites-enabled` and that `error.log` shows no failed reload. Also try one large upload, one asset, one login and the `www` name.

## Report

Give the file path and diff, the Nginx version, results of the URL table, upload and timeout limits chosen, and where the backup is. Ask before reloading a production server or turning on HSTS.
