---
name: linux-server-setup
description: Takes a new Ubuntu VPS from first login to a safe base for PHP or Node sites, in an order that avoids lockout. Use when a client buys a VPS, DigitalOcean, Hetzner, Linode or EC2 server, when choosing between Ubuntu 26.04 and 24.04, or when a server was set up in a hurry and needs a baseline check. SSH and firewall details are in linux-ssh-hardening and linux-firewall-fail2ban.
license: MIT
---

# First hour on a new Ubuntu server

Most bad servers are not misconfigured on day one. They are missing three things nobody noticed: swap, automatic security updates and a tested backup. The order below also keeps you from locking yourself out.

## 1. Decide before installing

**Ubuntu version.** Use an LTS release. Check that every tool the project needs supports it.

| Release | Standard support ends | Ships with |
| --- | --- | --- |
| 26.04 LTS | 2031 | PHP 8.5, Nginx 1.28, MySQL 8.4, Node 22, OpenSSH 10.2 |
| 24.04 LTS | 2029 | PHP 8.3, Nginx 1.24, MySQL 8.0, OpenSSH 9.6 |
| 22.04 LTS | 2027 | Do not start new servers on it |

- An app that needs an older PHP than the release ships means a third-party package source. That is a dependency to accept knowingly, or a reason to pick another release.
- MySQL 8.4 does not enable `mysql_native_password` by default. Old clients and old dumps of user accounts fail to log in.
- 26.04 uses `sudo-rs` and Rust core utilities by default. Most scripts work. Test deploy scripts with unusual `sudoers` rules or GNU-only flags before the launch day.

**Size.** PHP with MySQL on one machine needs about 2 GB of memory to be comfortable. Composer and front-end builds are the usual reason a 1 GB server freezes.

**Ask for:** domain names, expected traffic, where backups go, who else needs access, the provider's console access, and whether the provider has its own firewall.

## 2. Update, name, time

```bash
ssh root@203.0.113.10
apt update && apt -y full-upgrade
hostnamectl set-hostname web1.example.com
timedatectl set-timezone UTC
timedatectl
[ -f /var/run/reboot-required ] && systemctl reboot
```

Keep the server in UTC and convert in the application. Local time makes cron jobs and log comparison ambiguous in countries with daylight saving. `timedatectl` must say the clock is synchronized, or TLS and two-factor codes fail in odd ways.

## 3. A user of your own, then SSH

```bash
adduser deploy
usermod -aG sudo deploy
install -d -m 700 -o deploy -g deploy /home/deploy/.ssh
install -m 600 -o deploy -g deploy /root/.ssh/authorized_keys /home/deploy/.ssh/authorized_keys
```

Open a **second terminal**, log in as `deploy`, and run `sudo -v`. Only when both work, disable root login and passwords, following linux-ssh-hardening. Keep the first session open until then.

One named account per person is better than a shared key. When someone leaves, you remove one account.

## 4. Firewall

Allow SSH first, then enable:

```bash
sudo ufw allow OpenSSH
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
sudo ufw enable
sudo ufw status verbose
```

Database, Redis, Node and queue dashboards stay closed to the internet. Containers can bypass these rules; see linux-firewall-fail2ban before running Docker here.

## 5. Swap

Many cloud images have none, so one memory peak makes the kernel kill MySQL.

```bash
swapon --show
sudo fallocate -l 2G /swapfile && sudo chmod 600 /swapfile
sudo mkswap /swapfile && sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
echo 'vm.swappiness=10' | sudo tee /etc/sysctl.d/90-swappiness.conf && sudo sysctl --system
sudo findmnt --verify
```

Check `fstab` before the next reboot. A bad line can stop the server from booting. Swap absorbs a peak; steady swapping means the server is too small.

## 6. Automatic security updates

```bash
sudo apt install -y unattended-upgrades
sudo dpkg-reconfigure -plow unattended-upgrades
sudo unattended-upgrade --dry-run --debug 2>&1 | tail -n 20
```

- By default Ubuntu's own security fixes are included. Packages from added sources, such as a PHP or Nginx repository, are **not**, so list those origins or schedule manual updates.
- Kernel fixes need a reboot. Either allow a fixed reboot time in the configuration or put it in a calendar with the user.

## 7. Install the stack

Install only what this project uses.

- **Web server and PHP-FPM:** one FPM pool and one system user per site, so a hacked site cannot read its neighbour's files. Follow nginx-site-config.
- **MySQL:** on Ubuntu the root account logs in through the system user (`sudo mysql`). Create a separate user for each app with rights on its own database only. Check it listens on `127.0.0.1`.
- **Redis:** keep it on localhost and set a password or ACL.
- **Node:** use a supported even release from its official source or the distribution. A version installed with `nvm` belongs to one user and is invisible to systemd and cron.
- **Certificates:** ssl-certificate-setup, after DNS points here.

See what is exposed:

```bash
sudo ss -tulpn | grep -vE '127\.0\.0\.|\[::1\]'
```

Every remaining line needs a reason. Then check from another machine, because the provider's firewall and IPv6 can differ from what the server shows.

## 8. Before calling it done

1. **Reboot once.** Services that were started by hand but never enabled disappear here, not in the middle of the night. Then run `systemctl --failed` and load the site.
2. **Backup.** Database dump and uploads, copied off the server, and restored once. Provider snapshots are useful but are deleted with the account.
3. **Monitoring.** An outside uptime check, a disk alert at 80%, and a certificate expiry check.
4. **Logs.** Confirm log rotation covers application logs too. Ubuntu rotates its own services only.
5. **Record.** Write down versions, users, ports, paths and where secrets live. Put config files in a private repository without secrets.

## Report

Give the release and versions, users with access, open ports with the reason for each, update and reboot policy, swap, backup target with the date of the restore test, and open points. Do not disable root login, enable a firewall or reboot a server that already serves traffic without the user's approval.
