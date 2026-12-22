---
name: linux-ssh-hardening
description: Secures SSH on a Linux server with keys, a checked sshd drop-in file and a timed rollback so nobody is locked out. Use when disabling root or password login, changing the SSH port, adding or removing a person's key, or for "Permission denied (publickey)", "Connection refused" after an sshd change, settings that seem ignored, or brute force attempts in the auth log. Firewall rules and bans are in linux-firewall-fail2ban.
license: MIT
---

# SSH hardening without lockout

Turning off passwords takes one line. The two real failures are locking out the only administrator, and believing passwords are off when an earlier config file still allows them.

## 1. Before any change

- Find the way back in: the provider's web console or rescue mode. Log in there **once** now. If no one can, stop and solve that first.
- Keep the current SSH session open until the end. A reload does not close it.
- Read what is really active, not what one file says:

```bash
sudo sshd -T | grep -Ei '^(port|permitrootlogin|passwordauthentication|kbdinteractiveauthentication|pubkeyauthentication|allowusers|allowgroups|maxauthtries) '
sudo grep -rn '' /etc/ssh/sshd_config.d/ 2>/dev/null
systemctl is-active ssh.socket ssh.service
```

`sshd -T` does not show `Match` blocks for a given user. Test those with `sudo sshd -T -C user=deploy,host=client,addr=203.0.113.5`.

## 2. Keys that work

On the user's own computer:

```bash
ssh-keygen -t ed25519 -a 100 -C "asha laptop 2026"
ssh-copy-id -i ~/.ssh/id_ed25519.pub deploy@203.0.113.10
```

- Give the key a passphrase, or use a hardware key (`-t ed25519-sk`). Never generate a private key on the server and send it to someone, and never accept one in chat.
- One key per person and device, with a comment that names it. Automation gets its own key, limited in `authorized_keys`: `restrict,command="/usr/local/bin/deploy.sh" ssh-ed25519 AAAA...`.
- `sshd` ignores keys when the home directory, `.ssh` or `authorized_keys` is writable by group or others, or has the wrong owner.

**Prove it from a new terminal**, with passwords switched off on the client side so a fallback cannot fool you:

```bash
ssh -o PasswordAuthentication=no -o KbdInteractiveAuthentication=no deploy@203.0.113.10 'id; sudo -v'
```

`sudo` must work too. After root login is disabled, a user without a working `sudo` password cannot administer the server.

## 3. The drop-in file

`sshd` uses the **first** value it finds for most settings, and Ubuntu's main file includes `sshd_config.d/*.conf` at the top, in name order. A cloud image often has `50-cloud-init.conf` with `PasswordAuthentication yes`, which wins over anything in the main file and over a file named `99-...`. So use a low number:

```text
# /etc/ssh/sshd_config.d/00-hardening.conf
PermitRootLogin no
PasswordAuthentication no
KbdInteractiveAuthentication no
PubkeyAuthentication yes
MaxAuthTries 4
X11Forwarding no
```

- `KbdInteractiveAuthentication` must be off too, or PAM can still ask for a password. Leave it on if the server uses one-time codes through PAM.
- If root access by key is needed for backup tools, use `PermitRootLogin prohibit-password`, or better, a limited key.
- `AllowUsers` and `AllowGroups` lock out everyone not listed, including deploy, SFTP and monitoring users. List current users with `last` before adding it.
- Leave ciphers and key exchange at the defaults of a supported release. Copied algorithm lists go out of date and break clients.

## 4. Apply with a timed rollback

```bash
sudo sshd -t && echo syntax-ok
sudo systemd-run --unit=ssh-rollback --on-active=10min /bin/sh -c 'rm -f /etc/ssh/sshd_config.d/00-hardening.conf; systemctl reload ssh'
sudo systemctl reload ssh
sudo sshd -T | grep -Ei '^(permitrootlogin|passwordauthentication|kbdinteractiveauthentication) '
```

Now log in from a **new** terminal. When it works:

```bash
sudo systemctl stop ssh-rollback.timer
```

If it does not, wait: the file is removed after ten minutes and the old settings return. On AlmaLinux and Rocky the service is called `sshd`. If the rollback edits another file, change the command to match.

Then check from outside that passwords are refused. The answer should list only `publickey`:

```bash
ssh -o PubkeyAuthentication=no -o PreferredAuthentications=password deploy@203.0.113.10
```

## 5. Changing the port

This cuts log noise. It does not stop a targeted attacker, and it adds ways to lock yourself out. If the user wants it, keep this order:

1. Allow the new port in the server firewall **and** the provider's firewall.
2. Keep both ports for now: `Port 22` and `Port 2222` in the drop-in.
3. With SELinux: `semanage port -a -t ssh_port_t -p tcp 2222`.
4. On Ubuntu with socket activation (`ssh.socket` is active), systemd owns the port. Reloading `ssh` does not move it. Run `sudo systemctl daemon-reload && sudo systemctl restart ssh.socket`.
5. Check with `sudo ss -tlnp`, log in on the new port, then remove 22 from the config, the firewall and the fail2ban jail.

## 6. When a login fails

| Message | Check |
| --- | --- |
| `Permission denied (publickey)` | `ssh -v`: is the right key offered? Then owner and modes on the server, then `AllowUsers` |
| `Too many authentication failures` | The agent offers many keys. Use `-o IdentitiesOnly=yes -i key` |
| `Connection refused` | Service down, wrong port, or a firewall that rejects |
| Timeout | Firewall drop, provider firewall, or a ban on your address |
| Refused for some minutes after failed tries | `PerSourcePenalties`, on by default since OpenSSH 9.8. An office behind one address is affected as a group. Use `PerSourcePenaltyExemptList` for a known address |
| `REMOTE HOST IDENTIFICATION HAS CHANGED` | Rebuilt server or interception. Compare the fingerprint in the console before removing the old key |

The server side explains more than the client: `sudo journalctl -u ssh -n 50 --no-pager`.

## 7. Keep it in order

- When someone leaves: remove their key from **every** account and server, including root, CI and Git deploy keys. Then end open sessions with `loginctl terminate-user`. Removing a key does not close a live session.
- List keys regularly: `sudo find /root /home -name 'authorized_keys*' -exec ssh-keygen -lf {} \;`.
- Avoid agent forwarding. Root on the middle host can use your agent. Use `ProxyJump` instead.
- For few administrators with fixed addresses or a VPN, limiting port 22 to them does more than any other setting.

## Report

State what is active according to `sshd -T`, the login tests from a second session, who has keys, that the rollback timer was stopped, and how to get in through the console. Ask before changing a port, removing a key or reloading SSH on a live server.
