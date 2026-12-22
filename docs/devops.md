# Servers and deployment skills for AI coding agents

cPanel, Linux, Nginx, Docker, Git and CI. This category has 35 free, open-source agent skills. Each one is a plain `SKILL.md` file you can read before you install it.

Install one skill, for example the first in the list:

```bash
npx skills add asimcreative/web-dev-skills --skill cpanel-laravel-deploy
```

Install the whole category in Claude Code:

```text
/plugin marketplace add asimcreative/web-dev-skills
/plugin install devops@web-dev-skills
```

## All 35 Servers and deployment skills

| Skill | What it does |
| --- | --- |
| [cpanel-laravel-deploy](../plugins/devops/skills/cpanel-laravel-deploy/SKILL.md) | Deploy Laravel on shared hosting safely |
| [cpanel-node-app](../plugins/devops/skills/cpanel-node-app/SKILL.md) | Run a Node app under cPanel |
| [cpanel-cron-setup](../plugins/devops/skills/cpanel-cron-setup/SKILL.md) | Cron entries with the right PHP, paths and logs |
| [cpanel-email-dns](../plugins/devops/skills/cpanel-email-dns/SKILL.md) | Mailboxes with SPF, DKIM and DMARC |
| [cpanel-disk-cleanup](../plugins/devops/skills/cpanel-disk-cleanup/SKILL.md) | Find what fills an account and clear it safely |
| [cpanel-account-migration](../plugins/devops/skills/cpanel-account-migration/SKILL.md) | Move an account with little downtime |
| [linux-server-setup](../plugins/devops/skills/linux-server-setup/SKILL.md) | First hour on a new Ubuntu server |
| [linux-disk-full](../plugins/devops/skills/linux-disk-full/SKILL.md) | Recover from a full disk without losing data |
| [linux-high-load](../plugins/devops/skills/linux-high-load/SKILL.md) | Find what is using CPU, memory or IO |
| [linux-permissions-fix](../plugins/devops/skills/linux-permissions-fix/SKILL.md) | Correct ownership and modes for web apps |
| [linux-systemd-service](../plugins/devops/skills/linux-systemd-service/SKILL.md) | Run workers and apps under systemd |
| [linux-log-investigation](../plugins/devops/skills/linux-log-investigation/SKILL.md) | Answer questions from server logs |
| [linux-ssh-hardening](../plugins/devops/skills/linux-ssh-hardening/SKILL.md) | Keys, config and avoiding lockout |
| [linux-firewall-fail2ban](../plugins/devops/skills/linux-firewall-fail2ban/SKILL.md) | Firewall rules and ban policies |
| [nginx-site-config](../plugins/devops/skills/nginx-site-config/SKILL.md) | Server blocks for PHP, Node and static sites |
| [nginx-502-504-debug](../plugins/devops/skills/nginx-502-504-debug/SKILL.md) | Find the cause of gateway errors |
| [nginx-caching-compression](../plugins/devops/skills/nginx-caching-compression/SKILL.md) | Static caching, microcache and compression |
| [apache-htaccess](../plugins/devops/skills/apache-htaccess/SKILL.md) | Rewrites, redirects and access rules |
| [ssl-certificate-setup](../plugins/devops/skills/ssl-certificate-setup/SKILL.md) | Issue, renew and debug certificates |
| [dns-changes-safely](../plugins/devops/skills/dns-changes-safely/SKILL.md) | Plan DNS changes and lower risk |
| [docker-php-stack](../plugins/devops/skills/docker-php-stack/SKILL.md) | A local PHP stack with Compose |
| [docker-image-slim](../plugins/devops/skills/docker-image-slim/SKILL.md) | Smaller, safer multi-stage images |
| [docker-debug-container](../plugins/devops/skills/docker-debug-container/SKILL.md) | Containers that exit, hang or cannot connect |
| [docker-production-compose](../plugins/devops/skills/docker-production-compose/SKILL.md) | Run Compose in production with care |
| [git-commit-cleanup](../plugins/devops/skills/git-commit-cleanup/SKILL.md) | Clear commits and safe history edits |
| [git-conflict-resolution](../plugins/devops/skills/git-conflict-resolution/SKILL.md) | Resolve conflicts without losing work |
| [git-recover-lost-work](../plugins/devops/skills/git-recover-lost-work/SKILL.md) | Reflog, stash and deleted branch recovery |
| [git-remove-secret-history](../plugins/devops/skills/git-remove-secret-history/SKILL.md) | Purge a secret from history properly |
| [git-bisect-regression](../plugins/devops/skills/git-bisect-regression/SKILL.md) | Find the commit that broke something |
| [github-actions-php-ci](../plugins/devops/skills/github-actions-php-ci/SKILL.md) | Tests, matrix and caching for PHP |
| [github-actions-deploy](../plugins/devops/skills/github-actions-deploy/SKILL.md) | Deploy over SSH with rollback |
| [github-release-notes](../plugins/devops/skills/github-release-notes/SKILL.md) | Releases and changelogs from real changes |
| [zero-downtime-deploy](../plugins/devops/skills/zero-downtime-deploy/SKILL.md) | Release folders, symlinks and rollback |
| [uptime-monitoring](../plugins/devops/skills/uptime-monitoring/SKILL.md) | Checks and alerts that people trust |
| [backup-strategy](../plugins/devops/skills/backup-strategy/SKILL.md) | What to back up, how often and how to prove it |

[All categories](../README.md#skill-categories)
