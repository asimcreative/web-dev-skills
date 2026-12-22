---
name: security-ssrf-protection
description: Makes server-side fetching of user-supplied URLs safe, so link previews, webhooks, image imports and PDF renderers cannot reach internal services or cloud metadata. Use when the app fetches a URL a user typed, a scanner reports SSRF, file_get_contents, curl, Guzzle, Http::get, fetch or axios receives request data, or a headless browser renders user HTML. Covers DNS rebinding, redirects and IPv6.
license: MIT
---

# SSRF protection

The usual fix is a check on the URL text, such as "host is not localhost". It fails because the name is resolved again at connect time, redirects go elsewhere, and addresses can be written in many forms. Check the address you actually connect to.

## 1. Find the fetchers

```bash
git grep -nE 'file_get_contents\(|fopen\(|curl_init|curl_setopt|Http::|GuzzleHttp|wp_remote_|wp_safe_remote_|getimagesize\(|simplexml_load_file|DOMDocument.*load\(' -- '*.php'
git grep -nE 'fetch\(|axios|got\(|http\.request|https\.get|undici|puppeteer|playwright' -- '*.js' '*.ts'
```

Mark where the URL comes from. Not obvious sources: webhook URLs that customers configure, "import from URL" for images, avatars from a profile URL, oEmbed and link previews, XML or SVG that references external files, PDF generation from HTML containing `<img src>`, and stored URLs fetched later by a queue job.

## 2. Prefer not to fetch arbitrary URLs

| Need | Safer design |
| --- | --- |
| Fetch from a few known services | Allowlist of exact hosts, compared after parsing |
| User image by URL | Let the browser upload the file instead |
| Link previews | A small separate worker with no access to the internal network |
| Customer webhooks | Allow only HTTPS on port 443 to public addresses, and send through an egress proxy |
| HTML to PDF | Turn off network access in the renderer, pass images in as data |

When arbitrary public URLs are truly needed, use all the controls below.

## 3. Controls for a general fetcher

1. Parse the URL. Allow only `http` and `https`, ports 80 and 443, no user and password part.
2. Resolve the host yourself. Refuse if **any** returned address is not public: loopback, private, link-local (`169.254.169.254` is the cloud metadata address), carrier-grade NAT `100.64.0.0/10`, multicast, reserved, and IPv6 forms of all of these.
3. Connect to the address you checked. Pass it to the client so it does not resolve the name again. Otherwise a short-TTL record can answer public for the check and internal for the connection.
4. Turn off automatic redirects. Re-run the whole check for each `Location`, at most three times.
5. Set connect and total timeouts, a maximum response size, and the expected content type.
6. Do not return raw errors or response bodies to the user. "Could not fetch this address" is enough.
7. Make sure no proxy settings from the environment (`HTTP_PROXY`) apply.

PHP with curl, IPv4 only on purpose to keep the check simple:

```php
function publicIpv4(string $host): string
{
    // A name with a letter in the last label. This rejects every form of a literal IP address.
    if (preg_match('/^(?=.{4,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]{0,62}$/i', $host) !== 1) {
        throw new InvalidArgumentException('Host not allowed');
    }
    $ips = array_column(@dns_get_record($host, DNS_A) ?: [], 'ip');
    foreach ($ips as $ip) {
        if (!filter_var($ip, FILTER_VALIDATE_IP, FILTER_FLAG_IPV4 | FILTER_FLAG_GLOBAL_RANGE) || (int) $ip >= 224) {
            throw new InvalidArgumentException('Host not allowed');
        }
    }

    return $ips[0] ?? throw new InvalidArgumentException('Host not found');
}

function fetchPublicUrl(string $url, int $maxBytes = 2_000_000, int $redirects = 3): string
{
    $p = parse_url($url);
    $scheme = strtolower($p['scheme'] ?? '');
    $port = $p['port'] ?? ($scheme === 'https' ? 443 : 80);
    if (!in_array($scheme, ['http', 'https'], true) || isset($p['user']) || isset($p['pass']) || !in_array($port, [80, 443], true)) {
        throw new InvalidArgumentException('URL not allowed');
    }
    $host = strtolower($p['host'] ?? '');
    $ip = publicIpv4($host);

    $body = '';
    $ch = curl_init($url);
    curl_setopt_array($ch, [
        CURLOPT_RESOLVE => ["$host:$port:$ip"],
        CURLOPT_PROTOCOLS_STR => 'http,https',
        CURLOPT_FOLLOWLOCATION => false,
        CURLOPT_PROXY => '',
        CURLOPT_CONNECTTIMEOUT => 3,
        CURLOPT_TIMEOUT => 10,
        CURLOPT_WRITEFUNCTION => function ($ch, string $chunk) use (&$body, $maxBytes): int {
            $body .= $chunk;
            return strlen($body) > $maxBytes ? 0 : strlen($chunk);
        },
    ]);
    $ok = curl_exec($ch);
    $status = curl_getinfo($ch, CURLINFO_RESPONSE_CODE);
    $next = curl_getinfo($ch, CURLINFO_REDIRECT_URL);
    if ($ok === false) {
        throw new RuntimeException('Could not fetch this address');
    }
    if ($status >= 300 && $status < 400 && $next) {
        if ($redirects < 1) {
            throw new RuntimeException('Too many redirects');
        }
        return fetchPublicUrl($next, $maxBytes, $redirects - 1);
    }

    return $body;
}
```

Why these choices:

- `FILTER_FLAG_GLOBAL_RANGE` (PHP 8.2+) refuses private, loopback, link-local and CGNAT addresses, but lets multicast through, hence the `>= 224` check.
- `CURLOPT_RESOLVE` pins the connection to the checked address while keeping the host name for TLS and the `Host` header.
- Literal IPs are refused before DNS, because `2130706433`, `0x7f.1` and `[::ffff:127.0.0.1]` all mean 127.0.0.1 to some parser.
- IPv6 is left out. If needed, check AAAA records the same way and also refuse IPv4-mapped (`::ffff:0:0/96`) and NAT64 (`64:ff9b::/96`) forms.

**WordPress:** `wp_safe_remote_get()` checks the address and ports, but resolves the name again when it connects. Add the steps above for user URLs.

**Node:** pass a `lookup` function to `http.request` that resolves with `dns.lookup(host, { all: true })` and refuses when any address is in a `net.BlockList`. The check then happens on the connection itself. Node does not call `lookup` for a literal IP, so refuse those first with `net.isIP()`. Set `maxRedirects: 0` in axios, or `redirect: 'manual'` in fetch.

## 4. Limit the damage at the network level

- On AWS, require IMDSv2 (session tokens) on every instance. Other clouds need a special header for metadata. These block simple GETs, not everything.
- Egress firewall rules: the fetcher process may reach the internet but not the private subnet, Redis, the database admin ports or the metadata address.
- Internal services should require authentication even from inside the network.

## 5. Tests

Unit tests on the check function, no network calls to real internal systems:

- Refused: `http://127.0.0.1/`, `http://2130706433/`, `http://[::1]/`, `http://localhost/`, `http://169.254.169.254/`, `ftp://example.com/`, `https://user:pass@example.com/`, `https://example.com:8080/`.
- Refused: a host resolving to `10.0.0.5` (mock the resolver), and a redirect to such a host.
- Accepted: a public address. A body over the limit stops with a clear error.

## Report

List each fetcher, the source of its URL, the design chosen, the controls in place, test results, and network-level protections present or missing. Ask before changing firewall or cloud instance settings.
