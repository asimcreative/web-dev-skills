---
name: php-curl-requests
description: Calls HTTP APIs with cURL using timeouts, TLS verification, status checks, safe retries and readable errors, and fetches user-supplied URLs without opening an SSRF hole. Use when a request hangs and blocks PHP workers, curl_exec returns false, "unable to get local issuer certificate" appears, a 500 response is treated as success, POST data arrives empty, a webhook or image URL from a user must be fetched, or file_get_contents on URLs must be replaced. For Laravel use laravel-http-client.
license: MIT
---

# PHP cURL requests

Defaults are the problem. cURL waits for ever, follows no redirects, reports a 500 page as success, and accepts any URL scheme. Each call needs a few explicit decisions.

## 1. One wrapper, used everywhere

```php
/** @return array{status: int, headers: array<string, string>, body: string} */
function httpRequest(string $method, string $url, array $headers = [], ?string $body = null, int $timeout = 15): array
{
    $responseHeaders = [];
    $ch = curl_init($url);
    curl_setopt_array($ch, [
        CURLOPT_CUSTOMREQUEST => $method,
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_HTTPHEADER => $headers,
        CURLOPT_CONNECTTIMEOUT => 5,
        CURLOPT_TIMEOUT => $timeout,
        CURLOPT_PROTOCOLS_STR => 'https,http',
        CURLOPT_FOLLOWLOCATION => false,
        CURLOPT_HEADERFUNCTION => static function ($ch, string $line) use (&$responseHeaders): int {
            $parts = explode(':', $line, 2);
            if (count($parts) === 2) {
                $responseHeaders[strtolower(trim($parts[0]))] = trim($parts[1]);
            }

            return strlen($line);
        },
    ]);
    if ($body !== null) {
        curl_setopt($ch, CURLOPT_POSTFIELDS, $body);
    }
    $result = curl_exec($ch);
    if ($result === false) {
        throw new RuntimeException(sprintf('HTTP %s %s failed: %s (%d)', $method, parse_url($url, PHP_URL_HOST), curl_error($ch), curl_errno($ch)));
    }

    return ['status' => curl_getinfo($ch, CURLINFO_RESPONSE_CODE), 'headers' => $responseHeaders, 'body' => $result];
}
```

- **Two timeouts.** `CONNECTTIMEOUT` covers reaching the server, `TIMEOUT` the whole transfer. Without them a slow partner holds a PHP-FPM worker until the pool is full and the whole site stops. Pick the total from what the user can wait for, usually under 10 seconds in a web request.
- **Status is not an error to cURL.** A 404 or 500 returns the body and no failure. Check `status` in every caller.
- Never set `CURLOPT_SSL_VERIFYPEER` to false or `CURLOPT_SSL_VERIFYHOST` to 0. "Unable to get local issuer certificate" means the CA bundle is missing: set `curl.cainfo` in `php.ini` to a current bundle, or update the system's CA package.
- `CURLOPT_PROTOCOLS_STR` needs PHP 8.3 and libcurl 7.85 or later. On older builds use `CURLOPT_PROTOCOLS => CURLPROTO_HTTPS | CURLPROTO_HTTP`.
- `curl_close()` is deprecated from PHP 8.5; the handle closes itself when the variable is unset.
- Only include the host in error messages and logs. URLs often carry keys in the query string.

## 2. Sending data

| Server expects | Send |
| --- | --- |
| JSON | `json_encode($data, JSON_THROW_ON_ERROR)` and header `Content-Type: application/json` |
| Normal form | `http_build_query($data)` |
| File upload | An array with `new CURLFile($path, $mime, $name)` |

Passing an array to `CURLOPT_POSTFIELDS` sends `multipart/form-data`, not a normal form. Many APIs then see empty fields. A value starting with `@` is not a file upload since PHP 5.6, so stray `@` is safe.

For large bodies, libcurl adds `Expect: 100-continue` and waits up to a second for a server that never answers it. Current libcurl does this only above 1 MB; older builds did it above 1 KB. Send an empty `Expect:` header to switch that off.

Decode JSON answers with `json_decode($body, true, 512, JSON_THROW_ON_ERROR)` only after checking the status and `content-type`. An HTML error page from a proxy is not JSON.

## 3. Retries

Retry only when repeating cannot do harm and the error is temporary:

| Result | Retry? |
| --- | --- |
| Connect failed, DNS failed (errno 6, 7) | Yes, the request never arrived |
| Timeout after sending (errno 28) | Only if the call is idempotent or carries an idempotency key |
| 429, 502, 503, 504 | Yes, after `Retry-After` or a growing wait |
| 400, 401, 403, 404, 422 | No, fix the request |
| 500 on a payment or order | No; check the status at the provider first |

```php
for ($attempt = 1; ; $attempt++) {
    try {
        $response = httpRequest('GET', $url, $headers);
        if (!in_array($response['status'], [429, 502, 503, 504], true) || $attempt === 3) {
            break;
        }
    } catch (RuntimeException $e) {
        if ($attempt === 3) {
            throw $e;
        }
    }
    usleep((2 ** $attempt) * 200_000 + random_int(0, 200_000));
}
```

The random part keeps many workers from retrying at the same moment. Inside a web request keep the total wait short; longer retries belong in a queue.

## 4. Fetching URLs that users give you

Avatar URLs, webhook targets and link previews let an attacker make your server call `http://127.0.0.1:8080/admin` or the cloud metadata address. Allowing only `https` is not enough:

1. Parse the URL and allow only `https` (and `http` if needed), on ports 443 and 80.
2. Resolve the host yourself, and reject private, loopback, link-local and reserved addresses, for IPv4 and IPv6:

```php
$ip = gethostbyname($host);
$public = filter_var($ip, FILTER_VALIDATE_IP, FILTER_FLAG_NO_PRIV_RANGE | FILTER_FLAG_NO_RES_RANGE);
```

3. Pin the connection to that address with `CURLOPT_RESOLVE => ["$host:443:$ip"]`, so DNS cannot change between check and request.
4. Keep `CURLOPT_FOLLOWLOCATION` off. Follow redirects yourself, and check each new location with steps 1 to 3.
5. Limit size with `CURLOPT_MAXFILESIZE_LARGE`, and abort in `CURLOPT_XFERINFOFUNCTION` when the download passes the limit, because servers can omit the length.

`gethostbyname()` returns only one IPv4 address. If the host may have IPv6, use `dns_get_record()` and check every address. When in doubt, send these fetches through an outgoing proxy that blocks internal ranges.

## 5. Debugging a failed call

```php
curl_setopt($ch, CURLOPT_VERBOSE, true);
curl_setopt($ch, CURLOPT_STDERR, $log = fopen('php://temp', 'w+'));
```

Then read `$log`. `curl_getinfo($ch)` gives timings: a large `connect_time` points at network or firewall, a large `starttransfer_time` at the remote server. Remove `Authorization` headers before saving such logs.

Compare with the same call from the shell on the same server: `curl -v https://api.example.com/health`. If the shell works and PHP does not, compare the CA bundle, proxy variables and the cURL version in `curl_version()`.

## Report

List each outgoing call with its timeouts, retry rule and error handling, any place where TLS checks were off, user-supplied URLs and how they are restricted, and a test against a stubbed slow or failing server. Calls that send money, messages or orders must not be retried or replayed without the user's approval.
