---
name: linux-firewall-fail2ban
description: Sets firewall rules and fail2ban policies on a Linux web server and proves that they work. Use when opening or closing ports with ufw, when MySQL, Redis or a Docker container is reachable from the internet, when fail2ban does not ban or bans real visitors, the CDN or your own office, or for "unban my IP" and brute force on SSH, WordPress or a login form. SSH settings are in linux-ssh-hardening.
license: MIT
---

# Firewall and fail2ban

Two setups look correct and protect nothing: a firewall that Docker goes around, and a fail2ban jail that never matches a log line. Test both from outside.

## 1. See what is exposed

```bash
sudo ss -tulpn
sudo ufw status numbered
sudo nft list ruleset | head -n 60
docker ps --format '{{.Names}}\t{{.Ports}}' 2>/dev/null
```

Then scan from **another** network, over IPv4 and IPv6: `nc -zv -w 3 203.0.113.10 3306`. A test from the server itself never passes through the rules. Also look at the provider's firewall or security group; it is a second layer, and "I opened the port and it is still closed" is usually that one.

Binding a service to `127.0.0.1` is stronger than a firewall rule. Do both.

## 2. Rules with ufw

```bash
sudo ufw allow 22/tcp comment 'SSH'
sudo ufw allow 80/tcp comment 'HTTP'
sudo ufw allow 443/tcp comment 'HTTPS'
sudo ufw default deny incoming
sudo ufw default allow outgoing
sudo ufw show added
sudo ufw enable
```

- Allow the port SSH **really** uses (`sudo sshd -T | grep ^port`) before `enable`. The `OpenSSH` profile means port 22, whatever your config says.
- Keep a console login ready and the current session open, then test with a new session.
- Rules match from top to bottom and the first match wins. A deny added after an allow has no effect: use `sudo ufw insert 1 deny from 198.51.100.0/24`.
- `IPV6=yes` in `/etc/default/ufw`. Otherwise everything is open over IPv6.
- Database for one other server: `sudo ufw allow from 10.0.0.5 to any port 3306 proto tcp`. A private network or SSH tunnel is better than a public address.
- HTTP/3 needs `443/udp`.
- Do not block all ICMP. It breaks path MTU discovery, and large responses then hang.

Use one tool. Do not mix ufw, firewalld and hand-written nftables on the same server.

**On cPanel servers** use what the host manages, often CSF. The original publisher closed in August 2025 and its update servers with it. cPanel now maintains its own fork for cPanel servers. Check which source an existing install updates from.

## 3. Docker goes around ufw

A published port (`-p 3306:3306`) is handled in the NAT table before ufw's rules, so `ufw deny 3306` does nothing. Fix it in this order:

1. Do not publish what only other containers need. They reach each other over the Compose network.
2. If the host needs it, publish on localhost: `"127.0.0.1:3306:3306"`.
3. If it must be public but limited, add rules to the `DOCKER-USER` chain, or use the provider's firewall.

Recheck from outside after every Compose change.

## 4. fail2ban

Never edit `jail.conf`; upgrades replace it. Use `/etc/fail2ban/jail.d/local.conf`:

```ini
[DEFAULT]
ignoreip = 127.0.0.1/8 ::1 203.0.113.50
bantime = 1h
findtime = 10m
maxretry = 5
bantime.increment = true
bantime.maxtime = 1w

[sshd]
enabled = true
port = 22
backend = systemd

[nginx-limit-req]
enabled = true
backend = auto
logpath = /var/log/nginx/*error.log
```

- `port` must be the real SSH port, or the ban covers a port nobody uses.
- `backend = systemd` reads the journal and ignores `logpath`. Set it only for jails whose service logs to the journal. Placed in `[DEFAULT]`, it silently disables all Nginx jails.
- With keys only, SSH brute force cannot succeed and the jail mainly saves log space. Put the effort into web logins.
- Moderate settings are enough. A permanent ban on a mobile or office address blocks many real people.

**A custom jail for a login route.** Have the application log failures with the client address, or match the access log. In `/etc/fail2ban/filter.d/app-login.conf`:

```ini
[Definition]
failregex = ^<HOST> \S+ \S+ \[[^\]]*\] "POST /(login|wp-login\.php)\S* HTTP/[^"]*" (401|403|422|429)\b
ignoreregex =
```

WordPress answers a failed login with **200**, and Laravel usually redirects with **302** for both success and failure. The access log cannot tell them apart, so either log failures in the app or limit the rate in Nginx. Check real lines before writing the pattern.

Test before enabling. Zero matches means the jail is decoration:

```bash
sudo fail2ban-regex /var/log/nginx/access.log /etc/fail2ban/filter.d/app-login.conf
sudo fail2ban-client -t && sudo systemctl reload fail2ban
sudo fail2ban-client status
sudo fail2ban-client status sshd
```

## 5. Behind a CDN or load balancer

The network connection comes from the proxy, so:

- If the log shows proxy addresses, fail2ban bans the **CDN**, and the site goes down for everyone. Set the real IP module first, trusting only the proxy's published ranges.
- With correct addresses in the log, a local firewall ban still does nothing, because packets arrive from the proxy. Block at the CDN through its API or rules, or return 403 in the web server.
- Allow ports 80 and 443 only from the CDN's ranges, so nobody can skip it. Update that list on a schedule.

## 6. Unban and explain

```bash
sudo fail2ban-client get sshd banip
sudo fail2ban-client set sshd unbanip 203.0.113.50
sudo grep 203.0.113.50 /var/log/fail2ban.log | tail
```

Find out why before adding the address to `ignoreip`. A real user is often banned by an old mail client or a script with a wrong password, and it will happen again.

## 7. Prove it

1. Outside scan: only the intended ports answer, on IPv4 and IPv6.
2. Fail a login on purpose from an address you can lose, such as a phone hotspot. See the ban in `status`, see the connection blocked, then unban.
3. Reboot at an agreed time and check that both services came back with their rules.

fail2ban slows guessing. It does not replace strong passwords, two-factor login, rate limits and updates.

## Report

List the open ports and the reason for each, the jails with the tested match count, ignored addresses, how to unban, and anything still reachable that should not be. Get approval before enabling a firewall or changing rules on a live server, and before banning ranges.
