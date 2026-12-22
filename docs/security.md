# Security skills for AI coding agents

Defensive review and hardening of your own applications. This category has 20 free, open-source agent skills. Each one is a plain `SKILL.md` file you can read before you install it.

Install one skill, for example the first in the list:

```bash
npx skills add asimcreative/web-dev-skills --skill security-app-review
```

Install the whole category in Claude Code:

```text
/plugin marketplace add asimcreative/web-dev-skills
/plugin install security@web-dev-skills
```

## All 20 Security skills

| Skill | What it does |
| --- | --- |
| [security-app-review](../plugins/security/skills/security-app-review/SKILL.md) | Full defensive review of a web app you own |
| [security-sql-injection-fix](../plugins/security/skills/security-sql-injection-fix/SKILL.md) | Find and fix unsafe queries |
| [security-xss-fix](../plugins/security/skills/security-xss-fix/SKILL.md) | Output encoding by context, and rich text |
| [security-csrf-protection](../plugins/security/skills/security-csrf-protection/SKILL.md) | Tokens, SameSite and API exceptions |
| [security-access-control-check](../plugins/security/skills/security-access-control-check/SKILL.md) | Object and function level access tests |
| [security-file-upload](../plugins/security/skills/security-file-upload/SKILL.md) | Upload handling that cannot run code |
| [security-headers-csp](../plugins/security/skills/security-headers-csp/SKILL.md) | Roll out headers and a content security policy |
| [security-secrets-leak](../plugins/security/skills/security-secrets-leak/SKILL.md) | Respond to a leaked key and prevent the next |
| [security-dependency-audit](../plugins/security/skills/security-dependency-audit/SKILL.md) | Judge and fix vulnerable packages |
| [security-password-storage](../plugins/security/skills/security-password-storage/SKILL.md) | Hashing, upgrades and reset flows |
| [security-login-protection](../plugins/security/skills/security-login-protection/SKILL.md) | Throttling, enumeration and session safety |
| [security-two-factor](../plugins/security/skills/security-two-factor/SKILL.md) | TOTP, recovery codes and passkeys |
| [security-ssrf-protection](../plugins/security/skills/security-ssrf-protection/SKILL.md) | Safe server-side fetching of user URLs |
| [security-session-hardening](../plugins/security/skills/security-session-hardening/SKILL.md) | Cookies, rotation and logout everywhere |
| [security-logging-monitoring](../plugins/security/skills/security-logging-monitoring/SKILL.md) | Log what matters and alert on it |
| [security-incident-response](../plugins/security/skills/security-incident-response/SKILL.md) | First hours after a breach |
| [security-privacy-data-map](../plugins/security/skills/security-privacy-data-map/SKILL.md) | Know, limit and delete personal data |
| [security-backup-ransomware](../plugins/security/skills/security-backup-ransomware/SKILL.md) | Backups an attacker cannot erase |
| [security-threat-model](../plugins/security/skills/security-threat-model/SKILL.md) | Short threat model for a new feature |
| [security-client-report](../plugins/security/skills/security-client-report/SKILL.md) | Explain findings to a non-technical owner |

[All categories](../README.md#skill-categories)
