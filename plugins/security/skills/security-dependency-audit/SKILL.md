---
name: security-dependency-audit
description: Judges and fixes vulnerable Composer, npm and WordPress packages by real exposure instead of by raw count. Use when npm audit shows dozens of vulnerabilities, composer audit fails the build, Composer refuses to install a package "affected by security advisories", Dependabot alerts pile up, a package was compromised or abandoned, or npm skipped install scripts. Covers release-age cooldowns against supply chain attacks.
license: MIT
---

# Dependency audit

An audit is a list of possible problems. Running `npm audit fix --force` to reach zero can install breaking major versions, or even an old one, without making the site safer. Decide per advisory, then change as little as possible.

## 1. Get the real list

Audit the lock file that is deployed, and split production from development:

```bash
composer audit --locked --no-dev
composer audit --locked --format=json > composer-audit.json
npm audit --omit=dev
npm audit --json > npm-audit.json
wp plugin list --update=available --fields=name,version,update_version,status
```

- No lock file in the repository is the first finding: nobody knows what is installed.
- `composer audit` also fails for abandoned and malware-flagged packages, so a red build may only mean "abandoned".
- `npm audit` knows npm only. Code copied into `public/js`, loaded from a CDN, or bundled inside a theme or plugin is not listed. Look for old jQuery, TinyMCE, PDF libraries and similar by hand.
- For WordPress, compare plugins and themes with a vulnerability database, and check whether each one still exists in the directory. A closed plugin gets no update notice. `wp core verify-checksums` and `wp plugin verify-checksums --all` show changed files.
- Include the runtime: PHP, Node, the database and the container base image have end dates too.

## 2. Handle a malicious package first

An advisory about malware, or a package with a stolen maintainer account, is not a normal vulnerability. The code may already have run on developer machines and in CI. Do not just update:

1. Find out whether the bad version was installed: lock file history, CI logs, `npm ls PACKAGE --all`, `composer why PACKAGE`.
2. If yes, treat every secret on those machines as leaked and follow `security-secrets-leak`.
3. Delete the dependency folder and cache, pin a known good version, reinstall.

## 3. Triage the rest

For each advisory read the text, not only the score. Ask:

| Question | If no |
| --- | --- |
| Is the package in production, not only a build or test tool? | Lower priority, but build tools still run on machines with secrets |
| Does our code reach the affected function? | Note where you looked, schedule normally |
| Can untrusted input reach it? | Schedule normally |
| Is there a fixed version? | See step 5 |

| Result | Do |
| --- | --- |
| Reachable, public, no login needed | Fix today |
| Reachable with an account | Fix this week |
| Not reachable, production | Next regular update |
| Development only | Next regular update |

A denial-of-service advisory in a build tool that parses only your own files is noise. An upload parser with the same score is not. Check the list of actively exploited vulnerabilities published by CISA; a match moves it to the top.

## 4. Fix with the smallest change

Find who brings it in, and update that parent:

```bash
composer why vendor/package
composer update vendor/package --with-dependencies --dry-run
npm explain package-name
npm update package-name
```

- Update one package or family per commit, run the tests, then the next. Read the changelog for security fixes that change behaviour.
- For a nested npm package whose parent is slow to update, use `overrides` in `package.json` within the same major version. Note why, and remove it later. An override across a major version is a guess that needs testing.
- Never edit files inside `vendor` or `node_modules`. The next install reverts it.
- Use `npm ci` and `composer install` in CI and on the server. `npm install` and `composer update` there can bring versions nobody reviewed.

**Composer blocks insecure versions.** Since 2.9, `update` and `require` refuse versions with known advisories, and 2.10 also refuses malware at install time. Do not switch the policy off to get past it. Fix the constraint, or ignore one advisory with a reason:

```json
{
    "config": {
        "policy": {
            "advisories": {
                "ignore-id": {
                    "CVE-0000-00000": "PDF export not used. Review by 1 March."
                }
            }
        }
    }
}
```

On Composer 2.9 the same setting is `config.audit.ignore`; the `audit` keys are deprecated from 2.10.

## 5. When there is no fixed version

Choose one, and write down the reason and a review date: replace the package, remove the feature, block the input that triggers it, or accept it. For abandoned packages, look for the successor named by the maintainer, then for how much of it you use. Forty lines of your own tested code may be better than a new dependency.

## 6. Reduce new risk

- **Wait before taking new releases.** Most bad versions are found within days. npm: `min-release-age=7` (days) in `.npmrc`, supported in recent npm 11 releases and npm 12. Composer 2.11: `config.policy.cooldown.period` set to `"7 days"`. Make an exception when the new release is the security fix you need.
- **Install scripts.** npm 12 blocks dependency install scripts until they are approved. List them with `npm approve-scripts --allow-scripts-pending`, approve only those that need to compile something, and commit `allowScripts`. On npm 11 and older, set `ignore-scripts=true` and rebuild the few packages that need it.
- Run `npm audit signatures` in CI to check registry signatures.
- In CI, fail on production advisories of high and above (`npm audit --omit=dev --audit-level=high`). Run the full audit on a weekly schedule too, because new advisories appear without any commit.
- Before adding a package, check its age, maintainers, last release, install scripts and number of sub-dependencies. Check the name letter by letter.
- Remove packages nobody imports. It is the cheapest fix of all.

## Report

A table: package, version, where it is used, reachable or not and why, action, new version. Then ignored advisories with reason and review date, tests run, and what is due next. State the counts before and after, but put exposure first.

Ask before a major version jump, before replacing a package, and before updating plugins on a live site. Those need a backup and a staging test.
