---
name: ssl-certificate-setup
description: Issues, installs, renews and debugs TLS certificates with Certbot, cPanel AutoSSL or a paid CA, ready for shorter certificate lifetimes. Use for "Your connection is not private", ERR_CERT_DATE_INVALID, NET::ERR_CERT_COMMON_NAME_INVALID, "unable to get local issuer certificate", expired certificates although renewal ran, failed ACME challenges, rate limits, wildcard certificates and mixed content after moving to HTTPS.
license: MIT
---

# TLS certificates

Getting a certificate is easy now. Outages come from renewals: the timer never ran, the challenge was blocked months later, or the new file was saved and the web server kept serving the old one.

## 1. Look at what visitors get

```bash
D=example.com
openssl s_client -connect "$D:443" -servername "$D" </dev/null 2>/dev/null | openssl x509 -noout -subject -issuer -dates -ext subjectAltName
curl -sS -o /dev/null -w '%{http_code} verify=%{ssl_verify_result}\n' "https://$D/"
dig +short A "$D"; dig +short AAAA "$D"; dig +short CAA "$D"
sudo certbot certificates 2>/dev/null
```

`-servername` matters: without it the server may show another site's certificate. Behind a CDN this shows the CDN's certificate, so test the origin too with `-connect ORIGIN_IP:443`.

| Finding | Cause |
| --- | --- |
| Old dates, but the file on disk is new | The server was not reloaded after renewal |
| Name mismatch | The name is missing (often `www`), or the default site answered |
| Works in browsers, fails in curl, PHP or an app | Intermediate certificate missing. Serve `fullchain.pem`, not `cert.pem` |
| Correct on IPv4, wrong on IPv6 | AAAA points to another server |
| Valid here, "expired" for one client | Wrong clock or an old trust store on that client |
| Mail or FTP warns, the site is fine | Those services have their own certificate setting and need their own reload |

## 2. Lifetimes are getting shorter

| From | Longest lifetime allowed for any public CA |
| --- | --- |
| 15 March 2026 | 200 days |
| 15 March 2027 | 100 days |
| 15 March 2029 | 47 days |

Let's Encrypt moves faster. Its default certificate is valid for 90 days, goes to 64 days on 10 February 2027 and to 45 days on 16 February 2028. The opt-in `tlsserver` profile already gives 45 days. Check its site for changes to these dates.

What follows from this:

- **Remove fixed renewal rules.** "Every 60 days", or "renew when 30 days are left", stops being right. Certbot 4 and later renews when a third of the lifetime remains. Older versions use a fixed 30 days, so update them.
- Set expiry alerts by share of lifetime, not a fixed 30 days, or a 45-day certificate alarms every month.
- A certificate that someone renews by hand is now a yearly task becoming a monthly one. Automate it or move it to a CA with ACME.
- Do not pin certificates or intermediates in apps. They change without notice.
- Let's Encrypt sends no expiry emails any more. Your own monitoring is the only warning.

## 3. Choose the validation

| Method | Use when | Watch out for |
| --- | --- | --- |
| HTTP-01 | One server, port 80 open | Checks every name on port 80, also over IPv6. Redirects to HTTPS are fine |
| DNS-01 | Wildcards, several servers, no public port 80 | Needs a DNS API token. Limit it to that zone, or delegate `_acme-challenge` by CNAME |
| cPanel AutoSSL | Shared hosting | All names on the account are checked by the host. Do not run another client beside it |

A wildcard covers one level: `*.example.com` covers neither `example.com` nor `a.b.example.com`. List both `example.com` and `*.example.com`.

## 4. Issue with Certbot

Test against staging first. Failed tries on the real service use up limits.

```bash
sudo certbot certonly --webroot -w /var/www/example/public -d example.com -d www.example.com --dry-run
sudo certbot certonly --webroot -w /var/www/example/public -d example.com -d www.example.com \
  --deploy-hook 'nginx -t && systemctl reload nginx'
```

- `--nginx` and `--apache` edit the site config for you. `certonly` leaves it alone, which suits configs kept in Git.
- **The deploy hook is required with `certonly`.** Without it, renewal works and visitors still get the expired certificate. For all certificates, put an executable script in `/etc/letsencrypt/renewal-hooks/deploy/`.
- In the web server use the paths under `/etc/letsencrypt/live/<name>/`. Never copy the files elsewhere, since the copies are not renewed. If another service needs a copy, make it in the deploy hook.
- Do not install Certbot twice (package and snap). Two timers and two versions fight over one folder.
- Do not delete files in `/etc/letsencrypt` by hand. Remove the references in the web server first, then run `certbot delete --cert-name NAME`.

**A paid certificate:** create the key on the server, send only the CSR, and join the files in the order server certificate, then intermediates. Check that key and certificate belong together:

```bash
openssl x509 -in fullchain.pem -noout -pubkey | openssl sha256
openssl pkey -in privkey.pem -pubout | openssl sha256
```

Both lines must be equal. A private key that was sent by email or chat should be replaced.

## 5. When issuing fails

Read `/var/log/letsencrypt/letsencrypt.log`, then test the way the CA does:

```bash
W=/var/www/example/public/.well-known/acme-challenge
sudo mkdir -p "$W" && echo ok | sudo tee "$W/probe" >/dev/null
curl -4 -sL -w ' %{http_code}\n' http://example.com/.well-known/acme-challenge/probe
curl -6 -sL -w ' %{http_code}\n' http://example.com/.well-known/acme-challenge/probe
sudo rm "$W/probe"
```

| Error | Check |
| --- | --- |
| Timeout during connect | Port 80 closed at the server or provider firewall, or country blocking. The CA checks from several places in the world and does not publish addresses |
| `unauthorized`, 404 | Wrong webroot, a dotfile rule, the app's router, or an old AAAA record |
| `unauthorized`, 403 | Bot protection, basic auth or a CDN rule. Exclude the challenge path |
| `CAA record ... prevents issuance` | Add the CA to CAA. A parent domain's CAA applies too |
| DNSSEC or `SERVFAIL` | Broken DS record. See dns-changes-safely |
| `rateLimited` | Stop. The answer says when to try again |

Let's Encrypt limits worth knowing: 5 certificates per week for the same exact set of names, 50 per week per registered domain, and 5 failed checks per hour for one name. A loop that deletes and requests again reaches the first limit in minutes. Renewals that use ACME Renewal Information are exempt.

## 6. Prove that renewal works

```bash
systemctl list-timers --all | grep -iE 'certbot|acme'
sudo certbot renew --dry-run --run-deploy-hooks
sudo grep -rn 'renew_hook\|authenticator\|webroot_path' /etc/letsencrypt/renewal/
```

A normal dry run skips deploy hooks, so the reload is never tested. `--run-deploy-hooks` includes them; use it if your version has it.

A certificate made with `--manual` never renews by itself. Change it now with a real method. After moving a site or changing its web root, run the dry run again: the old path is stored in the renewal file.

Then add a check **from outside** that reads the served certificate each day, for every name, including mail hosts and forgotten subdomains.

## 7. After HTTPS works

- Redirect HTTP to HTTPS once, in one place, and keep port 80 open for that and for challenges.
- Mixed content: fix the site URL in the app, and the proxy headers if TLS ends at a CDN. Then search the database for `http://` links.
- Between CDN and origin, use full verification with a valid certificate on the origin. "Flexible" mode sends data unencrypted and causes redirect loops.
- Allow TLS 1.2 and 1.3 only. Remove OCSP stapling settings for Let's Encrypt certificates: its OCSP service ended in August 2025, and Nginx only logs warnings.
- Add HSTS last, with a short `max-age` first.

## Report

Give the names covered, the issuer and end date as served to visitors, the validation method, how renewal runs and reloads, the dry-run result, the monitor in place, and names left out. Ask before changing DNS or CAA, replacing a live certificate, or turning on HSTS.
