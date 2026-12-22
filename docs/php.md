# PHP skills for AI coding agents

Modern, safe and testable PHP 8 code. This category has 25 free, open-source agent skills. Each one is a plain `SKILL.md` file you can read before you install it.

Install one skill, for example the first in the list:

```bash
npx skills add asimcreative/web-dev-skills --skill php-version-upgrade
```

Install the whole category in Claude Code:

```text
/plugin marketplace add asimcreative/web-dev-skills
/plugin install php@web-dev-skills
```

## All 25 PHP skills

| Skill | What it does |
| --- | --- |
| [php-version-upgrade](../plugins/php/skills/php-version-upgrade/SKILL.md) | Move code from PHP 7 or 8.x to a newer version |
| [php-legacy-to-modern](../plugins/php/skills/php-legacy-to-modern/SKILL.md) | Turn include-based scripts into structured code gradually |
| [php-strict-types-adoption](../plugins/php/skills/php-strict-types-adoption/SKILL.md) | Add types to old code without breaking callers |
| [php-enums-readonly](../plugins/php/skills/php-enums-readonly/SKILL.md) | Enums, readonly and constructor promotion where they fit |
| [php-pdo-queries](../plugins/php/skills/php-pdo-queries/SKILL.md) | Prepared statements, transactions and error modes with PDO |
| [php-dependency-injection](../plugins/php/skills/php-dependency-injection/SKILL.md) | Constructor injection and a small container without a framework |
| [php-composer-packages](../plugins/php/skills/php-composer-packages/SKILL.md) | Constraints, conflicts, lock file and security audit |
| [php-composer-library-release](../plugins/php/skills/php-composer-library-release/SKILL.md) | Prepare a library for Packagist with semver |
| [php-phpunit-tests](../plugins/php/skills/php-phpunit-tests/SKILL.md) | Useful unit tests, data providers and test doubles |
| [php-phpstan-setup](../plugins/php/skills/php-phpstan-setup/SKILL.md) | Add static analysis and raise the level gradually |
| [php-exceptions-design](../plugins/php/skills/php-exceptions-design/SKILL.md) | Exception types, wrapping and where to catch |
| [php-date-time-zones](../plugins/php/skills/php-date-time-zones/SKILL.md) | Time zones, DST and storing dates correctly |
| [php-money-calculations](../plugins/php/skills/php-money-calculations/SKILL.md) | Money without float errors, rounding and splitting |
| [php-unicode-strings](../plugins/php/skills/php-unicode-strings/SKILL.md) | Mbstring, normalization, slugs and Urdu or Arabic text |
| [php-regex-patterns](../plugins/php/skills/php-regex-patterns/SKILL.md) | Write, test and speed up PCRE patterns |
| [php-file-handling](../plugins/php/skills/php-file-handling/SKILL.md) | Large files, locks, temp files and safe paths |
| [php-csv-processing](../plugins/php/skills/php-csv-processing/SKILL.md) | Read and write CSV with encodings, delimiters and injection safety |
| [php-image-processing](../plugins/php/skills/php-image-processing/SKILL.md) | Resize, crop, orient and convert images with GD or Imagick |
| [php-curl-requests](../plugins/php/skills/php-curl-requests/SKILL.md) | Raw cURL with timeouts, TLS checks and error handling |
| [php-sessions-cookies](../plugins/php/skills/php-sessions-cookies/SKILL.md) | Session settings, cookie flags and login lifetime |
| [php-memory-profiling](../plugins/php/skills/php-memory-profiling/SKILL.md) | Find memory leaks and slow code with real measurements |
| [php-opcache-fpm-tuning](../plugins/php/skills/php-opcache-fpm-tuning/SKILL.md) | OPcache, JIT and FPM pool sizing from numbers |
| [php-error-debugging](../plugins/php/skills/php-error-debugging/SKILL.md) | Trace white screens, 500s and warnings to the cause |
| [php-cli-scripts](../plugins/php/skills/php-cli-scripts/SKILL.md) | Command line scripts with arguments, signals and exit codes |
| [php-attributes-reflection](../plugins/php/skills/php-attributes-reflection/SKILL.md) | Attributes and reflection for small framework features |

[All categories](../README.md#skill-categories)
